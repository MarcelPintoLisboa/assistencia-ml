// Arquivo JSON de produtos: exportado na tela Produtos e importado em qualquer empresa.
import { tr } from './idioma';
import { ICONES_TIPO, nomeComparavel } from './tipos';
import type { FichaEntrada, Produto, TipoProduto } from './types';

const FORMATO = 'assistencia-ml/produtos';

/** Produto do arquivo: sem o que só vale na empresa de origem (id, exclusão). */
export type ProdutoArquivo = Omit<Produto, 'id' | 'criadoEm' | 'excluido' | 'excluidoEm'>;
export interface ArquivoProdutos {
  empresa: string;
  tipos: TipoProduto[];
  produtos: ProdutoArquivo[];
}

/** comCusto = false: quem não é administrador não vê o custo, então ele também não sai no arquivo. */
export function montarArquivo(produtos: Produto[], tipos: TipoProduto[], empresa: string, comCusto: boolean) {
  const usados = new Set(produtos.map((p) => p.categoria));
  return JSON.stringify(
    {
      formato: FORMATO,
      versao: 1,
      exportadoEm: new Date().toISOString(),
      empresa,
      tipos: tipos.filter((t) => usados.has(t.id)),
      produtos: produtos.map((p) => {
        const { id, criadoEm, excluido, excluidoEm, custo, ...resto } = p;
        return comCusto ? { ...resto, custo } : resto;
      }),
    },
    null,
    2,
  );
}

export function nomeDoArquivo(empresa: string) {
  const d = new Date();
  const dois = (n: number) => String(n).padStart(2, '0');
  const loja = nomeComparavel(empresa).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `produtos-${loja ? loja + '-' : ''}${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}${dois(d.getSeconds())}.json`;
}

const texto = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const numero = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function fichaSegura(v: unknown): FichaEntrada | null {
  const o = objeto(v);
  if (!o) return null;
  const campos = Object.entries(o).filter(([, x]) => ['string', 'boolean'].includes(typeof x) || (Array.isArray(x) && x.every((y) => typeof y === 'string')));
  return campos.length ? (Object.fromEntries(campos) as FichaEntrada) : null;
}

/** Lê e confere o arquivo. O conteúdo vem de fora: cada campo é conferido antes de entrar no app. */
export function lerArquivo(conteudo: string): ArquivoProdutos {
  let dados: Record<string, unknown> | null = null;
  try {
    dados = objeto(JSON.parse(conteudo.replace(/^\uFEFF/, '')));
  } catch {
    // não é JSON
  }
  if (dados?.formato !== FORMATO || !Array.isArray(dados.produtos)) throw new Error(tr('Este arquivo não é uma exportação de produtos do app.'));
  if (numero(dados.versao) > 1) throw new Error(tr('Este arquivo foi feito por uma versão mais nova do app. Atualize o app e tente de novo.'));

  const tipos = (Array.isArray(dados.tipos) ? dados.tipos : []).flatMap((x): TipoProduto[] => {
    const t = objeto(x);
    const id = texto(t?.id);
    const nome = texto(t?.nome).trim();
    return id && nome ? [{ id, nome, icone: ICONES_TIPO.find((i) => i === t?.icone) ?? ICONES_TIPO[0] }] : [];
  });
  const produtos = dados.produtos.map((x, i): ProdutoArquivo => {
    const p = objeto(x);
    const nome = texto(p?.nome).trim();
    if (!p || !nome) throw new Error(tr('O produto nº {0} do arquivo está sem nome. Nada foi adicionado.', i + 1));
    const foto = texto(p.foto);
    return {
      nome,
      categoria: texto(p.categoria),
      marca: texto(p.marca),
      modelo: texto(p.modelo),
      sku: texto(p.sku),
      custo: numero(p.custo),
      preco: numero(p.preco),
      estoque: Math.round(numero(p.estoque)),
      estoqueMinimo: Math.round(numero(p.estoqueMinimo)),
      usado: p.usado === true,
      ativo: p.ativo !== false,
      celular: texto(p.celular),
      produto3d: p.produto3d === true,
      foto: foto.startsWith('data:image/') ? foto : null,
      ficha: fichaSegura(p.ficha),
    };
  });
  if (!produtos.length) throw new Error(tr('O arquivo não tem nenhum produto.'));
  return { empresa: texto(dados.empresa), tipos, produtos };
}

/** Mesmo produto? Compara nome, marca, SKU e condição. */
export const chaveProduto = (p: Pick<Produto, 'nome' | 'marca' | 'sku' | 'usado'>) =>
  [p.nome, p.marca ?? '', p.sku ?? '', p.usado ? 'usado' : 'novo'].map(nomeComparavel).join('|');
