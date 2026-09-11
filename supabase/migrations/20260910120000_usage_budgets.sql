-- Per-user daily budgets for the hosted AI and speech endpoints.
--
-- The Edge Functions call consume_budget() before forwarding a request and
-- record_usage() once the upstream reply is in. Both run as SECURITY DEFINER
-- so the anon/authenticated roles never touch the table directly.

create table if not exists public.usage_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  ai_requests integer not null default 0,
  ai_input_tokens bigint not null default 0,
  ai_output_tokens bigint not null default 0,
  tts_requests integer not null default 0,
  tts_bytes bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.usage_daily enable row level security;

-- Users may read their own rows (the app shows remaining budget); nobody writes directly.
create policy "usage_daily: read own" on public.usage_daily
  for select using (auth.uid() = user_id);

-- Limits live in one place so the functions and the dashboard agree.
create table if not exists public.usage_limits (
  id smallint primary key default 1 check (id = 1),
  ai_requests_per_day integer not null default 200,
  ai_output_tokens_per_day bigint not null default 150000,
  tts_bytes_per_day bigint not null default 60000,
  global_ai_requests_per_day integer not null default 2000,
  global_tts_bytes_per_day bigint not null default 600000
);
insert into public.usage_limits (id) values (1) on conflict do nothing;
alter table public.usage_limits enable row level security;
create policy "usage_limits: read" on public.usage_limits for select using (true);

-- Reserve one AI request for `uid`. Returns true when within budget.
create or replace function public.consume_ai_request(uid uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  lim usage_limits%rowtype;
  today date := (now() at time zone 'utc')::date;
  mine usage_daily%rowtype;
  global_requests integer;
begin
  select * into lim from usage_limits where id = 1;
  insert into usage_daily (user_id, day) values (uid, today)
    on conflict (user_id, day) do nothing;
  select * into mine from usage_daily where user_id = uid and day = today for update;
  select coalesce(sum(ai_requests), 0) into global_requests from usage_daily where day = today;
  if mine.ai_requests >= lim.ai_requests_per_day
     or mine.ai_output_tokens >= lim.ai_output_tokens_per_day
     or global_requests >= lim.global_ai_requests_per_day then
    return false;
  end if;
  update usage_daily set ai_requests = ai_requests + 1, updated_at = now()
    where user_id = uid and day = today;
  return true;
end;
$$;

-- Record the tokens an AI request actually used.
create or replace function public.record_ai_usage(uid uuid, input_tokens bigint, output_tokens bigint)
returns void
language sql
security definer
set search_path = public
as $$
  update usage_daily
    set ai_input_tokens = ai_input_tokens + greatest(input_tokens, 0),
        ai_output_tokens = ai_output_tokens + greatest(output_tokens, 0),
        updated_at = now()
    where user_id = uid and day = (now() at time zone 'utc')::date;
$$;

-- Reserve `nbytes` of speech synthesis for `uid`. Returns true when within budget.
create or replace function public.consume_tts_bytes(uid uuid, nbytes integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  lim usage_limits%rowtype;
  today date := (now() at time zone 'utc')::date;
  mine usage_daily%rowtype;
  global_bytes bigint;
begin
  select * into lim from usage_limits where id = 1;
  insert into usage_daily (user_id, day) values (uid, today)
    on conflict (user_id, day) do nothing;
  select * into mine from usage_daily where user_id = uid and day = today for update;
  select coalesce(sum(tts_bytes), 0) into global_bytes from usage_daily where day = today;
  if mine.tts_bytes + nbytes > lim.tts_bytes_per_day
     or global_bytes + nbytes > lim.global_tts_bytes_per_day then
    return false;
  end if;
  update usage_daily
    set tts_requests = tts_requests + 1, tts_bytes = tts_bytes + nbytes, updated_at = now()
    where user_id = uid and day = today;
  return true;
end;
$$;

revoke all on function public.consume_ai_request(uuid) from public;
revoke all on function public.record_ai_usage(uuid, bigint, bigint) from public;
revoke all on function public.consume_tts_bytes(uuid, integer) from public;
grant execute on function public.consume_ai_request(uuid) to service_role;
grant execute on function public.record_ai_usage(uuid, bigint, bigint) to service_role;
grant execute on function public.consume_tts_bytes(uuid, integer) to service_role;
