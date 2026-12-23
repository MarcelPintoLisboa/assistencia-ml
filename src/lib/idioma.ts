import { en } from './idiomas/en';

export type Idioma = 'pt' | 'en';

let atual: Idioma = 'pt';

export const definirIdioma = (i: Idioma) => {
  atual = i;
};
export const idiomaAtual = () => atual;

/**
 * Traduz um texto da tela. A chave é o próprio texto em português; sem tradução, ele aparece como está.
 * `{0}`, `{1}`… são trocados pelos valores: tr('{0} dias', 3).
 * Use na hora de desenhar. O que é gravado na base e os documentos do cliente ficam em português.
 */
export function tr(texto: string, ...valores: unknown[]): string {
  let s = texto;
  if (atual === 'en') {
    const chave = texto.trim();
    if (Object.prototype.hasOwnProperty.call(en, chave)) s = texto.replace(chave, () => en[chave]);
  }
  return valores.length ? s.replace(/\{(\d+)\}/g, (_m, i) => String(valores[Number(i)] ?? '')) : s;
}

/** Traduz cada parte de um texto montado com separadores (ex.: "Manutenção · Cliente"). */
export const trPartes = (texto: string) =>
  texto.split(/( · |, )/).map((p) => tr(p)).join('');
