-- =====================================================================================
-- Assistência ML — cadastro de empresas, usuários com acesso a uma ou mais empresas e
-- troca de empresa dentro do app.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261124_equipe_e_permissoes.sql e 20261223_tipos_de_produto.sql; já inclui o 20261224.
-- Pode rodar mais de uma vez. Depois dele, NÃO rode de novo o 20261124 nem o 20261224
-- (eles trazem as regras antigas; se rodar o 20261224, rode este em seguida).
--
--  * Empresa: registro próprio em assistencia_cad_empresas (antes era a conta do dono). As
--    empresas atuais mantêm o mesmo id e os dados.
--  * assistencia_usuarios: um registro por pessoa E empresa. A mesma pessoa pode ter acesso a
--    várias empresas, com permissão diferente em cada uma.
--  * O app informa a empresa aberta no cabeçalho x-empresa; assistencia_dono() confere se a
--    pessoa tem acesso a ela. Clientes, ordens, agenda, tipos, produtos, vendas, etiquetas e
--    dados da loja são sempre só da empresa aberta (RLS).
--  * Administrador geral (mapl11@hotmail.com): entra em todas as empresas; só ele cria e exclui.
--  * Administrador de empresa: faz tudo, mas só nas empresas em que é administrador.
--  * Excluir empresa é exclusão lógica: os acessos são removidos e os dados continuam no banco.
--  * Só na primeira vez: todos os produtos já cadastrados vão para a empresa FLYGAMES.
-- =====================================================================================

alter table public.assistencia_usuarios
  add column if not exists criado_por uuid references auth.users (id) on delete set null;
comment on column public.assistencia_usuarios.criado_por is 'login de quem cadastrou este acesso (null = anterior a este script)';

-- 1) Cadastro de empresas ----------------------------------------------------------------
create table if not exists public.assistencia_cad_empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '',
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  excluida_em timestamptz,
  acessos_excluidos jsonb
);
comment on table public.assistencia_cad_empresas is 'Empresas do app. id = owner_id das tabelas assistencia_*';
comment on column public.assistencia_cad_empresas.excluida_em is 'exclusão lógica: preenchido = empresa excluída (os dados continuam no banco)';
comment on column public.assistencia_cad_empresas.acessos_excluidos is 'quem tinha acesso quando a empresa foi excluída';
-- o app só usa esta tabela pelas funções abaixo
alter table public.assistencia_cad_empresas enable row level security;
revoke all on public.assistencia_cad_empresas from anon, authenticated;

-- Empresas que já existem: mesmo id, para os dados continuarem ligados a elas
insert into public.assistencia_cad_empresas (id, nome)
select u.owner_id, coalesce(max(nullif(l.nome, '')), max(case when u.user_id = u.owner_id then u.nome end), '')
from public.assistencia_usuarios u
left join public.assistencia_loja l on l.owner_id = u.owner_id
group by u.owner_id
on conflict (id) do nothing;

-- 2) Produtos já cadastrados: todos para a FLYGAMES (somente na primeira execução) ---------
create table if not exists public.assistencia_produtos_movidos (
  produto_id text primary key, de_empresa uuid not null, para_empresa uuid not null, em timestamptz not null default now()
);
comment on table public.assistencia_produtos_movidos is 'De qual empresa veio cada produto levado para a FLYGAMES pelo script 20261225';
alter table public.assistencia_produtos_movidos enable row level security;
revoke all on public.assistencia_produtos_movidos from anon, authenticated;

do $$
declare
  v_fly uuid;
