-- =====================================================================================
-- Assistência ML — cadastro de tipos de produto (antes "categoria", com lista fixa no app).
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer o script 20261124_equipe_e_permissoes.sql. Pode rodar mais de uma vez sem problema.
--
--  * assistencia_tipos: tipos de cada empresa, já com os 6 que existiam (Drones, Video games,
--    Controles, Jogos, Acessórios, Peças). Empresa criada depois recebe os mesmos 6 pelo app.
--  * assistencia_produtos.categoria continua com esse nome (versões antigas do app usam a
--    coluna) e guarda o id do tipo. Os produtos já cadastrados não mudam.
--  * Todos da empresa cadastram e alteram tipos; só o administrador exclui.
-- =====================================================================================

create table if not exists public.assistencia_tipos (
  owner_id uuid not null default public.assistencia_dono() references auth.users (id) on delete cascade,
  id text not null,
  nome text not null check (trim(nome) <> ''),
  icone text not null default 'pricetag-outline',
  criado_em timestamptz not null default now(),
  -- os tipos iniciais têm o mesmo id em todas as empresas
  primary key (owner_id, id)
);
create unique index if not exists assistencia_tipos_nome_idx on public.assistencia_tipos (owner_id, lower(nome));

alter table public.assistencia_tipos enable row level security;

drop policy if exists "tipos: ver" on public.assistencia_tipos;
create policy "tipos: ver" on public.assistencia_tipos for select to authenticated
  using (owner_id = public.assistencia_dono());
drop policy if exists "tipos: cadastrar" on public.assistencia_tipos;
create policy "tipos: cadastrar" on public.assistencia_tipos for insert to authenticated
  with check (owner_id = public.assistencia_dono());
drop policy if exists "tipos: alterar" on public.assistencia_tipos;
create policy "tipos: alterar" on public.assistencia_tipos for update to authenticated
  using (owner_id = public.assistencia_dono()) with check (owner_id = public.assistencia_dono());
drop policy if exists "tipos: admin exclui" on public.assistencia_tipos;
create policy "tipos: admin exclui" on public.assistencia_tipos for delete to authenticated
  using (owner_id = public.assistencia_dono() and public.assistencia_eh_admin());

revoke all on public.assistencia_tipos from anon;
grant select, insert, update, delete on public.assistencia_tipos to authenticated;

-- Cadastra os tipos que já existiam em cada empresa que ainda não tem nenhum tipo
-- (rodar de novo não traz de volta tipo renomeado ou excluído)
insert into public.assistencia_tipos (owner_id, id, nome, icone)
select e.owner_id, t.id, t.nome, t.icone
from (select distinct owner_id from public.assistencia_usuarios) e
cross join (values
  ('drone', 'Drones', 'airplane-outline'),
  ('videogame', 'Video games', 'game-controller-outline'),
  ('controle', 'Controles', 'radio-outline'),
  ('jogo', 'Jogos', 'disc-outline'),
  ('acessorio', 'Acessórios', 'headset-outline'),
  ('peca', 'Peças', 'hardware-chip-outline')
) as t (id, nome, icone)
where not exists (select 1 from public.assistencia_tipos x where x.owner_id = e.owner_id)
on conflict do nothing;

-- A coluna categoria deixa de aceitar só a lista fixa
do $$
declare
  r record;
begin
  for r in
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attname = 'categoria'
    where c.conrelid = 'public.assistencia_produtos'::regclass and c.contype = 'c' and c.conkey = array[a.attnum]
  loop
    execute format('alter table public.assistencia_produtos drop constraint %I', r.conname);
  end loop;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'assistencia_produtos'
               and column_name = 'categoria' and data_type = 'USER-DEFINED') then
    alter table public.assistencia_produtos alter column categoria drop default;
    alter table public.assistencia_produtos alter column categoria type text using categoria::text;
  end if;
end $$;

-- a API do Supabase passa a enxergar a tabela nova na hora
notify pgrst, 'reload schema';

-- Conferência: tipos cadastrados por empresa
select owner_id, id, nome, icone from public.assistencia_tipos order by owner_id, nome;
