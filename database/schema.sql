-- Application tables only; PostgreSQL credentials stay on the server.
create table if not exists verdict_sessions (
  id text primary key,
  created_at timestamptz not null default now(),
  locale text not null,
  case1_verdict boolean,
  case2_verdict boolean,
  case3_verdict boolean,
  case4_verdict boolean,
  case5_verdict boolean,
  case6_verdict boolean,
  case7_verdict boolean,
  case8_verdict boolean,
  case9_verdict boolean,
  case10_verdict boolean,
  case1_time_ms integer,
  case2_time_ms integer,
  case3_time_ms integer,
  case4_time_ms integer,
  case5_time_ms integer,
  case6_time_ms integer,
  case7_time_ms integer,
  case8_time_ms integer,
  case9_time_ms integer,
  case10_time_ms integer,
  completed boolean not null default false,
  completed_at timestamptz,
  user_agent text
);

create table if not exists case_votes (
  id uuid primary key default gen_random_uuid(),
  case_id integer not null check (case_id between 1 and 10),
  verdict boolean not null,
  session_id text,
  created_at timestamptz not null default now()
);

create index if not exists case_votes_case_id_idx on case_votes (case_id);
create index if not exists verdict_sessions_created_at_idx on verdict_sessions (created_at desc);
