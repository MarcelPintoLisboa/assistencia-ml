// Paleta gamer, puxada do logo: preto profundo, azul elétrico e ciano neon.
export const colors = {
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
};

/** Degradê do fundo das artes (topo → base) */
export const degradeGamer = ['#000000', '#050E2E', '#0A2470'] as const;

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
