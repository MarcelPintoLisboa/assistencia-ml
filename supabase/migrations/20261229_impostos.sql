-- =====================================================================================
-- Assistência ML — cadastro de impostos e separação deles no total da venda.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261225_empresas_e_acessos.sql. Pode rodar mais de uma vez.
--
--  * assistencia_impostos: impostos estaduais e federais de cada empresa, com a porcentagem. Todos da
--    empresa veem (aparecem na venda); só o administrador cadastra, altera e exclui.
--  * assistencia_produtos.impostos: ids dos impostos do produto. null = todos; vazio = nenhum.
--  * assistencia_vendas.impostos: valores separados no momento da venda. Mudar ou excluir um imposto
--    depois não altera vendas antigas. O total da venda não muda: os impostos já estão dentro dele.
-- =====================================================================================

create table if not exists public.assistencia_impostos (
  owner_id uuid not null default public.assistencia_dono() references public.assistencia_cad_empresas (id),
  id text not null,
  nome text not null check (trim(nome) <> ''),
  esfera text not null check (esfera in ('estadual', 'federal')),
  percentual numeric(6, 3) not null check (percentual > 0 and percentual < 100),
  criado_em timestamptz not null default now(),
  primary key (owner_id, id)
);

alter table public.assistencia_impostos enable row level security;

drop policy if exists "impostos: ver" on public.assistencia_impostos;
create policy "impostos: ver" on public.assistencia_impostos for select to authenticated
  using (owner_id = (select public.assistencia_dono()));
drop policy if exists "impostos: admin cadastra" on public.assistencia_impostos;
create policy "impostos: admin cadastra" on public.assistencia_impostos for insert to authenticated
  with check (owner_id = (select public.assistencia_dono()) and (select public.assistencia_eh_admin()));
drop policy if exists "impostos: admin altera" on public.assistencia_impostos;
create policy "impostos: admin altera" on public.assistencia_impostos for update to authenticated
  using (owner_id = (select public.assistencia_dono()) and (select public.assistencia_eh_admin()))
  with check (owner_id = (select public.assistencia_dono()) and (select public.assistencia_eh_admin()));
drop policy if exists "impostos: admin exclui" on public.assistencia_impostos;
create policy "impostos: admin exclui" on public.assistencia_impostos for delete to authenticated
  using (owner_id = (select public.assistencia_dono()) and (select public.assistencia_eh_admin()));

revoke all on public.assistencia_impostos from anon;
grant select, insert, update, delete on public.assistencia_impostos to authenticated;

alter table public.assistencia_produtos add column if not exists impostos text[];
comment on column public.assistencia_produtos.impostos is 'ids em assistencia_impostos (null = todos os impostos da empresa; vazio = nenhum)';
alter table public.assistencia_vendas add column if not exists impostos jsonb;
comment on column public.assistencia_vendas.impostos is 'impostos incluídos no total: [{nome, esfera, percentual, valor}] (null = venda anterior ao cadastro)';

-- a API do Supabase passa a enxergar a tabela e as colunas na hora
notify pgrst, 'reload schema';

-- Conferência: impostos por empresa
select e.nome as empresa, i.nome, i.esfera, i.percentual
from public.assistencia_impostos i join public.assistencia_cad_empresas e on e.id = i.owner_id order by 1, 3, 2;
