-- =====================================================================================
-- Assistência ML — registro de ações: quem fez o quê, quando e em qual empresa.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261230_niveis_de_acesso.sql. Pode rodar mais de uma vez. Não altera nenhum cadastro.
--
--  * assistencia_registro: uma linha por ação. Só o administrador da empresa vê, e ninguém altera nem
--    apaga pelo app.
--  * Incluir, alterar e excluir são registrados aqui no banco (gatilho em cada tabela), seja qual for a
--    versão do app. Na alteração ficam os valores antes e depois; na exclusão, os dados que havia.
--  * Entrar, sair, exportar e gerar documento não mexem em tabela: o app avisa por
--    assistencia_registrar_acao.
--  * Fotos, logos e fundos aparecem só como "(imagem)". Senhas nunca passam por aqui.
-- =====================================================================================

create table if not exists public.assistencia_registro (
  id bigint generated always as identity primary key,
  owner_id uuid not null,
  em timestamptz not null default now(),
  user_id uuid,
  usuario text not null default '',
  acao text not null,
  tabela text not null default '',
  registro_id text not null default '',
  descricao text not null default '',
  alteracoes jsonb
);
comment on table public.assistencia_registro is 'Registro de ações por empresa. Só recebe linhas dos gatilhos e de assistencia_registrar_acao';
comment on column public.assistencia_registro.usuario is 'nome e e-mail de quem fez, como eram na hora (Sistema = feito direto no banco)';
comment on column public.assistencia_registro.alteracoes is '{"campo": [antes, depois]}. null na inclusão';
create index if not exists assistencia_registro_empresa_idx on public.assistencia_registro (owner_id, id desc);

alter table public.assistencia_registro enable row level security;
drop policy if exists "registro: admin ve" on public.assistencia_registro;
create policy "registro: admin ve" on public.assistencia_registro for select to authenticated
  using (owner_id = (select public.assistencia_dono()) and (select public.assistencia_eh_admin()));
revoke all on public.assistencia_registro from anon, authenticated;
grant select on public.assistencia_registro to authenticated;

-- Nome e e-mail de quem está logado
create or replace function public.assistencia_quem(p_empresa uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then 'Sistema' else coalesce(
    (select case when trim(u.nome) <> '' then trim(u.nome) || ' (' || u.email || ')' else u.email end
     from assistencia_usuarios u where u.user_id = auth.uid() order by (u.owner_id = p_empresa) desc limit 1),
    nullif(public.assistencia_email(), ''), auth.uid()::text) end
$$;

-- Valor como vai para o registro: sem imagens e sem textos enormes
create or replace function public.assistencia_valor_do_registro(p_campo text, p_valor jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case
    when p_valor is null or p_valor = 'null'::jsonb then null
    when p_campo in ('foto', 'logo', 'fundo') then '"(imagem)"'::jsonb
    when length(p_valor::text) > 2000 then '"(texto longo)"'::jsonb
    else p_valor end
$$;

create or replace function public.assistencia_registra_alteracao()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_tabela text := replace(tg_table_name, 'assistencia_', '');
  v_antes jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}'::jsonb end;
  v_depois jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}'::jsonb end;
  v_linha jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_empresa uuid;
  v_acao text := case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'excluiu' end;
  v_mudou jsonb;
