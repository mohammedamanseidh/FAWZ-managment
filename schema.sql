create table if not exists shops(
  id text primary key, name text not null, off boolean not null default false,
  banks jsonb not null, rev bigint not null default 0,
  joined timestamptz not null default now(), last timestamptz);
create table if not exists users(
  id text primary key, shop_id text not null references shops(id), role text not null check(role in('o','s')),
  name text not null, phone text not null, pw text, off boolean not null default false,
  gone boolean not null default false, code text unique, made timestamptz not null default now());
create unique index if not exists users_phone on users(phone) where not gone;
create index if not exists users_shop on users(shop_id);
create table if not exists sessions(
  token text primary key, user_id text references users(id) on delete cascade, until timestamptz not null);
create table if not exists resets(
  code text primary key, user_id text not null references users(id) on delete cascade, until timestamptz not null);
create table if not exists asks(user_id text primary key references users(id) on delete cascade, at timestamptz not null default now());
create table if not exists goods(
  shop_id text not null references shops(id), k text not null, d jsonb not null, rev bigint not null, primary key(shop_id,k));
create table if not exists events(
  shop_id text not null references shops(id), i text not null, k text not null, g text, by text not null, t bigint not null,
  d jsonb not null, void boolean not null default false, rev bigint not null, at timestamptz not null default now(), primary key(shop_id,i));
create index if not exists events_rev on events(shop_id,rev);
create index if not exists events_g on events(shop_id,g) where not void;
create table if not exists chat(
  shop_id text not null references shops(id), i text not null, by text not null, t bigint not null, d jsonb not null,
  void boolean not null default false, rev bigint not null, primary key(shop_id,i));
create index if not exists chat_rev on chat(shop_id,rev);
create table if not exists msgs(id bigserial primary key, shop_id text references shops(id), text text not null, at timestamptz not null default now());
create table if not exists log(id bigserial primary key, s text not null, at timestamptz not null default now());
create table if not exists admin(id int primary key check(id=1), pw text not null, setup text not null);
create table if not exists admin_sessions(token text primary key, until timestamptz not null);
-- an owner has up to three shops around one shared store. Staff belong to one shop.
alter table shops add column if not exists places jsonb not null default '[{"id":"1","n":""}]';
alter table users add column if not exists place text not null default '1';
alter table users add column if not exists fresh bigint not null default 0;
-- the first month is free, then the owner buys more time. plan is what was bought last: {"p":"year","n":2}
alter table shops add column if not exists until timestamptz not null default now()+interval '30 days';
alter table shops add column if not exists plan jsonb;
create table if not exists settings(k text primary key, d jsonb not null);
create table if not exists promos(code text primary key, name text not null, pct int not null default 0, off boolean not null default false, made timestamptz not null default now());
create table if not exists buys(
  id text primary key, shop_id text not null references shops(id), plan text not null, n int not null, list numeric not null, pay numeric not null,
  promo text references promos(code), bank text not null, ref text not null, state text not null default 'wait' check(state in('wait','ok','no')),
  at timestamptz not null default now(), done timestamptz);
create unique index if not exists buys_one on buys(shop_id) where state='wait';
create unique index if not exists buys_ref on buys(lower(ref)) where state<>'no';
create table if not exists codes(k text primary key, h text not null, tries int not null default 0, until timestamptz not null);

-- phones and browsers of owners that want a notification when the staff sell
create table if not exists pushes(url text primary key, user_id text not null references users(id) on delete cascade, keys jsonb not null, lang text not null default 'en', at timestamptz not null default now());
create index if not exists pushes_user on pushes(user_id);
