-- =====================================================================================
-- Assistência ML — todos os administradores podem criar empresas ("Empresas e acessos").
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer o script 20261124_equipe_e_permissoes.sql. Pode rodar mais de uma vez sem problema.
-- Se um dia rodar de novo o 20261124, rode este depois (ele recria as duas funções abaixo).
--
--  * Administrador de empresa: cria empresas novas e vê, na lista, a própria e as que criou.
--    Continua sem acesso aos dados e aos usuários das outras empresas.
--  * Administrador geral: continua vendo todas e liberando acesso em qualquer uma.
--  * assistencia_usuarios.criado_por: quem cadastrou o acesso.
-- =====================================================================================

alter table public.assistencia_usuarios
  add column if not exists criado_por uuid references auth.users (id) on delete set null;
comment on column public.assistencia_usuarios.criado_por is 'login de quem cadastrou este acesso (null = anterior a este script)';

-- Empresas: todas para o administrador geral; a própria e as que criou para os demais administradores
create or replace function public.assistencia_empresas()
returns table (owner_id uuid, nome text, dono_email text, usuarios bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.assistencia_eh_admin() then
    raise exception 'Somente administradores podem ver as empresas.';
  end if;
  return query
    select u.owner_id,
           coalesce(nullif(l.nome, ''), max(case when u.user_id = u.owner_id then u.nome end), '')::text,
           coalesce(max(case when u.user_id = u.owner_id then u.email end), '')::text,
           count(*)
    from assistencia_usuarios u
    left join assistencia_loja l on l.owner_id = u.owner_id
    where public.assistencia_eh_admin_geral()
       or u.owner_id = public.assistencia_dono()
       or exists (select 1 from assistencia_usuarios d
                  where d.owner_id = u.owner_id and d.user_id = d.owner_id and d.criado_por = auth.uid())
    group by u.owner_id, l.nome
    order by 2;
end $$;

-- Cadastra um acesso com senha provisória.
--  p_empresa: empresa (owner_id) onde a pessoa entra. null = nova empresa (qualquer
--             administrador), e a pessoa vira dona e administradora dela.
--  Se o e-mail já tiver login (ex.: outro app da ML Softwares), só libera o acesso; a senha
--  dele não muda.
create or replace function public.assistencia_criar_usuario(
  p_email text, p_senha text, p_nome text, p_admin boolean,
  p_empresa uuid default null, p_nova_empresa text default null
)
returns json language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_nome text := trim(coalesce(p_nome, ''));
  v_geral boolean := public.assistencia_eh_admin_geral();
  v_uid uuid;
  v_novo boolean := false;
  v_dono uuid;
begin
  if not public.assistencia_eh_admin() then
    raise exception 'Somente administradores podem cadastrar usuários.';
  end if;
  if v_email !~ '^\S+@\S+\.\S+$' then
    raise exception 'Informe um e-mail válido.';
  end if;
  if p_empresa is null then
    if trim(coalesce(p_nova_empresa, '')) = '' then
      raise exception 'Informe o nome da nova empresa.';
    end if;
  elsif not v_geral and p_empresa is distinct from public.assistencia_dono() then
    raise exception 'Você só pode cadastrar usuários da sua empresa.';
  elsif not exists (select 1 from assistencia_usuarios where owner_id = p_empresa) then
    raise exception 'Empresa não encontrada.';
  end if;
  if exists (select 1 from assistencia_usuarios where email = v_email) then
    raise exception 'Este e-mail já tem acesso a uma empresa.';
  end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;
  if v_uid is not null and exists (select 1 from assistencia_usuarios where user_id = v_uid) then
    raise exception 'Este e-mail já tem acesso a uma empresa.';
  end if;

  if v_uid is null then
    if length(coalesce(p_senha, '')) < 6 then
      raise exception 'A senha provisória precisa ter pelo menos 6 caracteres.';
    end if;
    v_uid := gen_random_uuid();
    v_novo := true;
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
      crypt(p_senha, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('app', 'Assistência ML', 'nome', v_nome),
      now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid::text, v_uid,
            jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  end if;

  v_dono := coalesce(p_empresa, v_uid);
  insert into assistencia_usuarios (owner_id, user_id, email, nome, admin, trocar_senha, criado_por)
  values (v_dono, v_uid, v_email, v_nome, p_empresa is null or coalesce(p_admin, false), v_novo, auth.uid());

  if p_empresa is null then
    begin
      insert into assistencia_loja (owner_id, nome) values (v_uid, trim(p_nova_empresa))
      on conflict (owner_id) do update set nome = excluded.nome;
    exception when others then
      raise notice 'Nome da empresa não gravado em assistencia_loja: %', sqlerrm;
    end;
  end if;

  return json_build_object('ja_tinha_conta', not v_novo, 'empresa', v_dono);
end $$;

revoke all on function public.assistencia_empresas(),
  public.assistencia_criar_usuario(text, text, text, boolean, uuid, text) from public, anon;
grant execute on function public.assistencia_empresas(),
  public.assistencia_criar_usuario(text, text, text, boolean, uuid, text) to authenticated;

notify pgrst, 'reload schema';
