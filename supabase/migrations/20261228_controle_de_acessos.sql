-- =====================================================================================
-- Assistência ML — controle de acessos: o que os usuários comuns de cada empresa podem abrir.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Requer 20261225_empresas_e_acessos.sql. Pode rodar mais de uma vez.
--
--  * assistencia_loja.bloqueios: funcionalidades bloqueadas para quem não é administrador. Começa
--    vazio (tudo liberado, como antes). O administrador muda em Configurações > Controle de acessos.
--  * O app esconde e bloqueia as telas; os dados continuam no banco. Só administrador muda a lista
--    (conferido aqui no banco).
-- =====================================================================================
alter table public.assistencia_loja add column if not exists bloqueios text[] not null default '{}';
comment on column public.assistencia_loja.bloqueios is 'funcionalidades bloqueadas para usuários comuns (vazio = tudo liberado)';

create or replace function public.assistencia_protege_bloqueios()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() null = SQL Editor ou script do banco
  if auth.uid() is null or public.assistencia_administra(new.owner_id) then
    return new;
  end if;
  if (tg_op = 'INSERT' and new.bloqueios <> '{}')
     or (tg_op = 'UPDATE' and new.bloqueios is distinct from old.bloqueios) then
    raise exception 'Somente o administrador pode alterar o controle de acessos.';
  end if;
  return new;
end $$;
revoke all on function public.assistencia_protege_bloqueios() from public, anon, authenticated;

drop trigger if exists assistencia_protege_bloqueios on public.assistencia_loja;
create trigger assistencia_protege_bloqueios before insert or update on public.assistencia_loja
  for each row execute function public.assistencia_protege_bloqueios();

-- a API do Supabase passa a enxergar a coluna na hora
notify pgrst, 'reload schema';

-- Conferência
select coalesce(nullif(l.nome, ''), e.nome) as empresa, l.bloqueios
from public.assistencia_loja l join public.assistencia_cad_empresas e on e.id = l.owner_id order by 1;
