-- =====================================================================================
-- Assistência ML — níveis de acesso: o que cada nível de usuário pode ou não fazer.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261227_fornecedores.sql e 20261228_controle_de_acessos.sql. Pode rodar mais de uma vez.
--
--  * assistencia_niveis: níveis criados pelo administrador de cada empresa, com a lista do que é
--    permitido. A linha 'padrao' é o nível "Usuário"; sem ela, valem as permissões de antes.
--  * assistencia_usuarios.nivel: nível da pessoa naquela empresa. null = "Usuário". Administrador faz
--    tudo e não usa nível.
--  * O banco recusa cadastrar, alterar, excluir e cancelar sem a permissão. Ver telas, custo e lucro,
--    dar desconto e a diferença entre editar produto e só ajustar o estoque são controlados pelo app.
--  * Os bloqueios da versão 1.16 (assistencia_loja.bloqueios) viram o nível "Usuário" da empresa.
-- =====================================================================================

create table if not exists public.assistencia_niveis (
  owner_id uuid not null references public.assistencia_cad_empresas (id),
  id text not null,
  nome text not null check (trim(nome) <> ''),
  permissoes text[] not null default '{}',
  criado_em timestamptz not null default now(),
  primary key (owner_id, id)
);
create unique index if not exists assistencia_niveis_nome_idx on public.assistencia_niveis (owner_id, lower(trim(nome)));

alter table public.assistencia_niveis enable row level security;
drop policy if exists "niveis: admin" on public.assistencia_niveis;
create policy "niveis: admin" on public.assistencia_niveis for all to authenticated
  using (public.assistencia_administra(owner_id)) with check (public.assistencia_administra(owner_id));
revoke all on public.assistencia_niveis from anon;
grant select, insert, update, delete on public.assistencia_niveis to authenticated;

-- Nível em uso não pode ser excluído, e só vale nível da própria empresa
alter table public.assistencia_usuarios add column if not exists nivel text;
comment on column public.assistencia_usuarios.nivel is 'id em assistencia_niveis (null = nível "Usuário"). Não vale para administradores';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'assistencia_usuarios_nivel_fk') then
    alter table public.assistencia_usuarios add constraint assistencia_usuarios_nivel_fk
      foreign key (owner_id, nivel) references public.assistencia_niveis (owner_id, id);
  end if;
end $$;

-- Bloqueios da versão 1.16 -> nível "Usuário"
insert into public.assistencia_niveis (owner_id, id, nome, permissoes)
select l.owner_id, 'padrao', 'Usuário', array(
  select p from unnest(array[
    'vendas.ver', 'vendas.registrar', 'vendas.desconto',
    'produtos.ver', 'produtos.cadastrar', 'produtos.editar', 'produtos.estoque', 'produtos.arquivo', 'produtos.indicadores',
    'tipos.editar', 'fornecedores.ver', 'fornecedores.editar',
    'clientes.ver', 'clientes.editar', 'clientes.excluir', 'agenda.ver', 'agenda.editar', 'agenda.excluir',
    'ordens.ver', 'ordens.editar', 'ordens.status', 'ordens.excluir']) p
  where split_part(p, '.', 1) <> all (l.bloqueios)
    and not (p = 'produtos.arquivo' and 'arquivo_produtos' = any (l.bloqueios))
    and not (p = 'produtos.indicadores' and 'indicadores_produtos' = any (l.bloqueios)))
from public.assistencia_loja l where l.bloqueios <> '{}'
on conflict do nothing;

-- A pessoa logada pode fazer pelo menos uma destas ações na empresa aberta?
create or replace function public.assistencia_pode(variadic p_acoes text[])
returns boolean language sql stable security definer set search_path = public as $$
  select public.assistencia_eh_admin() or exists (
    select 1 from assistencia_usuarios u
    left join assistencia_niveis n on n.owner_id = u.owner_id and n.id = coalesce(u.nivel, 'padrao')
    cross join unnest(p_acoes) a
    where u.user_id = auth.uid() and u.ativo and u.owner_id = public.assistencia_dono()
      and case when n.id is not null then a = any (n.permissoes)
          -- nível "Usuário" nunca alterado: tudo, menos o que era só do administrador
          else a <> all (array['vendas.cancelar', 'vendas.indicadores', 'produtos.custo', 'produtos.excluir',
                               'tipos.excluir', 'fornecedores.excluir', 'ordens.etiquetas']) end)
