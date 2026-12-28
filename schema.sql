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
