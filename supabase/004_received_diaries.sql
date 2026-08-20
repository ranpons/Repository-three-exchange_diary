-- Run in Supabase Dashboard > SQL Editor after 001-003.
-- Received diaries stay anonymous. A participant may send one immutable text
-- comment to the counterpart and privately favorite the received diary.

create table if not exists public.diary_comments (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references public.exchanges(id) on delete cascade,
  commenter_id uuid not null references auth.users(id) on delete cascade,
  comment text not null check (char_length(trim(comment)) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (exchange_id, commenter_id)
);

create table if not exists public.diary_favorites (
  id uuid primary key default gen_random_uuid(),
  exchange_id uuid not null references public.exchanges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (exchange_id, user_id)
);

alter table public.diary_comments enable row level security;
alter table public.diary_favorites enable row level security;

-- All access goes through security-definer functions that verify auth.uid()
-- and exchange participation. No author identity is returned to clients.
revoke all on table public.diary_comments from anon, authenticated;
revoke all on table public.diary_favorites from anon, authenticated;

drop function if exists public.get_received_diaries();

create function public.get_received_diaries()
returns table(
  exchange_id uuid,
  question_body text,
  diary_body text,
  exchanged_at timestamptz,
  sent_comment text,
  is_favorite boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    exchange_row.id,
    question_row.body,
    received_entry.body,
    exchange_row.created_at,
    sent_comment.comment,
    (favorite.id is not null)
  from public.exchanges as exchange_row
  join public.entries as own_entry
    on own_entry.id in (
      exchange_row.first_entry_id,
      exchange_row.second_entry_id
    )
    and own_entry.author_id = auth.uid()
  join public.entries as received_entry
    on received_entry.id = case
      when own_entry.id = exchange_row.first_entry_id
        then exchange_row.second_entry_id
      else exchange_row.first_entry_id
    end
  join public.questions as question_row
    on question_row.id = exchange_row.question_id
  left join public.diary_comments as sent_comment
    on sent_comment.exchange_id = exchange_row.id
    and sent_comment.commenter_id = auth.uid()
  left join public.diary_favorites as favorite
    on favorite.exchange_id = exchange_row.id
    and favorite.user_id = auth.uid()
  where auth.uid() is not null
  order by exchange_row.created_at desc;
$$;

revoke all on function public.get_received_diaries() from public;
grant execute on function public.get_received_diaries() to authenticated;

drop function if exists public.get_my_diaries();

create function public.get_my_diaries()
returns table(
  entry_id uuid,
  question_body text,
  diary_body text,
  written_at timestamptz,
  is_matched boolean,
  received_comment text,
  comment_received_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    own_entry.id,
    question_row.body,
    own_entry.body,
    own_entry.created_at,
    (exchange_row.id is not null),
    received_comment.comment,
    received_comment.created_at
  from public.entries as own_entry
  join public.questions as question_row
    on question_row.id = own_entry.question_id
  left join public.exchanges as exchange_row
    on own_entry.id in (
      exchange_row.first_entry_id,
      exchange_row.second_entry_id
    )
  left join public.diary_comments as received_comment
    on received_comment.exchange_id = exchange_row.id
    and received_comment.commenter_id <> auth.uid()
  where auth.uid() is not null
    and own_entry.author_id = auth.uid()
  order by own_entry.created_at desc;
$$;

revoke all on function public.get_my_diaries() from public;
grant execute on function public.get_my_diaries() to authenticated;

drop function if exists public.get_favorite_diaries();

create function public.get_favorite_diaries()
returns table(
  exchange_id uuid,
  question_body text,
  diary_body text,
  exchanged_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    exchange_row.id,
    question_row.body,
    received_entry.body,
    exchange_row.created_at
  from public.diary_favorites as favorite
  join public.exchanges as exchange_row
    on exchange_row.id = favorite.exchange_id
  join public.entries as own_entry
    on own_entry.id in (
      exchange_row.first_entry_id,
      exchange_row.second_entry_id
    )
    and own_entry.author_id = auth.uid()
  join public.entries as received_entry
    on received_entry.id = case
      when own_entry.id = exchange_row.first_entry_id
        then exchange_row.second_entry_id
      else exchange_row.first_entry_id
    end
  join public.questions as question_row
    on question_row.id = exchange_row.question_id
  where auth.uid() is not null
    and favorite.user_id = auth.uid()
  order by favorite.created_at desc;
$$;

revoke all on function public.get_favorite_diaries() from public;
grant execute on function public.get_favorite_diaries() to authenticated;

drop function if exists public.set_received_diary_reaction(uuid, text);
drop function if exists public.set_received_diary_feedback(uuid, text, text);
drop function if exists public.send_received_diary_comment(uuid, text);

create function public.send_received_diary_comment(
  p_exchange_id uuid,
  p_comment text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_comment text := trim(coalesce(p_comment, ''));
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if char_length(normalized_comment) not between 1 and 200 then
    raise exception 'INVALID_COMMENT';
  end if;

  if not exists (
    select 1
    from public.exchanges as exchange_row
    join public.entries as participant_entry
      on participant_entry.id in (
        exchange_row.first_entry_id,
        exchange_row.second_entry_id
      )
    where exchange_row.id = p_exchange_id
      and participant_entry.author_id = auth.uid()
  ) then
    raise exception 'EXCHANGE_NOT_FOUND';
  end if;

  if exists (
    select 1
    from public.diary_comments
    where exchange_id = p_exchange_id
      and commenter_id = auth.uid()
  ) then
    raise exception 'COMMENT_ALREADY_SENT';
  end if;

  insert into public.diary_comments (exchange_id, commenter_id, comment)
  values (p_exchange_id, auth.uid(), normalized_comment);
end;
$$;

revoke all on function public.send_received_diary_comment(uuid, text)
  from public;
grant execute on function public.send_received_diary_comment(uuid, text)
  to authenticated;

create or replace function public.set_received_diary_favorite(
  p_exchange_id uuid,
  p_favorite boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.exchanges as exchange_row
    join public.entries as participant_entry
      on participant_entry.id in (
        exchange_row.first_entry_id,
        exchange_row.second_entry_id
      )
    where exchange_row.id = p_exchange_id
      and participant_entry.author_id = auth.uid()
  ) then
    raise exception 'EXCHANGE_NOT_FOUND';
  end if;

  if p_favorite then
    insert into public.diary_favorites (exchange_id, user_id)
    values (p_exchange_id, auth.uid())
    on conflict (exchange_id, user_id) do nothing;
  else
    delete from public.diary_favorites
    where exchange_id = p_exchange_id
      and user_id = auth.uid();
  end if;
end;
$$;

revoke all on function public.set_received_diary_favorite(uuid, boolean)
  from public;
grant execute on function public.set_received_diary_favorite(uuid, boolean)
  to authenticated;
