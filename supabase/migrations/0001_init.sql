-- AgroEquipe / GroupAgros: esquema multiempresa com isolamento por RLS.
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);
create table public.org_members (
  org_id uuid not null references public.organizations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'admin' check (role = 'admin'),
  primary key (org_id, user_id)
);

create sequence public.sync_seq;

create function public.is_member(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.org_members m where m.org_id = o and m.user_id = auth.uid())
$$;

create function public.create_organization(org_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  select org_id into new_id from public.org_members where user_id = auth.uid() limit 1;
  if new_id is not null then return new_id; end if;
  insert into public.organizations (name) values (org_name) returning id into new_id;
  insert into public.org_members (org_id, user_id) values (new_id, auth.uid());
  return new_id;
end $$;

create table public.employees (
  org_id uuid not null references public.organizations on delete cascade,
  id text not null,
  full_name text not null,
  nickname text not null default '',
  photo text not null default '' check (length(photo) < 200000),
  job_title text not null default '',
  sector text not null default '',
  hired_on text not null default '',
  schedule jsonb not null default '[]',
  notes text not null default '',
  active boolean not null default true,
  deactivated_on text,
  created_on text not null,
  updated_at timestamptz not null,
  seq bigint not null default 0,
  primary key (org_id, id)
);

create table public.records (
  org_id uuid not null,
  id text not null,
  employee_id text not null,
  date date not null,
  status text not null check (status in ('worked','off','worked_off','absent','justified','swap','none')),
  planned text not null check (planned in ('work','off')),
  swap_date date,
  comp_date date,
  comp_waived boolean not null default false,
  note text not null default '',
  updated_at timestamptz not null,
  seq bigint not null default 0,
  primary key (org_id, id),
  unique (org_id, employee_id, date),
  foreign key (org_id, employee_id) references public.employees (org_id, id)
);

create table public.overrides (
  org_id uuid not null,
  id text not null,
  employee_id text not null,
  date date not null,
  kind text not null check (kind in ('work','off','none')),
  reason text not null check (reason in ('manual','swap','compensation')),
  source_id text,
  updated_at timestamptz not null,
  seq bigint not null default 0,
  primary key (org_id, id),
  unique (org_id, employee_id, date),
  foreign key (org_id, employee_id) references public.employees (org_id, id)
);

create table public.settings (
  org_id uuid not null references public.organizations on delete cascade,
  id text not null check (id = 'settings'),
  farm_name text not null,
  max_consecutive int not null,
  min_rest_week int not null,
  comp_deadline_days int not null,
  sunday_every_weeks int not null,
  missing_days int not null,
  updated_at timestamptz not null,
  seq bigint not null default 0,
  primary key (org_id, id)
);

create table public.history (
  org_id uuid not null references public.organizations on delete cascade,
  id text not null,
  employee_id text,
  date date,
  summary text not null,
  author text not null default '',
  updated_at timestamptz not null,
  seq bigint not null default 0,
  primary key (org_id, id)
);

-- Auditoria no servidor: cópia de cada versão anterior, que o aplicativo não consegue apagar.
create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  table_name text not null,
  row_id text not null,
  action text not null,
  old_row jsonb,
  new_row jsonb,
  user_id uuid,
  at timestamptz not null default now()
);

create function public.stamp_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Última alteração vence: descarta envio atrasado de um aparelho que ficou offline.
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then return null; end if;
  new.seq := nextval('public.sync_seq');
  return new;
end $$;

create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (org_id, table_name, row_id, action, old_row, new_row, user_id)
  values (new.org_id, tg_table_name, new.id, tg_op,
          case when tg_op = 'UPDATE' then to_jsonb(old) - 'photo' end, to_jsonb(new) - 'photo', auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['employees','records','overrides','settings','history'] loop
    execute format('create index %I on public.%I (org_id, seq)', t || '_sync', t);
    execute format('create trigger stamp before insert or update on public.%I for each row execute function public.stamp_row()', t);
    if t <> 'history' then
      execute format('create trigger audit after insert or update on public.%I for each row execute function public.audit_row()', t);
    end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy sel on public.%I for select to authenticated using (public.is_member(org_id))', t);
    execute format('create policy ins on public.%I for insert to authenticated with check (public.is_member(org_id))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
    -- Nada é apagado pelo aplicativo; o histórico também não é alterado.
    if t <> 'history' then
      execute format('create policy upd on public.%I for update to authenticated using (public.is_member(org_id)) with check (public.is_member(org_id))', t);
      execute format('grant update on public.%I to authenticated', t);
    end if;
  end loop;
end $$;

alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.audit_log enable row level security;
create policy sel on public.organizations for select to authenticated using (public.is_member(id));
create policy sel on public.org_members for select to authenticated using (user_id = auth.uid());
create policy sel on public.audit_log for select to authenticated using (public.is_member(org_id));
revoke all on public.organizations, public.org_members, public.audit_log from anon, authenticated;
grant select on public.organizations, public.org_members, public.audit_log to authenticated;
revoke execute on function public.create_organization(text) from public, anon;
grant execute on function public.create_organization(text) to authenticated;
