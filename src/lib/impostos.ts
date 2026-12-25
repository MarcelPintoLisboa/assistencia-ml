import type { EsferaImposto, Imposto, ImpostoVenda, ItemVenda, Produto } from './types';

export const ESFERAS: { value: EsferaImposto; label: string; plural: string }[] = [
  { value: 'estadual', label: 'Estadual', plural: 'Impostos estaduais' },
  { value: 'federal', label: 'Federal', plural: 'Impostos federais' },
];

/** Nomes mais comuns, para preencher com um toque. A porcentagem depende da empresa: não é sugerida. */
export const SUGESTOES: { nome: string; esfera: EsferaImposto }[] = [
  { nome: 'ICMS', esfera: 'estadual' },
  { nome: 'PIS', esfera: 'federal' },
  { nome: 'COFINS', esfera: 'federal' },
  { nome: 'IPI', esfera: 'federal' },
  { nome: 'IRPJ', esfera: 'federal' },
  { nome: 'CSLL', esfera: 'federal' },
];

const centavos = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** "7,6", "7.6" ou "7,6%" -> 7.6 (até 3 casas). NaN se não for número. */
export const lerPercentual = (s: string) => {
  const t = s.replace('%', '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Math.round(Number(t) * 1000) / 1000 : NaN;
};
export const fmtPercentual = (n: number) => `${String(n).replace('.', ',')}%`;

export const somaPercentuais = (impostos: Pick<Imposto, 'percentual'>[]) => Math.round(impostos.reduce((t, i) => t + i.percentual, 0) * 1000) / 1000;

/**
 * Separa do total da venda a parte de cada imposto. O total não muda: os impostos já estão dentro dele.
 * O desconto é rateado entre os itens, em centavos exatos; cada item usa os impostos do produto (sem
 * escolha no produto = todos). A soma dos itens é sempre igual ao total e à soma dos impostos.
 */
export function separarImpostos(itens: ItemVenda[], total: number, produtos: Produto[], impostos: Imposto[]): { itens: ItemVenda[]; impostos: ImpostoVenda[] } {
  const bruto = itens.reduce((t, i) => t + i.qtd * i.precoUnit, 0);
  const fator = bruto > 0 ? total / bruto : 0;
  const doProduto = new Map(produtos.map((p) => [p.id, p.impostos]));
  const somas = impostos.map(() => 0);
  let acumulado = 0;
  let distribuido = 0;
  const separados = itens.map((item) => {
    // arredonda o acumulado, e não cada item: assim a sobra de centavos nunca se perde
    acumulado += item.qtd * item.precoUnit * fator;
    const valorFinal = centavos(centavos(acumulado) - distribuido);
    distribuido = centavos(distribuido + valorFinal);
    const ids = doProduto.get(item.produtoId);
    let valorImpostos = 0;
    impostos.forEach((imp, k) => {
      if (ids && !ids.includes(imp.id)) return;
      const valor = centavos((valorFinal * imp.percentual) / 100);
      somas[k] = centavos(somas[k] + valor);
      valorImpostos = centavos(valorImpostos + valor);
    });
    return { ...item, valorFinal, valorImpostos };
  });
  return {
    itens: separados,
    impostos: impostos.flatMap((imp, k) => (somas[k] > 0 ? [{ nome: imp.nome, esfera: imp.esfera, percentual: imp.percentual, valor: somas[k] }] : [])),
  };
}

export const totalImpostos = (l: ImpostoVenda[]) => centavos(l.reduce((t, i) => t + i.valor, 0));
/** O que sobra do total depois dos impostos: líquido + impostos = valor bruto, sem diferença de centavos. */
export const valorLiquido = (total: number, l: ImpostoVenda[]) => centavos(total - totalImpostos(l));
