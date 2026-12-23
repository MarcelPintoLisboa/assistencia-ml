// Conexão com a base de dados (Supabase) da ML Softwares.
// A chave anon/publishable é pública por natureza: a segurança fica nas regras (RLS) do banco,
// onde cada usuário só acessa os próprios dados. NUNCA coloque aqui a chave service_role/secret.
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { fetchDaEmpresa } from './empresaAtiva';
import { fetchComRenovacao } from './sessao';
import { tr } from './idioma';

export const SUPABASE_URL = 'https://eoowbybfrbmjxcjfniuu.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_n5kj7FP4nEklOtYOt5GgKw_GpRUXs_t';

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  global: { fetch: fetchDaEmpresa(fetchComRenovacao(() => supabase.auth)) },
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Renova o login automaticamente só com o app aberto (recomendação do Supabase para React Native)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

const SEM_CONEXAO = 'Sem conexão com a internet. Verifique a rede e tente de novo.';
const SESSAO_EXPIRADA = 'Sua sessão expirou. Entre novamente.';

/** Título da tela de erro (em português), a partir do texto devolvido por mensagemErro. */
export const tituloErro = (texto: string) =>
  texto === tr(SEM_CONEXAO) ? 'Sem conexão' : texto === tr(SESSAO_EXPIRADA) ? 'Sessão expirada' : 'Não foi possível carregar';

/** Mensagem amigável para erros de rede / banco, no idioma do usuário. */
export const mensagemErro = (e: unknown) => tr(explicarErro(e));

function explicarErro(e: unknown): string {
  const msg = String((e as { message?: string })?.message || e || '');
  if (/network|fetch|timeout|internet/i.test(msg)) return SEM_CONEXAO;
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Database error (granting|querying)/i.test(msg)) return 'O servidor recusou o login por um erro no banco de dados. Tente de novo; se continuar, fale com a ML Softwares.';
  if (/banned/i.test(msg)) return 'Sua conta foi desativada. Fale com a ML Softwares: (81) 98805-5220.';
  if (/excluido|relation "?(public\.)?assistencia_usuarios|function public\.assistencia_|assistencia_minha_conta/i.test(msg)) return 'Esta função precisa do script de equipe no Supabase (supabase/migrations/20261124_equipe_e_permissoes.sql).';
  if (/row-level security/i.test(msg)) return 'Sua conta está desativada ou sem permissão para esta ação. Fale com a ML Softwares.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/User already registered/i.test(msg)) return 'Já existe uma conta com este e-mail. Use "Entrar".';
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/duplicate key/i.test(msg)) return 'Outro aparelho salvou um registro com o mesmo número. Os dados foram recarregados; tente de novo.';
  if (/JWT|session|not authenticated/i.test(msg)) return SESSAO_EXPIRADA;
  return msg || 'Erro inesperado.';
}
