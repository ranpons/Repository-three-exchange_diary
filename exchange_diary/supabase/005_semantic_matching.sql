-- Run after 001_diary_submission.sql through 004_exchange_delivery.sql.
-- New entries are pooled until six vectorized diaries are available. The
-- database then prefers a same-category diary above the cosine threshold and
-- otherwise falls back to the closest diary in the entire pool.

create extension if not exists vector with schema extensions;

alter table public.entries
add column if not exists category text not null default 'other';

alter table public.entries
add column if not exists embedding extensions.vector(384);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'entries_category_check'
      and conrelid = 'public.entries'::regclass
  ) then
    alter table public.entries
    add constraint entries_category_check
    check (category in ('daily', 'work_school', 'relationships', 'hobbies', 'wellbeing', 'other'));
  end if;
end
$$;

create index if not exists entries_waiting_category_index
on public.entries (question_id, category, created_at)
where status = 'waiting';

create index if not exists entries_waiting_embedding_hnsw_index
on public.entries using hnsw (embedding extensions.vector_cosine_ops)
where status = 'waiting' and embedding is not null;

create or replace function public.submit_entry_and_match(
  p_question_id uuid,
  p_body text,
  p_image_path text,
  p_category text,
  p_embedding extensions.vector(384)
)
returns table(status text, exchange_id uuid, pool_size integer)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  waiting_entry_id uuid;
  submitted_entry_id uuid;
  new_exchange_id uuid;
  waiting_pool_size integer;
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if char_length(trim(p_body)) not between 1 and 500 then
    raise exception 'INVALID_ENTRY_BODY';
  end if;

  if p_category not in ('daily', 'work_school', 'relationships', 'hobbies', 'wellbeing', 'other') then
    raise exception 'INVALID_ENTRY_CATEGORY';
  end if;

  if p_image_path is not null
     and p_image_path not like auth.uid()::text || '/%' then
    raise exception 'INVALID_IMAGE_PATH';
  end if;

  if not exists (
    select 1
    from public.questions as question_row
    where question_row.id = p_question_id
      and question_row.status = 'open'
  ) then
    raise exception 'QUESTION_NOT_OPEN';
  end if;

  -- One lock per question keeps pool counting and matching atomic.
  perform pg_advisory_xact_lock(hashtextextended(p_question_id::text, 0));

  if exists (
    select 1
    from public.entries
    where question_id = p_question_id and author_id = auth.uid()
  ) then
    return query select 'already_submitted'::text, null::uuid, null::integer;
    return;
  end if;

  -- Entries created before this migration have no embedding, so they are not
  -- candidates for semantic matching.
  select count(*)::integer
  into waiting_pool_size
  from public.entries
  where question_id = p_question_id
    and status = 'waiting'
    and embedding is not null;

  if waiting_pool_size < 5 then
    insert into public.entries (question_id, author_id, body, image_path, category, embedding, status)
    values (p_question_id, auth.uid(), trim(p_body), p_image_path, p_category, p_embedding, 'waiting');

    return query select 'waiting'::text, null::uuid, waiting_pool_size + 1;
    return;
  end if;

  -- First prefer a same-category candidate that is semantically close enough.
  select candidate.id
  into waiting_entry_id
  from (
    select id, 1 - (embedding <=> p_embedding) as similarity
    from public.entries
    where question_id = p_question_id
      and status = 'waiting'
      and embedding is not null
      and category = p_category
  ) as candidate
  where candidate.similarity >= 0.55
  order by candidate.similarity desc, candidate.id
  limit 1
  for update skip locked;

  -- If no same-category diary reaches the threshold, always choose the
  -- closest diary from the whole pool so users are never left waiting longer.
  if waiting_entry_id is null then
    select candidate.id
    into waiting_entry_id
    from (
      select id, 1 - (embedding <=> p_embedding) as similarity
      from public.entries
      where question_id = p_question_id
        and status = 'waiting'
        and embedding is not null
    ) as candidate
    order by candidate.similarity desc, candidate.id
    limit 1
    for update skip locked;
  end if;

  if waiting_entry_id is null then
    raise exception 'MATCH_CANDIDATE_NOT_FOUND';
  end if;

  insert into public.entries (question_id, author_id, body, image_path, category, embedding, status)
  values (p_question_id, auth.uid(), trim(p_body), p_image_path, p_category, p_embedding, 'matched')
  returning id into submitted_entry_id;

  update public.entries
  set status = 'matched'
  where id = waiting_entry_id;

  insert into public.exchanges (question_id, first_entry_id, second_entry_id)
  values (p_question_id, waiting_entry_id, submitted_entry_id)
  returning id into new_exchange_id;

  return query select 'matched'::text, new_exchange_id, waiting_pool_size + 1;
end;
$$;

revoke all on function public.submit_entry_and_match(uuid, text, text, text, extensions.vector) from public;
grant execute on function public.submit_entry_and_match(uuid, text, text, text, extensions.vector) to authenticated;