begin
  -- esta ligação é criada no passo 3: se já existe, o script já rodou
  if exists (select 1 from pg_constraint where conname = 'assistencia_produtos_empresa_fk') then
    return;
  end if;
  select e.id into v_fly
  from public.assistencia_cad_empresas e
  left join public.assistencia_usuarios u on u.owner_id = e.id and u.email = 'mapl11@hotmail.com'
  where u.id is not null or e.nome ~* 'fly\s*games'
  order by (e.nome ~* 'fly\s*games') desc, (u.id is not null) desc limit 1;
  if v_fly is null then
    raise exception 'Empresa FLYGAMES não encontrada: nada foi alterado.';
  end if;

  insert into public.assistencia_produtos_movidos (produto_id, de_empresa, para_empresa)
  select p.id::text, p.owner_id, v_fly from public.assistencia_produtos p where p.owner_id <> v_fly
  on conflict do nothing;

  -- tipos usados por esses produtos que a FLYGAMES ainda não tem; se só o nome coincidir, usa o tipo dela
  update public.assistencia_produtos p set categoria = f.id
  from public.assistencia_tipos t, public.assistencia_tipos f
  where p.owner_id <> v_fly and t.owner_id = p.owner_id and t.id = p.categoria
    and f.owner_id = v_fly and lower(f.nome) = lower(t.nome) and f.id <> t.id
    and not exists (select 1 from public.assistencia_tipos x where x.owner_id = v_fly and x.id = p.categoria);
  insert into public.assistencia_tipos (owner_id, id, nome, icone)
  select distinct on (lower(t.nome)) v_fly, t.id, t.nome, t.icone
  from public.assistencia_tipos t
  join public.assistencia_produtos p on p.owner_id = t.owner_id and p.categoria = t.id
  where t.owner_id <> v_fly
    and not exists (select 1 from public.assistencia_tipos x where x.owner_id = v_fly and x.id = t.id)
  order by lower(t.nome), t.criado_em
  on conflict do nothing;
  -- duas empresas com um tipo de mesmo nome e ids diferentes: fica o que acabou de ser copiado
  update public.assistencia_produtos p set categoria = f.id
  from public.assistencia_tipos t, public.assistencia_tipos f
  where p.owner_id <> v_fly and t.owner_id = p.owner_id and t.id = p.categoria
    and f.owner_id = v_fly and lower(f.nome) = lower(t.nome) and f.id <> t.id
    and not exists (select 1 from public.assistencia_tipos x where x.owner_id = v_fly and x.id = p.categoria);

  update public.assistencia_produtos set owner_id = v_fly where owner_id <> v_fly;
end $$;

-- 3) owner_id passa a apontar para o cadastro de empresas em vez da conta de login ---------
do $$
declare
  t record;
  c record;
begin
  for t in
    select k.oid, k.relname, a.attnum from pg_class k
    join pg_attribute a on a.attrelid = k.oid and a.attname = 'owner_id' and not a.attisdropped
    where k.relnamespace = 'public'::regnamespace and k.relkind = 'r' and k.relname like 'assistencia\_%'
  loop
    -- dados de contas sem nenhum acesso liberado: ficam guardados, fora das listas
    execute format('insert into public.assistencia_cad_empresas (id, excluida_em)
                    select distinct owner_id, now() from public.%I where owner_id is not null
                    on conflict (id) do nothing', t.relname);
    for c in
      select conname from pg_constraint
      where conrelid = t.oid and contype = 'f' and conkey = array[t.attnum]
    loop
      execute format('alter table public.%I drop constraint %I', t.relname, c.conname);
    end loop;
    execute format('alter table public.%I add constraint %I foreign key (owner_id) references public.assistencia_cad_empresas (id)',
                   t.relname, t.relname || '_empresa_fk');
  end loop;

  -- 4) A mesma pessoa em mais de uma empresa: e-mail e login deixam de ser únicos sozinhos
  for c in
    select k.conname from pg_constraint k
    join pg_attribute a on a.attrelid = k.conrelid and a.attname in ('email', 'user_id')
    where k.conrelid = 'public.assistencia_usuarios'::regclass and k.contype = 'u' and k.conkey = array[a.attnum]
  loop
    execute format('alter table public.assistencia_usuarios drop constraint %I', c.conname);
  end loop;
