-- =====================================================================================
-- Assistência ML — ordem de serviço passa a ser opcional em cada empresa.
-- Como aplicar: Supabase > SQL Editor > New query > cole este arquivo inteiro > Run.
-- Pode rodar mais de uma vez.
--
--  * assistencia_loja.usa_ordens: começa desligado em todas as empresas. O administrador liga em
--    "Minha empresa" > "Ordens de serviço". Desligar só esconde as telas: nenhuma OS é apagada.
-- =====================================================================================
alter table public.assistencia_loja add column if not exists usa_ordens boolean not null default false;
comment on column public.assistencia_loja.usa_ordens is 'true = a empresa usa ordens de serviço (telas aparecem no app)';

-- a API do Supabase passa a enxergar a coluna na hora
notify pgrst, 'reload schema';

-- Conferência
select coalesce(nullif(l.nome, ''), e.nome) as empresa, l.usa_ordens
from public.assistencia_loja l join public.assistencia_cad_empresas e on e.id = l.owner_id order by 1;
