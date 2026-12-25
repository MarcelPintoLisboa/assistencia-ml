import type { Ionicons } from '@expo/vector-icons';

/** O que o administrador pode bloquear para os usuários comuns. Os ids ficam gravados em assistencia_loja.bloqueios. */
export type Funcionalidade =
  | 'vendas' | 'produtos' | 'arquivo_produtos' | 'indicadores_produtos' | 'tipos' | 'fornecedores' | 'clientes' | 'agenda' | 'ordens';

export const FUNCIONALIDADES: { id: Funcionalidade; nome: string; desc: string; icone: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'vendas', nome: 'Vendas', desc: 'Registrar e consultar vendas', icone: 'cart-outline' },
  { id: 'produtos', nome: 'Produtos', desc: 'Ver, cadastrar e editar produtos e estoque', icone: 'cube-outline' },
  { id: 'arquivo_produtos', nome: 'Exportar e importar produtos', desc: 'Arquivo com os produtos escolhidos', icone: 'share-outline' },
  { id: 'indicadores_produtos', nome: 'Indicadores de produtos', desc: 'Estoque, vendas e filtros por tipo, condição, marca…', icone: 'bar-chart-outline' },
  { id: 'tipos', nome: 'Tipos de produto', desc: 'Cadastrar e alterar tipos', icone: 'pricetag-outline' },
  { id: 'fornecedores', nome: 'Fornecedores', desc: 'Cadastro e fornecedor de cada produto', icone: 'business-outline' },
  { id: 'clientes', nome: 'Clientes', desc: 'Cadastro e histórico de clientes', icone: 'people-outline' },
  { id: 'agenda', nome: 'Agenda', desc: 'Compromissos e lembretes', icone: 'calendar-outline' },
  { id: 'ordens', nome: 'Ordens de serviço', desc: 'Abrir e acompanhar as OS', icone: 'construct-outline' },
];

// Nome da rota (pasta em src/app) -> funcionalidade. Vale a primeira que casar: as mais específicas antes.
const ROTAS: [string, Funcionalidade][] = [
  ['produtos/indicadores', 'indicadores_produtos'],
  ['produtos/tipos', 'tipos'],
  ['produtos', 'produtos'],
  ['vendas', 'vendas'],
  ['venda', 'vendas'],
  ['fornecedores', 'fornecedores'],
  ['fornecedor', 'fornecedores'],
  ['clientes', 'clientes'],
  ['cliente', 'clientes'],
  ['agenda', 'agenda'],
  ['agendamento', 'agenda'],
  ['ordens', 'ordens'],
  ['ordem', 'ordens'],
  ['etiqueta', 'ordens'],
];

/** Funcionalidade de uma tela, ou undefined se ela não é controlada (Painel, Menu, senha…). */
export const funcionalidadeDaRota = (rota: string) => ROTAS.find(([r]) => rota === r || rota.startsWith(`${r}/`))?.[1];
