// Copia ou move produtos de uma empresa para outra. Cada consulta diz de qual empresa é, e o banco
// recusa a empresa a que a pessoa não tem acesso (mesma regra do resto do app).
import { acompanhar, esperarPendencias } from './empresaAtiva';
import { uid } from './format';
import { cadastrarNaEmpresa, excluirProdutosDaEmpresa, lerProdutosDaEmpresa, listarProdutosDaEmpresa, tiposDaEmpresa } from './nuvem';
import { nomeComparavel, ordenarTipos } from './tipos';
import type { Produto, TipoProduto } from './types';

/** O necessário para escolher (sem foto nem ficha, que pesam). */
export type ProdutoResumo = Pick<Produto, 'id' | 'nome' | 'categoria' | 'marca' | 'sku' | 'preco' | 'estoque' | 'usado'>;

const chave = (p: ProdutoResumo) => [p.nome, p.marca ?? '', p.sku ?? '', p.usado ? 'u' : 'n'].map(nomeComparavel).join('|');

/** Produtos e tipos da origem, e quais deles o destino já tem (mesmo nome, marca, SKU e condição). */
export async function carregarTransferencia(origem: string, destino: string) {
  // o que acabou de ser alterado no app precisa estar no banco antes de ler
  await esperarPendencias();
  const [produtos, tipos, noDestino] = await acompanhar(
    Promise.all([listarProdutosDaEmpresa(origem), tiposDaEmpresa(origem), listarProdutosDaEmpresa(destino)]),
  );
  const existentes = new Set(noDestino.map(chave));
  return {
    produtos: produtos.sort((a, b) => a.nome.localeCompare(b.nome)),
    tipos: ordenarTipos(tipos),
    repetidos: new Set(produtos.filter((p) => existentes.has(chave(p))).map((p) => p.id)),
  };
}

export interface Transferencia {
  origem: string;
  destino: string;
  ids: string[];
  /** true: sai da origem (exclusão lógica; vendas antigas não mudam). false: fica nas duas. */
  mover: boolean;
  /** só na cópia: leva a quantidade em estoque ou começa zerado */
  levarEstoque: boolean;
  /** o custo só vai junto para quem é administrador da origem, pois só ele pode vê-lo */
  levarCusto: boolean;
  /** quantos já foram concluídos */
  aoAvancar?: (feitos: number) => void;
}

/** Grava em partes: se a internet cair no meio, as partes concluídas estão completas nas duas empresas. */
const PARTE = 20;

async function executar(t: Transferencia) {
  const [tiposOrigem, tiposDestino] = await Promise.all([tiposDaEmpresa(t.origem), tiposDaEmpresa(t.destino)]);
  const tipoNoDestino = new Map<string, string>();
  const tiposNovos: TipoProduto[] = [];
  const acertarTipo = (id: string) => {
    if (tipoNoDestino.has(id)) return;
    const tipo = tiposOrigem.find((x) => x.id === id);
    if (!tipo) return void tipoNoDestino.set(id, id); // já estava sem tipo na origem
    let igual = tiposDestino.find((x) => nomeComparavel(x.nome) === nomeComparavel(tipo.nome));
    if (!igual) {
      igual = { ...tipo, id: tiposDestino.some((x) => x.id === id) ? uid() : id };
      tiposDestino.push(igual);
      tiposNovos.push(igual);
    }
    tipoNoDestino.set(id, igual.id);
  };

  let feitos = 0;
  for (let i = 0; i < t.ids.length; i += PARTE) {
    // lê de novo na hora: estoque e preço podem ter mudado desde que a lista abriu
    const lidos = await lerProdutosDaEmpresa(t.origem, t.ids.slice(i, i + PARTE));
    if (!lidos.length) continue;
    lidos.forEach((p) => acertarTipo(p.categoria));
    const novos: Produto[] = lidos.map((p) => ({
      ...p,
      id: uid(),
      categoria: tipoNoDestino.get(p.categoria) ?? p.categoria,
      criadoEm: new Date().toISOString(),
      estoque: t.mover || t.levarEstoque ? p.estoque : 0,
      custo: t.levarCusto ? p.custo : 0,
      // a ficha tem dados pessoais do antigo dono: só acompanha o produto que muda de empresa
      ...(p.ficha !== undefined ? { ficha: t.mover ? p.ficha : null } : {}),
    }));
    await cadastrarNaEmpresa(t.destino, tiposNovos.splice(0), novos);
    if (t.mover) await excluirProdutosDaEmpresa(t.origem, lidos.map((p) => p.id));
    feitos += lidos.length;
    t.aoAvancar?.(feitos);
  }
  return feitos;
}

/** Devolve quantos produtos foram levados. A troca de empresa espera terminar. */
export async function transferirProdutos(t: Transferencia) {
  await esperarPendencias();
  return acompanhar(executar(t));
}
