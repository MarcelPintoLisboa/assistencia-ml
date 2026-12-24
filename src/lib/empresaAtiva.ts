// Empresa aberta neste aparelho. Vai no cabeçalho x-empresa de cada consulta, e o banco confere se a
// pessoa tem acesso a ela (função assistencia_dono). Cada aparelho pode estar em uma empresa diferente.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type Href, router } from 'expo-router';

let ativa: string | null = null;
export const empresaAtiva = () => ativa;
export function definirEmpresaAtiva(id: string | null) {
  ativa = id;
}

// A escolha fica aqui, e não no estado das telas: o roteador pode recriar o app inteiro ao navegar.
let usuarioAtual: string | null = null;
/** Outra pessoa entrou neste aparelho: não herda a empresa que estava aberta. */
export function definirUsuario(id: string) {
  if (usuarioAtual !== id) ativa = null;
  usuarioAtual = id;
}

const chave = (usuario: string) => `@assistencia-ml/empresa-v1/${usuario}`;
export const lerEmpresaSalva = (usuario: string) => AsyncStorage.getItem(chave(usuario)).catch(() => null);
export const salvarEmpresaEscolhida = (usuario: string, id: string) => AsyncStorage.setItem(chave(usuario), id).catch(() => {});

/** fetch que informa a empresa aberta nas consultas ao banco (ou outra, se a consulta já disser qual). */
export const fetchDaEmpresa =
  (base: typeof fetch): typeof fetch =>
  (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if (!ativa || !url.includes('/rest/v1/')) return base(entrada, init);
    const headers = new Headers(init?.headers);
    if (!headers.has('x-empresa')) headers.set('x-empresa', ativa);
    return base(entrada, { ...init, headers });
  };

// Cargas e gravações em andamento. A troca de empresa espera todas terminarem: uma gravação da empresa
// anterior não pode sair com o cabeçalho da nova.
const emAndamento = new Set<Promise<unknown>>();
export function acompanhar<T>(p: Promise<T>): Promise<T> {
  emAndamento.add(p);
  const fim = () => {
    emAndamento.delete(p);
  };
  p.then(fim, fim);
  return p;
}
export async function esperarPendencias() {
  while (emAndamento.size) await Promise.allSettled([...emAndamento]);
}

// Tela que abre quando os dados da empresa terminam de carregar (ver Carregamento em app/_layout.tsx).
// Navegar antes disso não é confiável: as telas são desmontadas durante a troca.
let destino: Href | null = null;
export function definirDestino(href: Href) {
  destino = href;
}
export function consumirDestino() {
  const d = destino;
  destino = null;
  return d;
}

let trocar: ((id: string) => Promise<void>) | null = null;
let pedida: string | null = null;
export function registrarTroca(fn: ((id: string) => Promise<void>) | null) {
  trocar = fn;
}
/** Toque em um aviso (notificação): abre a empresa dele, se for outra, e depois a tela. */
export function abrirAviso(empresa: string | undefined, href: Href) {
  if (!trocar) {
    // o app ainda está abrindo: fica anotado para a primeira carga
    pedida = empresa || null;
    destino = href;
  } else if (!empresa || empresa === ativa) router.push(href);
  else {
    destino = href;
    trocar(empresa);
  }
}
export function consumirEmpresaPedida() {
  const id = pedida;
  pedida = null;
  return id;
}
