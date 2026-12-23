import type { Ionicons } from '@expo/vector-icons';
import type { TipoProduto } from './types';

type IconName = keyof typeof Ionicons.glyphMap;

/** Tipos iniciais de toda empresa. Os ids são os valores já gravados nos produtos e nas vendas. */
export const TIPOS_PADRAO: TipoProduto[] = [
  { id: 'drone', nome: 'Drones', icone: 'airplane-outline' },
  { id: 'videogame', nome: 'Video games', icone: 'game-controller-outline' },
  { id: 'controle', nome: 'Controles', icone: 'radio-outline' },
  { id: 'jogo', nome: 'Jogos', icone: 'disc-outline' },
  { id: 'acessorio', nome: 'Acessórios', icone: 'headset-outline' },
  { id: 'peca', nome: 'Peças', icone: 'hardware-chip-outline' },
];

/** Ícones oferecidos no cadastro de tipo. */
export const ICONES_TIPO: IconName[] = [
  'pricetag-outline', 'airplane-outline', 'game-controller-outline', 'radio-outline', 'disc-outline', 'headset-outline',
  'hardware-chip-outline', 'phone-portrait-outline', 'tablet-portrait-outline', 'laptop-outline', 'desktop-outline', 'tv-outline',
  'watch-outline', 'camera-outline', 'battery-charging-outline', 'flash-outline', 'cube-outline', 'gift-outline', 'shirt-outline',
  'construct-outline',
];

/** Tipo pelo id; se não estiver mais no cadastro, devolve um substituto para a tela não quebrar. */
export const acharTipo = (tipos: TipoProduto[], id: string | undefined): TipoProduto =>
  tipos.find((t) => t.id === id) ??
  TIPOS_PADRAO.find((t) => t.id === id) ?? { id: id ?? '', nome: 'Sem tipo', icone: 'pricetag-outline' };

/** Para comparar nomes sem diferenciar maiúsculas nem acentos. */
export const nomeComparavel = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const ordenarTipos = (tipos: TipoProduto[]) => [...tipos].sort((a, b) => a.nome.localeCompare(b.nome));