end $$;
create unique index if not exists assistencia_usuarios_empresa_email_idx on public.assistencia_usuarios (owner_id, email);
create unique index if not exists assistencia_usuarios_empresa_login_idx on public.assistencia_usuarios (owner_id, user_id);
create index if not exists assistencia_usuarios_login_idx on public.assistencia_usuarios (user_id);
create index if not exists assistencia_usuarios_email_idx on public.assistencia_usuarios (email);

-- 5) Funções ---------------------------------------------------------------------------
-- Empresa aberta no app (cabeçalho x-empresa). null = versão antiga do app ou primeira carga.
create or replace function public.assistencia_empresa_pedida()
returns uuid language plpgsql stable set search_path = public as $$
declare
  v text := nullif(current_setting('request.headers', true), '')::json ->> 'x-empresa';
begin
  return case when v ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then v::uuid end;
end $$;

-- Empresa dos dados desta consulta: a pedida, se a pessoa tiver acesso (senão null = nada);
-- sem pedido, a primeira empresa da pessoa.
create or replace function public.assistencia_dono()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  v_pedida uuid := public.assistencia_empresa_pedida();
begin
  if v_pedida is not null then
    return (select e.id from assistencia_cad_empresas e
            where e.id = v_pedida and e.excluida_em is null
              and (exists (select 1 from assistencia_usuarios u where u.owner_id = e.id and u.user_id = auth.uid() and u.ativo)
                   or public.assistencia_eh_admin_geral()));
  end if;
  return (select u.owner_id from assistencia_usuarios u
          join assistencia_cad_empresas e on e.id = u.owner_id and e.excluida_em is null
          where u.user_id = auth.uid() and u.ativo
          order by (u.owner_id = u.user_id) desc, u.criado_em, u.owner_id limit 1);
end $$;

-- Administrador da empresa aberta?
create or replace function public.assistencia_eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.assistencia_eh_admin_geral()
    or exists (select 1 from assistencia_usuarios u
               where u.user_id = auth.uid() and u.admin and u.ativo and u.owner_id = public.assistencia_dono())
$$;

-- Administrador desta empresa (aberta ou não)?
create or replace function public.assistencia_administra(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from assistencia_cad_empresas e where e.id = p_empresa and e.excluida_em is null)
    and (public.assistencia_eh_admin_geral()
         or exists (select 1 from assistencia_usuarios u
                    where u.owner_id = p_empresa and u.user_id = auth.uid() and u.admin and u.ativo))
$$;

-- Chamado pelo app ao entrar e ao trocar de empresa: situação da conta e empresas que a pessoa abre
create or replace function public.assistencia_minha_conta()
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  v_dono uuid;
  v_geral boolean := public.assistencia_eh_admin_geral();
begin
  if auth.uid() is null then
    return null;
  end if;
  -- cadastro feito pelo e-mail antes de a conta existir: liga ao login agora
  update assistencia_usuarios c set user_id = auth.uid()
  where c.email = public.assistencia_email() and c.user_id is null
    and not exists (select 1 from assistencia_usuarios x where x.user_id = auth.uid() and x.owner_id = c.owner_id);

  v_dono := public.assistencia_dono();
  return json_build_object(
    'situacao', case
      when v_geral or exists (select 1 from assistencia_usuarios where user_id = auth.uid() and ativo) then 'ok'
      when exists (select 1 from assistencia_usuarios where user_id = auth.uid()) then 'desativado'
      else 'sem_acesso' end,
    'dono', v_dono,
    'admin', public.assistencia_eh_admin(),
    'admin_geral', v_geral,
    'trocar_senha', exists (select 1 from assistencia_usuarios where user_id = auth.uid() and trocar_senha),
    'empresa', (select coalesce(nullif(l.nome, ''), e.nome) from assistencia_cad_empresas e
                left join assistencia_loja l on l.owner_id = e.id where e.id = v_dono),
    'empresas', (select coalesce(json_agg(json_build_object('id', x.id, 'nome', x.nome, 'admin', x.admin) order by lower(x.nome), x.id), '[]'::json)
                 from (select e.id, coalesce(nullif(l.nome, ''), e.nome) as nome, v_geral or coalesce(u.admin, false) as admin
                       from assistencia_cad_empresas e
                       left join assistencia_loja l on l.owner_id = e.id
                       left join assistencia_usuarios u on u.owner_id = e.id and u.user_id = auth.uid() and u.ativo
                       where e.excluida_em is null and (v_geral or u.id is not null)) x)
  );
