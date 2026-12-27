// Registro de ações (tabela assistencia_registro). Incluir, alterar e excluir são registrados pelo próprio
// banco; daqui sai só o que não mexe em tabela: entrar, sair, exportar, gerar documento…
import { supabase } from './supabase';

export type AcaoDoApp = 'entrou' | 'abriu' | 'saiu' | 'exportou' | 'gerou' | 'trocou_senha' | 'nova_senha';
export type Acao = AcaoDoApp | 'criou' | 'alterou' | 'cancelou' | 'excluiu';

export interface Registro {
  id: number;
  em: string;
  usuario: string;
  acao: Acao;
  /** Tabela sem o prefixo assistencia_ (vazio nas ações do app) */
  tabela: string;
  descricao: string;
  /** campo -> [antes, depois] */
  alteracoes: Record<string, [unknown, unknown]> | null;
}

/** Registra uma ação. Nunca rejeita: sem internet ou sem o script no banco, a pessoa continua usando o app. */
export async function registrarAcao(acao: AcaoDoApp, descricao = '') {
  try {
    const { error } = await supabase.rpc('assistencia_registrar_acao', { p_acao: acao, p_descricao: descricao });
    if (error) console.warn('[registro]', error.message);
  } catch (e) {
    console.warn('[registro]', e);
  }
}

// Digitou a senha agora? A entrada só é registrada depois que se sabe qual empresa abriu.
let digitouSenha = false;
let ultimaAberta: string | null = null;
export function marcarLogin() {
  digitouSenha = true;
}
/** Chamado a cada carga da conta: registra a entrada ou a abertura de uma empresa, uma vez para cada. */
export function registrarAbertura(usuario: string, empresa: string) {
  const chave = `${usuario}/${empresa}`;
  if (!digitouSenha && chave === ultimaAberta) return;
  registrarAcao(digitouSenha ? 'entrou' : 'abriu');
  digitouSenha = false;
  ultimaAberta = chave;
}
/** Registra a saída, que precisa ir antes de o login ser encerrado, sem prender quem está sem internet. */
export async function registrarSaida() {
  ultimaAberta = null;
  await Promise.race([registrarAcao('saiu'), new Promise((r) => setTimeout(r, 3000))]);
}

export const POR_PAGINA = 50;
/** Registros da empresa aberta, do mais novo para o mais antigo. null = script 20270102_registro_de_acoes.sql não rodado. */
export async function listarRegistros(f: { area: string; busca: string; antesDe?: number }): Promise<Registro[] | null> {
  let q = supabase.from('assistencia_registro').select('id,em,usuario,acao,tabela,descricao,alteracoes');
  if (f.area === 'app') q = q.eq('tabela', '');
  else if (f.area !== 'todas') q = q.in('tabela', f.area.split(','));
  // sem os caracteres que têm significado no filtro do banco
  const texto = f.busca.replace(/[,()*%"\\]/g, ' ').trim();
  if (texto) q = q.or(`usuario.ilike."*${texto}*",descricao.ilike."*${texto}*"`);
  if (f.antesDe) q = q.lt('id', f.antesDe);
  const { data, error } = await q.order('id', { ascending: false }).limit(POR_PAGINA);
  if (error && ['PGRST205', '42P01'].includes(error.code)) return null;
  if (error) throw error;
  return data as Registro[];
}
