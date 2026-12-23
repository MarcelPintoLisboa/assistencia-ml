import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export type Tema = 'escuro' | 'claro';

// Paleta gamer, puxada do logo: preto profundo, azul elétrico e ciano neon.
export const coresEscuras = {
  bg: '#04060F',
  bgAlt: '#080D1D',
  card: '#0B1328',
  cardHi: '#121D3C',
  border: '#1A2A55',
  primary: '#2E8BFF', // azul elétrico (acentos, botões) — texto escuro por cima tem contraste ~6:1
  primaryDim: '#1D4ED8',
  neon: '#22E3FF', // ciano neon (detalhes, brilhos, selo 3D)
  blue: '#3B82F6',
  text: '#EAF2FF',
  textSec: '#A3B5D6',
  textMuted: '#6B7FA8',
  // Séries de gráfico (validadas para o fundo escuro)
  seriesIn: '#3B82F6',
  seriesOut: '#A855F7',
  // Status (reservados — sempre acompanhados de ícone + rótulo)
  good: '#22C55E',
  warning: '#F59E0B',
  serious: '#F97316',
  critical: '#EF4444',
  info: '#60A5FA',
  roxo: '#A78BFA',
  // Superfícies especiais
  barra: '#03050C', // barra de abas do celular
  vidro: '#0E1A33CC', // cartões por cima da arte
  sombraArte: '#04060F73', // escurece a base da arte para o texto ficar legível
};

type Cores = typeof coresEscuras;

// Mesma família de azuis, com tons mais fechados: todo texto tem contraste de pelo menos 4,5:1 sobre fundo e cartões.
export const coresClaras: Cores = {
  bg: '#F3F6FD',
  bgAlt: '#EDF2FC',
  card: '#FFFFFF',
  cardHi: '#E1EAFC',
  border: '#C9D6EE',
  primary: '#1A5BDB',
  primaryDim: '#9DBCF8',
  neon: '#0E7490',
  blue: '#2563EB',
  text: '#0F1B36',
  textSec: '#42537A',
  textMuted: '#5A6A8F',
  seriesIn: '#2563EB',
  seriesOut: '#9333EA',
  good: '#137A3A',
  warning: '#A84C06',
  serious: '#BC3D0A',
  critical: '#CF2020',
  info: '#0369A1',
  roxo: '#6D34DB',
  barra: '#FFFFFF',
  vidro: '#FFFFFFE6',
  sombraArte: '#F3F6FD8C',
};

const DEGRADES: Record<Tema, [string, string, string]> = {
  escuro: ['#000000', '#050E2E', '#0A2470'],
  claro: ['#F6F9FF', '#DDE8FE', '#B7CFFC'],
};

let temaAtual: Tema = 'escuro';

/** Cores do tema em uso. Leia sempre na hora de desenhar (não guarde em constantes fora de componentes). */
export const colors: Cores = { ...coresEscuras };

/** Degradê do fundo das artes (topo → base) */
export const degradeGamer: [string, string, string] = [...DEGRADES.escuro];

export function aplicarTema(tema: Tema) {
  temaAtual = tema;
  Object.assign(colors, tema === 'claro' ? coresClaras : coresEscuras);
  degradeGamer.splice(0, 3, ...DEGRADES[tema]);
}

/** Como o StyleSheet.create, mas os estilos são refeitos quando o tema muda. */
export function criarEstilos<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(montar: () => T): Readonly<T> {
  const prontos: Partial<Record<Tema, Readonly<T>>> = {};
  return new Proxy({} as Readonly<T>, {
    get: (_alvo, nome) => (prontos[temaAtual] ??= StyleSheet.create(montar()) as Readonly<T>)[nome as keyof T],
  });
}

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