$$;

-- Nível da pessoa logada na empresa aberta. permissoes null = "Usuário" nunca alterado.
create or replace function public.assistencia_minhas_permissoes()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('nome', n.nome, 'permissoes', n.permissoes)
  from assistencia_usuarios u
  left join assistencia_niveis n on n.owner_id = u.owner_id and n.id = coalesce(u.nivel, 'padrao')
  where u.user_id = auth.uid() and u.ativo and u.owner_id = public.assistencia_dono() limit 1
$$;

-- Como assistencia_definir_acessos, com o nível de cada empresa, tudo na mesma gravação:
--  p_acessos: [{"empresa": "<id>", "papel": "admin" | "usuario" | "nenhum", "nivel": "<id do nível>" | null}]
create or replace function public.assistencia_definir_acessos_e_niveis(p_email text, p_senha text, p_nome text, p_acessos jsonb)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_r json;
  a record;
begin
  -- confere tudo: administrador das empresas, dono, próprio acesso…
  v_r := public.assistencia_definir_acessos(p_email, p_senha, p_nome, p_acessos);
  for a in select x.empresa, x.papel, nullif(x.nivel, 'padrao') as nivel
           from jsonb_to_recordset(p_acessos) as x(empresa uuid, papel text, nivel text) loop
    if a.papel = 'usuario' and a.nivel is not null
       and not exists (select 1 from assistencia_niveis n where n.owner_id = a.empresa and n.id = a.nivel) then
      raise exception 'Nível de acesso não encontrado. Abra a tela de novo.';
    end if;
    update assistencia_usuarios u set nivel = case when a.papel = 'usuario' then a.nivel end
    where u.owner_id = a.empresa
      and (u.email = v_email or u.user_id = (select id from auth.users where lower(email) = v_email limit 1));
  end loop;
  return v_r;
end $$;

revoke all on function public.assistencia_pode(text[]), public.assistencia_minhas_permissoes(),
  public.assistencia_definir_acessos_e_niveis(text, text, text, jsonb) from public, anon;
grant execute on function public.assistencia_pode(text[]), public.assistencia_minhas_permissoes(),
  public.assistencia_definir_acessos_e_niveis(text, text, text, jsonb) to authenticated;

-- Regras por ação, somadas às que já existem (restritivas: as duas precisam aceitar). Uma ação que mexe
-- em outra tabela conta também: a venda baixa o estoque, importar produtos cria fornecedores, excluir a
-- OS solta os agendamentos dela. O upsert do app passa pela regra de inclusão mesmo ao alterar.
do $$
declare
  r record;
  v_nome text;
  v_regra text;