end $$;

-- Empresas que o usuário logado administra
create or replace function public.assistencia_empresas()
returns table (owner_id uuid, nome text, dono_email text, usuarios bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
    select e.id,
           coalesce(nullif(l.nome, ''), e.nome)::text,
           -- dono (empresas antigas) ou o primeiro administrador
           coalesce((select u.email from assistencia_usuarios u where u.owner_id = e.id and u.admin
                     order by (u.user_id is not distinct from u.owner_id) desc, u.criado_em limit 1), '')::text,
           (select count(*) from assistencia_usuarios u where u.owner_id = e.id)
    from assistencia_cad_empresas e
    left join assistencia_loja l on l.owner_id = e.id
    where public.assistencia_administra(e.id)
    order by 2;
end $$;

-- Cria (p_id null; só o administrador geral) ou renomeia uma empresa. Devolve o id.
create or replace function public.assistencia_salvar_empresa(p_id uuid, p_nome text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid := p_id;
  v_nome text := trim(coalesce(p_nome, ''));
begin
  if v_id is null and not public.assistencia_eh_admin_geral() then
    raise exception 'Somente o administrador geral pode criar empresas.';
  end if;
  if v_id is not null and not public.assistencia_administra(v_id) then
    raise exception 'Você não é administrador desta empresa.';
  end if;
  if v_nome = '' then
    raise exception 'Informe o nome da empresa.';
  end if;
  if v_id is null then
    insert into assistencia_cad_empresas (nome, criado_por) values (v_nome, auth.uid()) returning id into v_id;
  else
    update assistencia_cad_empresas set nome = v_nome where id = v_id;
  end if;
  -- nome que sai nos documentos da empresa
  insert into assistencia_loja (owner_id, nome) values (v_id, v_nome)
  on conflict (owner_id) do update set nome = excluded.nome;
  return v_id;
end $$;

-- Exclusão lógica: remove os acessos e tira a empresa das listas; os dados continuam no banco
create or replace function public.assistencia_excluir_empresa(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.assistencia_eh_admin_geral() then
    raise exception 'Somente o administrador geral pode excluir empresas.';
  end if;
  if not public.assistencia_administra(p_id) then
    raise exception 'Empresa não encontrada.';
  end if;
  if p_id is not distinct from public.assistencia_dono()
     or exists (select 1 from assistencia_usuarios where owner_id = p_id and email = 'mapl11@hotmail.com') then
    raise exception 'Não é possível excluir a empresa que está aberta nem a do administrador geral.';
  end if;
  update assistencia_cad_empresas
  set excluida_em = now(),
      acessos_excluidos = (select jsonb_agg(jsonb_build_object('email', u.email, 'nome', u.nome, 'admin', u.admin, 'ativo', u.ativo))
                           from assistencia_usuarios u where u.owner_id = p_id)
  where id = p_id;
  delete from assistencia_usuarios where owner_id = p_id;
end $$;

-- Define em quais empresas uma pessoa entra, e com qual permissão.
--  p_acessos: [{"empresa": "<id>", "papel": "admin" | "usuario" | "nenhum"}]. Empresas fora da lista não mudam.
--  p_senha preenchida: pessoa nova na(s) empresa(s), cria o login se o e-mail ainda não tiver.
--  p_senha null: altera os acessos de quem já está cadastrado.
create or replace function public.assistencia_definir_acessos(p_email text, p_senha text, p_nome text, p_acessos jsonb)
returns json language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_nome text := trim(coalesce(p_nome, ''));
  v_uid uuid;
  v_novo boolean := false;
  v_provisoria boolean;
  a record;
  r assistencia_usuarios;
begin
  if v_email !~ '^\S+@\S+\.\S+$' then
    raise exception 'Informe um e-mail válido.';
  end if;
  if jsonb_typeof(p_acessos) is distinct from 'array' or jsonb_array_length(p_acessos) = 0 then
    raise exception 'Escolha pelo menos uma empresa.';
  end if;
  for a in select x.empresa, x.papel from jsonb_to_recordset(p_acessos) as x(empresa uuid, papel text) loop
    if a.papel is null or a.papel not in ('admin', 'usuario', 'nenhum') then
      raise exception 'Permissão inválida.';
    end if;
    if a.empresa is null or not public.assistencia_administra(a.empresa) then
      raise exception 'Você só pode liberar acesso nas empresas em que é administrador.';
    end if;
  end loop;
  if v_email = 'mapl11@hotmail.com' then
    raise exception 'O administrador geral já tem acesso a todas as empresas.';
  end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;
  if v_uid = auth.uid() then
    raise exception 'Você não pode alterar o próprio acesso.';
  end if;

  if v_uid is null then
    if p_senha is null then
      raise exception 'Usuário não encontrado.';
    end if;
    if length(p_senha) < 6 then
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
  v_provisoria := v_novo or exists (select 1 from assistencia_usuarios where user_id = v_uid and trocar_senha);

  for a in select x.empresa, x.papel from jsonb_to_recordset(p_acessos) as x(empresa uuid, papel text) loop
    select * into r from assistencia_usuarios where owner_id = a.empresa and (user_id = v_uid or email = v_email);
    if r.id is null then
      if a.papel <> 'nenhum' then
        insert into assistencia_usuarios (owner_id, user_id, email, nome, admin, trocar_senha, criado_por)
        values (a.empresa, v_uid, v_email, v_nome, a.papel = 'admin', v_provisoria, auth.uid());
      end if;
    elsif p_senha is not null then
      raise exception 'Este e-mail já tem acesso a uma das empresas escolhidas. Altere em Usuários.';
    elsif r.user_id = r.owner_id then
      if a.papel <> 'admin' then
        raise exception 'O dono da empresa não pode ser alterado nem removido.';
      end if;
    elsif a.papel = 'nenhum' then
      delete from assistencia_usuarios where id = r.id;
    else
      update assistencia_usuarios set admin = (a.papel = 'admin') where id = r.id;
    end if;
  end loop;
  return json_build_object('ja_tinha_conta', not v_novo);
end $$;

-- Usada pelas versões 1.10 e anteriores do app: um acesso em uma empresa (ou empresa nova, só o geral)
create or replace function public.assistencia_criar_usuario(
  p_email text, p_senha text, p_nome text, p_admin boolean,
  p_empresa uuid default null, p_nova_empresa text default null
)
returns json language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_empresa uuid := coalesce(p_empresa, public.assistencia_salvar_empresa(null, p_nova_empresa));
  v_r json;
begin
  v_r := public.assistencia_definir_acessos(p_email, coalesce(p_senha, ''), p_nome, jsonb_build_array(jsonb_build_object(
    'empresa', v_empresa, 'papel', case when p_empresa is null or p_admin then 'admin' else 'usuario' end)));
  return json_build_object('ja_tinha_conta', v_r -> 'ja_tinha_conta', 'empresa', v_empresa);
end $$;

-- Gera uma nova senha provisória. O administrador de empresa só para quem entra apenas em empresas
-- dele e foi cadastrado por este app: a senha vale também para as outras empresas e apps da pessoa.
create or replace function public.assistencia_redefinir_senha(p_id uuid, p_senha text)
returns void language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  r assistencia_usuarios;
begin
  select * into r from assistencia_usuarios where id = p_id;
  if r.user_id is null or not public.assistencia_administra(r.owner_id) then
    raise exception 'Usuário não encontrado.';
  end if;
  if length(coalesce(p_senha, '')) < 6 then
    raise exception 'A senha provisória precisa ter pelo menos 6 caracteres.';
  end if;
  if not public.assistencia_eh_admin_geral() and (
    r.email = 'mapl11@hotmail.com'
    or exists (select 1 from assistencia_usuarios x where x.user_id = r.user_id and not public.assistencia_administra(x.owner_id))
    or not exists (select 1 from auth.users u where u.id = r.user_id and u.raw_user_meta_data ->> 'app' = 'Assistência ML')
  ) then
    raise exception 'Esta pessoa também usa outra empresa ou outro app. Peça a nova senha ao administrador geral.';
  end if;
  update auth.users set encrypted_password = crypt(p_senha, gen_salt('bf')), updated_at = now() where id = r.user_id;
  update assistencia_usuarios set trocar_senha = true where user_id = r.user_id;
end $$;

revoke all on function public.assistencia_empresa_pedida(), public.assistencia_administra(uuid), public.assistencia_empresas(),
  public.assistencia_salvar_empresa(uuid, text), public.assistencia_excluir_empresa(uuid),
  public.assistencia_definir_acessos(text, text, text, jsonb),
  public.assistencia_criar_usuario(text, text, text, boolean, uuid, text) from public, anon;
grant execute on function public.assistencia_empresa_pedida(), public.assistencia_administra(uuid), public.assistencia_empresas(),
  public.assistencia_salvar_empresa(uuid, text), public.assistencia_excluir_empresa(uuid),
  public.assistencia_definir_acessos(text, text, text, jsonb),
  public.assistencia_criar_usuario(text, text, text, boolean, uuid, text) to authenticated;

-- 6) Regras de acesso -------------------------------------------------------------------
drop policy if exists "usuarios: ver" on public.assistencia_usuarios;
create policy "usuarios: ver" on public.assistencia_usuarios for select to authenticated
  using (owner_id = (select public.assistencia_dono()) or user_id = auth.uid() or public.assistencia_administra(owner_id));

drop policy if exists "usuarios: admin altera" on public.assistencia_usuarios;
create policy "usuarios: admin altera" on public.assistencia_usuarios for update to authenticated
  using (public.assistencia_administra(owner_id) and user_id is distinct from owner_id and email <> 'mapl11@hotmail.com')
  with check (public.assistencia_administra(owner_id));

drop policy if exists "usuarios: admin remove" on public.assistencia_usuarios;
create policy "usuarios: admin remove" on public.assistencia_usuarios for delete to authenticated
  using (public.assistencia_administra(owner_id) and user_id is distinct from owner_id and email <> 'mapl11@hotmail.com');

-- Nas demais tabelas a regra continua "owner_id = empresa aberta"; aqui a empresa passa a ser
-- calculada uma vez por consulta, e não por linha.
do $$
declare
  r record;
  re constant text := '(public\.)?assistencia_dono\(\)';
begin
  for r in
    select policyname, tablename, qual, with_check from pg_policies
    where schemaname = 'public' and tablename like 'assistencia\_%' and tablename <> 'assistencia_usuarios'
  loop
    if r.qual ~ re and r.qual !~* ('select\s+' || re) then
      execute format('alter policy %I on public.%I using (%s)', r.policyname, r.tablename,
                     regexp_replace(r.qual, re, '(select public.assistencia_dono())', 'g'));
    end if;
    if r.with_check ~ re and r.with_check !~* ('select\s+' || re) then
      execute format('alter policy %I on public.%I with check (%s)', r.policyname, r.tablename,
                     regexp_replace(r.with_check, re, '(select public.assistencia_dono())', 'g'));
    end if;
  end loop;
end $$;

-- a API do Supabase passa a enxergar as mudanças na hora
notify pgrst, 'reload schema';

-- Conferência: empresas, usuários e produtos
select e.nome, e.excluida_em is not null as excluida,
       (select count(*) from public.assistencia_usuarios u where u.owner_id = e.id) as usuarios,
       (select count(*) from public.assistencia_produtos p where p.owner_id = e.id) as produtos
from public.assistencia_cad_empresas e order by 1;
