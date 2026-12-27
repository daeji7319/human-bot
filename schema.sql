-- 《인간봇》 humanbot_* tables (safe to re-run)
-- 1) users
create table if not exists public.humanbot_users (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  recovery_code text not null unique,
  status text not null default 'offline' check (status in ('online','offline')),
  last_seen timestamptz,
  score integer not null default 0,
  answers integer not null default 0,
  speed_sum integer not null default 0,
  rating_sum integer not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint humanbot_users_nickname_len check (char_length(nickname) between 1 and 12)
);
create unique index if not exists humanbot_users_nickname_lower_key on public.humanbot_users (lower(nickname));

-- 2) questions
create table if not exists public.humanbot_questions (
  id uuid primary key default gen_random_uuid(),
  questioner_id uuid not null references public.humanbot_users(id) on delete cascade,
  questioner_name text not null default '질문자',
  body text not null,
  status text not null default 'waiting' check (status in ('waiting','assigned','answered','cancelled')),
  assigned_to uuid references public.humanbot_users(id) on delete set null,
  assigned_name text,
  assigned_at timestamptz,
  deadline_at timestamptz,
  answer_body text,
  answered_at timestamptz,
  response_ms integer,
  rating integer check (rating is null or rating between 1 and 5),
  reaction text check (reaction is null or reaction in ('ai','human','sense')),
  rated_at timestamptz,
  hidden boolean not null default false,
  report_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint humanbot_questions_body_len check (char_length(body) between 1 and 300),
  constraint humanbot_questions_answer_len check (answer_body is null or char_length(answer_body) between 1 and 600)
);
create index if not exists humanbot_questions_status_created_idx on public.humanbot_questions (status, created_at desc);
create index if not exists humanbot_questions_questioner_idx on public.humanbot_questions (questioner_id, created_at desc);
create index if not exists humanbot_questions_assigned_idx on public.humanbot_questions (assigned_to, created_at desc);

-- 3) reports
create table if not exists public.humanbot_reports (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.humanbot_questions(id) on delete cascade,
  reporter_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 40),
  detail text check (detail is null or char_length(detail) <= 200),
  created_at timestamptz not null default now(),
  unique (question_id, reporter_id)
);
create index if not exists humanbot_reports_question_idx on public.humanbot_reports (question_id);

-- 4) triggers
create or replace function public.humanbot_questions_before_update()
returns trigger language plpgsql as $$
begin
  if new.status = 'assigned' and old.status is distinct from 'assigned' then
    new.assigned_at := now();
    new.deadline_at := now() + interval '60 seconds';
    new.answer_body := null;
    new.answered_at := null;
    new.response_ms := null;
  elsif new.status = 'waiting' and old.status = 'assigned' then
    new.assigned_to := null;
    new.assigned_name := null;
    new.assigned_at := null;
    new.deadline_at := null;
  elsif new.status = 'answered' and old.status is distinct from 'answered' then
    new.answered_at := coalesce(new.answered_at, now());
    new.response_ms := greatest(0, (extract(epoch from (coalesce(new.answered_at, now()) - coalesce(old.assigned_at, now()))) * 1000)::int);
  end if;
  return new;
end $$;

drop trigger if exists trg_humanbot_questions_before_update on public.humanbot_questions;
create trigger trg_humanbot_questions_before_update
  before update on public.humanbot_questions
  for each row execute function public.humanbot_questions_before_update();

create or replace function public.humanbot_questions_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  sp integer;
  pts integer;
begin
  if new.status = 'answered' and old.status is distinct from 'answered' and new.assigned_to is not null then
    sp := round(coalesce(new.response_ms, 0) / 1000.0)::int;
    update public.humanbot_users
      set answers = answers + 1,
          speed_sum = speed_sum + greatest(0, least(3600, sp)),
          updated_at = now()
      where id = new.assigned_to;
  end if;

  if new.rating is not null and old.rating is null and new.assigned_to is not null then
    sp := round(coalesce(new.response_ms, 600000) / 1000.0)::int;
    pts := new.rating * 10
         + case new.reaction when 'ai' then 15 when 'sense' then 10 when 'human' then 3 else 0 end
         + greatest(0, least(10, (60 - sp) / 6));
    update public.humanbot_users
      set score = score + pts,
          rating_sum = rating_sum + new.rating,
          rating_count = rating_count + 1,
          updated_at = now()
      where id = new.assigned_to;
  end if;
  return new;