begin
  for r in select * from (values
    ('assistencia_clientes', 'insert', array['clientes.editar']),
    ('assistencia_clientes', 'update', array['clientes.editar']),
    ('assistencia_clientes', 'delete', array['clientes.excluir']),
    ('assistencia_agendamentos', 'insert', array['agenda.editar', 'ordens.excluir']),
    ('assistencia_agendamentos', 'update', array['agenda.editar', 'ordens.excluir']),
    ('assistencia_agendamentos', 'delete', array['agenda.excluir']),
    ('assistencia_ordens', 'insert', array['ordens.editar', 'ordens.status']),
    ('assistencia_ordens', 'update', array['ordens.editar', 'ordens.status']),
    ('assistencia_ordens', 'delete', array['ordens.excluir']),
    ('assistencia_vendas', 'insert', array['vendas.registrar', 'vendas.cancelar']),
    ('assistencia_vendas', 'update', array['vendas.registrar', 'vendas.cancelar']),
    ('assistencia_vendas', 'delete', array['vendas.cancelar']),
    ('assistencia_fornecedores', 'insert', array['fornecedores.editar', 'produtos.arquivo']),
    ('assistencia_fornecedores', 'update', array['fornecedores.editar', 'produtos.arquivo']),
    ('assistencia_produtos', 'insert', array['produtos.cadastrar', 'produtos.editar', 'produtos.estoque', 'produtos.arquivo', 'produtos.excluir', 'vendas.registrar', 'vendas.cancelar']),
    ('assistencia_produtos', 'update', array['produtos.editar', 'produtos.estoque', 'produtos.excluir', 'vendas.registrar', 'vendas.cancelar']),
    ('assistencia_produtos', 'delete', array['produtos.excluir'])
  ) as t(tabela, acao, permissoes) loop
    v_nome := 'nivel: ' || r.acao;
    v_regra := format('(select public.assistencia_pode(variadic %L::text[]))', r.permissoes);
    execute format('drop policy if exists %I on public.%I', v_nome, r.tabela);
    execute format('create policy %I on public.%I as restrictive for %s to authenticated %s', v_nome, r.tabela, r.acao,
      case r.acao when 'insert' then format('with check (%s)', v_regra)
                  when 'update' then format('using (%s) with check (%1$s)', v_regra)
                  else format('using (%s)', v_regra) end);
  end loop;
end $$;

-- Tipos e fornecedores: excluir deixa de ser só do administrador
drop policy if exists "tipos: admin exclui" on public.assistencia_tipos;
drop policy if exists "tipos: excluir" on public.assistencia_tipos;
create policy "tipos: excluir" on public.assistencia_tipos for delete to authenticated
  using (owner_id = (select public.assistencia_dono()) and (select public.assistencia_pode('tipos.excluir')));
drop policy if exists "fornecedores: admin exclui" on public.assistencia_fornecedores;
drop policy if exists "fornecedores: excluir" on public.assistencia_fornecedores;
create policy "fornecedores: excluir" on public.assistencia_fornecedores for delete to authenticated
  using (owner_id = (select public.assistencia_dono()) and (select public.assistencia_pode('fornecedores.excluir')));

-- Cancelar venda e excluir produto são alterações na linha: conferidas aqui
create or replace function public.assistencia_confere_nivel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() null = SQL Editor ou script do banco
  if auth.uid() is null then
    return new;
  end if;
  if tg_table_name = 'assistencia_vendas' then
    if new.status = 'cancelada' and old.status is distinct from new.status and not public.assistencia_pode('vendas.cancelar') then
      raise exception 'Seu nível de acesso não permite cancelar vendas.';
    end if;
  elsif new.excluido and not old.excluido and not public.assistencia_pode('produtos.excluir') then
    raise exception 'Seu nível de acesso não permite excluir produtos.';
  end if;
  return new;
end $$;
revoke all on function public.assistencia_confere_nivel() from public, anon, authenticated;
drop trigger if exists assistencia_confere_nivel on public.assistencia_vendas;
create trigger assistencia_confere_nivel before update on public.assistencia_vendas
  for each row execute function public.assistencia_confere_nivel();
drop trigger if exists assistencia_confere_nivel on public.assistencia_produtos;
create trigger assistencia_confere_nivel before update on public.assistencia_produtos
  for each row execute function public.assistencia_confere_nivel();

-- a API do Supabase passa a enxergar as mudanças na hora
notify pgrst, 'reload schema';

-- Conferência: usuários e o nível de cada um
select e.nome as empresa, u.email, case when u.admin then 'Administrador' else coalesce(n.nome, 'Usuário') end as nivel
from public.assistencia_usuarios u
join public.assistencia_cad_empresas e on e.id = u.owner_id
left join public.assistencia_niveis n on n.owner_id = u.owner_id and n.id = u.nivel order by 1, 2;