begin
  if tg_op <> 'INSERT' then
    select jsonb_object_agg(c.campo, jsonb_build_array(
             public.assistencia_valor_do_registro(c.campo, v_antes -> c.campo),
             public.assistencia_valor_do_registro(c.campo, v_depois -> c.campo)))
    into v_mudou
    from jsonb_object_keys(v_antes) as c(campo)
    where c.campo <> all (array['id', 'owner_id', 'user_id', 'criado_em', 'criado_por', 'excluido_em', 'acessos_excluidos'])
      and nullif(v_antes -> c.campo, 'null'::jsonb) is distinct from nullif(v_depois -> c.campo, 'null'::jsonb);
    -- o app regrava a linha inteira: sem nenhuma mudança, não há o que registrar
    if tg_op = 'UPDATE' and v_mudou is null then
      return null;
    end if;
  end if;

  -- o que para a pessoa é cancelar ou excluir, no banco é uma alteração
  if tg_op = 'UPDATE' then
    if v_tabela = 'vendas' and v_depois ->> 'status' = 'cancelada' and v_antes ->> 'status' is distinct from 'cancelada' then
      v_acao := 'cancelou';
    elsif (v_tabela = 'produtos' and v_depois ->> 'excluido' = 'true' and v_antes ->> 'excluido' is distinct from 'true')
       or (v_tabela = 'cad_empresas' and v_depois ->> 'excluida_em' is not null and v_antes ->> 'excluida_em' is null) then
      v_acao := 'excluiu';
    end if;
  end if;

  if v_tabela = 'cad_empresas' then
    -- criar e excluir empresa aparecem na empresa em que o administrador geral estava
    v_empresa := (v_linha ->> 'id')::uuid;
    if v_acao in ('criou', 'excluiu') then
      v_empresa := coalesce(public.assistencia_dono(), v_empresa);
    end if;
  else
    v_empresa := (v_linha ->> 'owner_id')::uuid;
  end if;

  insert into assistencia_registro (owner_id, user_id, usuario, acao, tabela, registro_id, descricao, alteracoes)
  values (v_empresa, auth.uid(), public.assistencia_quem(v_empresa), v_acao, v_tabela, coalesce(v_linha ->> 'id', ''),
    left(coalesce(case v_tabela
      when 'vendas' then '#' || (v_linha ->> 'numero')
      when 'ordens' then trim(concat_ws(' ', '#' || (v_linha ->> 'numero'), v_linha ->> 'marca', v_linha ->> 'modelo'))
      when 'agendamentos' then v_linha ->> 'titulo'
      when 'usuarios' then coalesce(nullif(trim(v_linha ->> 'nome'), ''), v_linha ->> 'email')
      else v_linha ->> 'nome' end, ''), 300),
    v_mudou);
  return null;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['clientes', 'ordens', 'agendamentos', 'produtos', 'vendas', 'etiquetas', 'loja', 'tipos',
                           'fornecedores', 'impostos', 'niveis', 'usuarios', 'cad_empresas'] loop
    execute format('drop trigger if exists assistencia_registro on public.%I', 'assistencia_' || t);
    execute format('create trigger assistencia_registro after insert or update or delete on public.%I
                    for each row execute function public.assistencia_registra_alteracao()', 'assistencia_' || t);
  end loop;
end $$;

-- Ações que não mexem em tabela, avisadas pelo app
create or replace function public.assistencia_registrar_acao(p_acao text, p_descricao text default '')
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_empresa uuid := public.assistencia_dono();
begin
  if auth.uid() is null or v_empresa is null then
    return;
  end if;
  if p_acao is null or p_acao <> all (array['entrou', 'abriu', 'saiu', 'exportou', 'gerou', 'trocou_senha', 'nova_senha']) then
    raise exception 'Ação desconhecida.';
  end if;
  insert into assistencia_registro (owner_id, user_id, usuario, acao, descricao)
  values (v_empresa, auth.uid(), public.assistencia_quem(v_empresa), p_acao, left(coalesce(p_descricao, ''), 300));
end $$;

revoke all on function public.assistencia_quem(uuid), public.assistencia_valor_do_registro(text, jsonb),
  public.assistencia_registra_alteracao() from public, anon, authenticated;
revoke all on function public.assistencia_registrar_acao(text, text) from public, anon;
grant execute on function public.assistencia_registrar_acao(text, text) to authenticated;

-- a API do Supabase passa a enxergar as mudanças na hora
notify pgrst, 'reload schema';

-- Conferência: devem aparecer 13 tabelas
select tgrelid::regclass as tabela_com_registro from pg_trigger where tgname = 'assistencia_registro' order by 1;
