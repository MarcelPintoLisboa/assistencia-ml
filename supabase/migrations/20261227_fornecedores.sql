-- =====================================================================================
-- Assistência ML — cadastro de fornecedores e fornecedor de cada produto.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261225_empresas_e_acessos.sql. Pode rodar mais de uma vez.
--
--  * assistencia_fornecedores: fornecedores de cada empresa (só a empresa aberta vê os seus).
--  * assistencia_produtos.fornecedor_id: fornecedor do produto (opcional). Sem ligação forte entre as
--    tabelas: se o fornecedor for excluído, o produto só aparece sem fornecedor.
--  * Todos da empresa cadastram e alteram fornecedores; só o administrador exclui.
-- =====================================================================================

create table if not exists public.assistencia_fornecedores (
  owner_id uuid not null default public.assistencia_dono() references public.assistencia_cad_empresas (id),
  id text not null,
  nome text not null check (trim(nome) <> ''),
  contato text not null default '',
  telefone text not null default '',
  email text not null default '',
  documento text not null default '',
  endereco text not null default '',
  notas text not null default '',
  criado_em timestamptz not null default now(),
  primary key (owner_id, id)
);
-- separado do create para também valer em quem já tinha rodado a primeira versão deste script
alter table public.assistencia_fornecedores add column if not exists foto text;
comment on column public.assistencia_fornecedores.foto is 'foto ou logo da empresa do fornecedor (data URI)';
comment on column public.assistencia_fornecedores.contato is 'pessoa de contato (vendedor, representante)';
comment on column public.assistencia_fornecedores.documento is 'CNPJ ou CPF';

alter table public.assistencia_fornecedores enable row level security;

drop policy if exists "fornecedores: ver" on public.assistencia_fornecedores;
create policy "fornecedores: ver" on public.assistencia_fornecedores for select to authenticated
  using (owner_id = (select public.assistencia_dono()));
drop policy if exists "fornecedores: cadastrar" on public.assistencia_fornecedores;
create policy "fornecedores: cadastrar" on public.assistencia_fornecedores for insert to authenticated
  with check (owner_id = (select public.assistencia_dono()));
drop policy if exists "fornecedores: alterar" on public.assistencia_fornecedores;
create policy "fornecedores: alterar" on public.assistencia_fornecedores for update to authenticated
  using (owner_id = (select public.assistencia_dono())) with check (owner_id = (select public.assistencia_dono()));
drop policy if exists "fornecedores: admin exclui" on public.assistencia_fornecedores;
create policy "fornecedores: admin exclui" on public.assistencia_fornecedores for delete to authenticated
  using (owner_id = (select public.assistencia_dono()) and (select public.assistencia_eh_admin()));

revoke all on public.assistencia_fornecedores from anon;
grant select, insert, update, delete on public.assistencia_fornecedores to authenticated;

alter table public.assistencia_produtos add column if not exists fornecedor_id text;
comment on column public.assistencia_produtos.fornecedor_id is 'id em assistencia_fornecedores da mesma empresa (null = sem fornecedor)';

-- a API do Supabase passa a enxergar a tabela e a coluna na hora
notify pgrst, 'reload schema';

-- Conferência: fornecedores por empresa
select e.nome as empresa, count(f.id) as fornecedores
from public.assistencia_cad_empresas e left join public.assistencia_fornecedores f on f.owner_id = e.id
group by e.id, e.nome order by 1;
