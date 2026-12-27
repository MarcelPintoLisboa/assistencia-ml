-- =====================================================================================
-- Assistência ML — desempenho: índices para as consultas que o app faz ao abrir.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261227_fornecedores.sql. Pode rodar mais de uma vez. Não altera nenhum cadastro nem regra de acesso.
--
--  * Cada consulta lê as linhas de uma empresa (owner_id) em uma ordem: o índice traz as duas coisas.
-- =====================================================================================

create index if not exists assistencia_clientes_empresa_idx on public.assistencia_clientes (owner_id, criado_em desc);
create index if not exists assistencia_ordens_empresa_idx on public.assistencia_ordens (owner_id, numero desc);
create index if not exists assistencia_agendamentos_empresa_idx on public.assistencia_agendamentos (owner_id, data);
create index if not exists assistencia_produtos_empresa_idx on public.assistencia_produtos (owner_id, criado_em desc);
create index if not exists assistencia_vendas_empresa_idx on public.assistencia_vendas (owner_id, numero desc);
create index if not exists assistencia_etiquetas_empresa_idx on public.assistencia_etiquetas (owner_id, criado_em);

analyze public.assistencia_clientes, public.assistencia_ordens, public.assistencia_agendamentos, public.assistencia_produtos,
  public.assistencia_vendas, public.assistencia_etiquetas, public.assistencia_fornecedores;

-- Conferência (só leitura): tamanho de cada tabela e o texto das regras de leitura.
-- Uma regra que chama assistencia_dono() ou auth.uid() sem "( SELECT ...)" em volta repete a função em
-- cada linha e deixa a consulta lenta.
select c.relname as tabela, pg_size_pretty(pg_total_relation_size(c.oid)) as tamanho, greatest(c.reltuples, 0)::bigint as linhas,
       p.polname as regra, pg_get_expr(p.polqual, p.polrelid) as condicao
from pg_class c left join pg_policy p on p.polrelid = c.oid and p.polcmd in ('r', '*')
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'assistencia\_%'
order by pg_total_relation_size(c.oid) desc, 1, 4;
