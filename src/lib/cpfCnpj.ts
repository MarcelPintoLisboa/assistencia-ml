import { tr } from './idioma';

export type TipoDocumento = 'cpf' | 'cnpj' | 'ambos';

/** Só letras e números, em maiúsculas (o CNPJ novo tem letras nas 12 primeiras posições). */
const limpar = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '');

/** Põe pontos, barra e traço enquanto a pessoa digita. Com 'ambos', passa a CNPJ depois de 11 números ou com letra. */
export function mascararDocumento(valor: string, tipo: TipoDocumento = 'ambos') {
  const v = limpar(valor);
  const cnpj = tipo === 'cnpj' || (tipo === 'ambos' && (v.length > 11 || /[A-Z]/.test(v)));
  const c = cnpj ? v.slice(0, 14) : v.replace(/\D/g, '').slice(0, 11);
  const separadores: Record<number, string> = cnpj ? { 2: '.', 5: '.', 8: '/', 12: '-' } : { 3: '.', 6: '.', 9: '-' };
  return [...c].map((x, i) => (separadores[i] ?? '') + x).join('');
}

// Dígito verificador, módulo 11. Letra vale o código dela menos 48 (A = 17), como define a Receita Federal.
const digito = (base: string, pesoMaximo: number) => {
  let peso = 2;
  let soma = 0;
  for (let i = base.length - 1; i >= 0; i--) {
    soma += (base.charCodeAt(i) - 48) * peso;
    peso = peso === pesoMaximo ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? '0' : String(11 - resto);
};
const confere = (v: string, tamanho: number, pesoMaximo: number) => {
  const base = v.slice(0, tamanho);
  const d1 = digito(base, pesoMaximo);
  return v === base + d1 + digito(base + d1, pesoMaximo) && !/^(.)\1+$/.test(v);
};

export const cpfValido = (valor: string) => /^\d{11}$/.test(limpar(valor)) && confere(limpar(valor), 9, 11);
export const cnpjValido = (valor: string) => /^[0-9A-Z]{12}\d{2}$/.test(limpar(valor)) && confere(limpar(valor), 12, 9);

/**
 * Aviso do campo, ou '' se está certo. Vazio é aceito (o campo é opcional). Um valor já gravado antes da
 * validação (ex.: RG) continua aceito enquanto não for alterado, para não travar a edição do cadastro.
 */
export function erroDocumento(valor: string | undefined, gravado?: string | null, tipo: TipoDocumento = 'ambos') {
  const v = limpar(valor ?? '');
  if (!v || v === limpar(gravado ?? '')) return '';
  if (tipo !== 'cnpj' && cpfValido(v)) return '';
  if (tipo !== 'cpf' && cnpjValido(v)) return '';
  return tipo === 'cnpj' ? tr('CNPJ inválido. Confira os números.') : v.length > 11 || /[A-Z]/.test(v) ? tr('CNPJ inválido. Confira os números.') : tr('CPF inválido. Confira os números.');
}