end $$;

drop trigger if exists trg_humanbot_questions_after_update on public.humanbot_questions;
create trigger trg_humanbot_questions_after_update
  after update on public.humanbot_questions
  for each row execute function public.humanbot_questions_after_update();

create or replace function public.humanbot_reports_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare cnt integer;
begin
  update public.humanbot_questions
    set report_count = report_count + 1
    where id = new.question_id
    returning report_count into cnt;
  if coalesce(cnt, 0) >= 3 then
    update public.humanbot_questions set hidden = true where id = new.question_id;
  end if;
  return new;
end $$;

drop trigger if exists trg_humanbot_reports_after_insert on public.humanbot_reports;
create trigger trg_humanbot_reports_after_insert
  after insert on public.humanbot_reports
  for each row execute function public.humanbot_reports_after_insert();

-- 5) rpc: login by recovery code (recovery_code itself is never selectable)
create or replace function public.humanbot_login(p_code text)
returns table (
  id uuid, nickname text, score integer, answers integer, speed_sum integer,
  rating_sum integer, rating_count integer, created_at timestamptz
)
language sql security definer set search_path = public as $$
  select u.id, u.nickname, u.score, u.answers, u.speed_sum, u.rating_sum, u.rating_count, u.created_at
  from public.humanbot_users u
  where upper(u.recovery_code) = upper(trim(p_code))
  limit 1;
$$;

-- 6) RLS
alter table public.humanbot_users enable row level security;
alter table public.humanbot_questions enable row level security;
alter table public.humanbot_reports enable row level security;

drop policy if exists humanbot_users_select on public.humanbot_users;
drop policy if exists humanbot_users_insert on public.humanbot_users;
drop policy if exists humanbot_users_update on public.humanbot_users;
create policy humanbot_users_select on public.humanbot_users for select to anon, authenticated using (true);
create policy humanbot_users_insert on public.humanbot_users for insert to anon, authenticated with check (true);
create policy humanbot_users_update on public.humanbot_users for update to anon, authenticated using (true) with check (true);

drop policy if exists humanbot_questions_select on public.humanbot_questions;
drop policy if exists humanbot_questions_insert on public.humanbot_questions;
drop policy if exists humanbot_questions_update on public.humanbot_questions;
create policy humanbot_questions_select on public.humanbot_questions for select to anon, authenticated using (true);
create policy humanbot_questions_insert on public.humanbot_questions for insert to anon, authenticated with check (true);
create policy humanbot_questions_update on public.humanbot_questions for update to anon, authenticated using (true) with check (true);

drop policy if exists humanbot_reports_select on public.humanbot_reports;
drop policy if exists humanbot_reports_insert on public.humanbot_reports;
create policy humanbot_reports_select on public.humanbot_reports for select to anon, authenticated using (true);
create policy humanbot_reports_insert on public.humanbot_reports for insert to anon, authenticated with check (true);

-- 7) column-level grants (anon)
revoke all on public.humanbot_users from anon, authenticated;
grant select (id, nickname, status, last_seen, score, answers, speed_sum, rating_sum, rating_count, created_at, updated_at) on public.humanbot_users to anon, authenticated;
grant insert (nickname, recovery_code) on public.humanbot_users to anon, authenticated;
grant update (nickname, status, last_seen) on public.humanbot_users to anon, authenticated;

revoke all on public.humanbot_questions from anon, authenticated;
grant select on public.humanbot_questions to anon, authenticated;
grant insert (questioner_id, questioner_name, body) on public.humanbot_questions to anon, authenticated;
grant update (status, assigned_to, assigned_name, answer_body, rating, reaction, rated_at) on public.humanbot_questions to anon, authenticated;

revoke all on public.humanbot_reports from anon, authenticated;
grant select on public.humanbot_reports to anon, authenticated;
grant insert (question_id, reporter_id, reason, detail) on public.humanbot_reports to anon, authenticated;

revoke all on function public.humanbot_login(text) from public;
grant execute on function public.humanbot_login(text) to anon, authenticated;

notify pgrst, 'reload schema';
