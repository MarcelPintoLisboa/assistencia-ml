-- =====================================================================================
-- Assistência ML — trava por empresa: cada empresa só vê e altera o que foi cadastrado nela.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261230_niveis_de_acesso.sql. Pode rodar mais de uma vez. Não altera nenhum cadastro.
--
--  * As regras de clientes, ordens, agendamentos, produtos, vendas, etiquetas e loja foram criadas
--    direto no Supabase, antes dos scripts deste projeto. Aqui a separação deixa de depender delas.
--  * A regra "trava por empresa" é restritiva: soma-se às outras e vale sempre, mesmo que exista (ou
--    seja criada depois) uma regra mais aberta na mesma tabela.
--  * assistencia_usuarios e assistencia_niveis ficam de fora: o administrador cuida das pessoas de
--    todas as empresas dele, e as duas já têm regra própria por empresa.
-- =====================================================================================

do $$
declare
  t text;
  v_tabela regclass;
  v_regra constant text := 'owner_id = (select public.assistencia_dono())';
begin
  foreach t in array array['clientes', 'ordens', 'agendamentos', 'produtos', 'vendas', 'etiquetas', 'loja',
                           'tipos', 'fornecedores', 'impostos'] loop
    v_tabela := format('public.assistencia_%s', t)::regclass;

    -- Sem proteção ligada, ou sem nenhuma regra que libere o acesso: cria a regra básica, para a
    -- empresa continuar usando os próprios dados depois da trava.
    if not (select relrowsecurity from pg_class where oid = v_tabela)
       or not exists (select 1 from pg_policy where polrelid = v_tabela and polpermissive) then
      execute format('drop policy if exists %I on %s', t || ': empresa aberta', v_tabela);
      execute format('create policy %I on %s for all to authenticated using (%s) with check (%3$s)',
                     t || ': empresa aberta', v_tabela, v_regra);
    end if;

    execute format('alter table %s enable row level security', v_tabela);
    execute format('drop policy if exists %I on %s', t || ': trava por empresa', v_tabela);
    execute format('create policy %I on %s as restrictive for all to authenticated using (%s) with check (%3$s)',
                   t || ': trava por empresa', v_tabela, v_regra);
    execute format('revoke all on %s from anon', v_tabela);
  end loop;
end $$;

-- a API do Supabase passa a enxergar as mudanças na hora
notify pgrst, 'reload schema';

-- Conferência: as dez tabelas devem aparecer com protegida = true e trava = true
select c.relname as tabela, c.relrowsecurity as protegida,
       exists (select 1 from pg_policy p where p.polrelid = c.oid and not p.polpermissive
               and p.polname like '%: trava por empresa') as trava
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname = any (array['assistencia_clientes', 'assistencia_ordens', 'assistencia_agendamentos', 'assistencia_produtos',
    'assistencia_vendas', 'assistencia_etiquetas', 'assistencia_loja', 'assistencia_tipos', 'assistencia_fornecedores', 'assistencia_impostos'])
order by 1;
