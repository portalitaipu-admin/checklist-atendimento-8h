create table if not exists reports (
  date date primary key,
  updated_at timestamptz not null default now(),
  summary_metro text not null default '',
  summary_vendas text not null default '',
  summary_volume24h text not null default '',
  summary_ia text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  report_date date not null references reports(date),
  protocol text not null,
  title text not null,
  city text not null default '',
  sector text not null,
  responsible text not null default '',
  summary text not null default '',
  done boolean not null default false,
  done_at timestamptz,
  done_by text,
  note text not null default '',
  manual boolean not null default false,
  created_at timestamptz not null default now(),
  unique (report_date, protocol),
  constraint items_sector_check check (sector in ('Comercial', 'Financeiro', 'Suporte', 'IA'))
);

create index if not exists items_report_date_idx on items (report_date);
create index if not exists items_pending_idx on items (report_date, done);
