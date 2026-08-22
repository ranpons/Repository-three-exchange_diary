-- Run in Supabase Dashboard > SQL Editor after 005_received_diaries.sql.
--
-- Each calendar day has three shared question variants:
--   shuffle_index 0: the initial question
--   shuffle_index 1: the question shown after one shuffle
--   shuffle_index 2: the question shown after two shuffles
--
-- A user's current index is private. This means every user's first shuffle
-- resolves to the same question, while each user may shuffle at most twice.

alter table public.questions
add column if not exists shuffle_index smallint not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'questions_shuffle_index_check'
      and conrelid = 'public.questions'::regclass
  ) then
    alter table public.questions
    add constraint questions_shuffle_index_check
    check (shuffle_index between 0 and 2);
  end if;
end
$$;

drop index if exists public.questions_one_per_date;

create unique index if not exists questions_one_per_date_and_shuffle
on public.questions (question_date, shuffle_index)
where question_date is not null;

create table if not exists public.user_daily_question_choices (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_date date not null,
  shuffle_index smallint not null default 0
    check (shuffle_index between 0 and 2),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_date)
);

alter table public.user_daily_question_choices enable row level security;

revoke all on table public.user_daily_question_choices from anon, authenticated;
grant select on table public.user_daily_question_choices to authenticated;

drop policy if exists "Read own daily question choice"
on public.user_daily_question_choices;

create policy "Read own daily question choice"
on public.user_daily_question_choices for select to authenticated
using (user_id = auth.uid());

create or replace function public.advance_daily_question_choice()
returns table(shuffle_index smallint)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  current_date_in_japan date := timezone('Asia/Tokyo', now())::date;
  current_shuffle_index smallint;
  next_shuffle_index smallint;
begin
  if current_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  -- One lock per user and day prevents two simultaneous clicks from consuming
  -- the same remaining shuffle.
  perform pg_advisory_xact_lock(
    hashtextextended(current_user_id::text || ':' || current_date_in_japan::text, 0)
  );

  if exists (
    select 1
    from public.entries as entry_row
    join public.questions as question_row
      on question_row.id = entry_row.question_id
    where entry_row.author_id = current_user_id
      and question_row.question_date = current_date_in_japan
  ) then
    raise exception 'DIARY_ALREADY_SUBMITTED';
  end if;

  select choice.shuffle_index
  into current_shuffle_index
  from public.user_daily_question_choices as choice
  where choice.user_id = current_user_id
    and choice.question_date = current_date_in_japan;

  current_shuffle_index := coalesce(current_shuffle_index, 0);

  if current_shuffle_index >= 2 then
    raise exception 'SHUFFLE_LIMIT_REACHED';
  end if;

  next_shuffle_index := current_shuffle_index + 1;

  insert into public.user_daily_question_choices (
    user_id,
    question_date,
    shuffle_index,
    updated_at
  )
  values (
    current_user_id,
    current_date_in_japan,
    next_shuffle_index,
    now()
  )
  on conflict (user_id, question_date)
  do update set
    shuffle_index = excluded.shuffle_index,
    updated_at = excluded.updated_at;

  return query select next_shuffle_index;
end;
$$;

revoke all on function public.advance_daily_question_choice() from public;
grant execute on function public.advance_daily_question_choice()
to authenticated;

-- Store a Japan-calendar date on each entry so changing the question cannot
-- create a second submission for the same user on the same day.
alter table public.entries
add column if not exists entry_date date;

update public.entries
set entry_date = timezone('Asia/Tokyo', created_at)::date
where entry_date is null;

alter table public.entries
alter column entry_date
set default timezone('Asia/Tokyo', now())::date;

alter table public.entries
alter column entry_date set not null;

create unique index if not exists entries_one_per_author_per_date
on public.entries (author_id, entry_date);
