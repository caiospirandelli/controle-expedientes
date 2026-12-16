-- =====================================================================
-- Controle de Expedientes — esquema do banco (Supabase / Postgres)
-- Cada usuário só enxerga e altera os próprios dados (RLS).
-- Toda alteração ou exclusão guarda a versão anterior em "historico".
-- =====================================================================

-- 1) Expedientes: uma linha por expediente; o conteúdo fica em "data" (jsonb)
create table if not exists public.expedientes (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 2) Configuração do usuário: etapas, etiquetas e alerta amarelo
create table if not exists public.config (
  user_id    uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb       not null,
  updated_at timestamptz not null default now()
);

-- 3) Histórico de versões (backup automático de cada alteração)
create table if not exists public.historico (
  hist_id     bigserial   primary key,
  user_id     uuid        not null,
  tabela      text        not null,
  registro_id text,
  operacao    text        not null,
  data        jsonb,
  gravado_em  timestamptz not null default now()
);
create index if not exists historico_user_idx on public.historico (user_id, gravado_em desc);

-- Gatilho que copia a versão anterior para o histórico
create or replace function public.guardar_versao_anterior()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- to_jsonb(old) evita erro na tabela config, que não tem coluna "id"
  insert into public.historico (user_id, tabela, registro_id, operacao, data)
  values (old.user_id, tg_table_name, to_jsonb(old) ->> 'id', tg_op, old.data);
  return null;
end;
$$;

drop trigger if exists expedientes_versao on public.expedientes;
create trigger expedientes_versao
  after update or delete on public.expedientes
  for each row execute function public.guardar_versao_anterior();

drop trigger if exists config_versao on public.config;
create trigger config_versao
  after update or delete on public.config
  for each row execute function public.guardar_versao_anterior();

-- Segurança: Row Level Security
alter table public.expedientes enable row level security;
alter table public.config      enable row level security;
alter table public.historico   enable row level security;

drop policy if exists "expedientes do proprio usuario" on public.expedientes;
create policy "expedientes do proprio usuario" on public.expedientes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "config do proprio usuario" on public.config;
create policy "config do proprio usuario" on public.config
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Histórico: o usuário só pode LER o próprio histórico (quem grava é o gatilho)
drop policy if exists "historico somente leitura" on public.historico;
create policy "historico somente leitura" on public.historico
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke execute on function public.guardar_versao_anterior() from public, anon, authenticated;
