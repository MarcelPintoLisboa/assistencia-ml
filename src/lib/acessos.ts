import type { Ionicons } from '@expo/vector-icons';

// Níveis de acesso: o que cada nível pode ou não fazer. Os ids das permissões ficam gravados em
// assistencia_niveis.permissoes e também são usados nas regras do banco (20261230_niveis_de_acesso.sql).

interface Acao {
  id: string;
  nome: string;
  desc?: string;
  /** o nível padrão "Usuário" não tem (antes só o administrador podia) */
  restrita?: boolean;
}
interface Area {
  id: string;
  nome: string;
  icone: keyof typeof Ionicons.glyphMap;
  /** a primeira ação abre a área: sem ela, as outras não valem */
  acoes: readonly Acao[];
}

export const AREAS = [
  {
    id: 'vendas', nome: 'Vendas', icone: 'cart-outline',
    acoes: [
      { id: 'vendas.ver', nome: 'Ver vendas', desc: 'Lista, nota simplificada e documentos' },
      { id: 'vendas.registrar', nome: 'Registrar vendas' },
      { id: 'vendas.desconto', nome: 'Dar desconto' },
      { id: 'vendas.cancelar', nome: 'Cancelar vendas', desc: 'Os itens voltam ao estoque', restrita: true },
      { id: 'vendas.indicadores', nome: 'Ver faturamento e indicadores de vendas', restrita: true },
    ],
  },
  {
    id: 'produtos', nome: 'Produtos', icone: 'cube-outline',
    acoes: [
      { id: 'produtos.ver', nome: 'Ver produtos', desc: 'Lista, preços, estoque e story' },
      { id: 'produtos.cadastrar', nome: 'Cadastrar produtos' },
      { id: 'produtos.editar', nome: 'Editar produtos', desc: 'Dados, preço, foto e ficha' },
      { id: 'produtos.estoque', nome: 'Ajustar o estoque', desc: 'Quantidade e aviso de estoque baixo' },
      { id: 'produtos.custo', nome: 'Ver custo, margem e lucro', restrita: true },
      { id: 'produtos.arquivo', nome: 'Exportar e importar produtos' },
      { id: 'produtos.indicadores', nome: 'Ver indicadores de produtos' },
      { id: 'produtos.excluir', nome: 'Excluir produtos', restrita: true },
    ],
  },
  {
    id: 'tipos', nome: 'Tipos de produto', icone: 'pricetag-outline',
    acoes: [
      { id: 'tipos.editar', nome: 'Cadastrar e editar tipos' },
      { id: 'tipos.excluir', nome: 'Excluir tipos', desc: 'Só os que nunca foram usados', restrita: true },
    ],
  },
  {
    id: 'fornecedores', nome: 'Fornecedores', icone: 'business-outline',
    acoes: [
      { id: 'fornecedores.ver', nome: 'Ver fornecedores', desc: 'Cadastro e fornecedor de cada produto' },
      { id: 'fornecedores.editar', nome: 'Cadastrar e editar fornecedores' },
      { id: 'fornecedores.excluir', nome: 'Excluir fornecedores', restrita: true },
    ],
  },
  {
    id: 'clientes', nome: 'Clientes', icone: 'people-outline',
    acoes: [
      { id: 'clientes.ver', nome: 'Ver clientes', desc: 'Cadastro, contatos e histórico' },
      { id: 'clientes.editar', nome: 'Cadastrar e editar clientes' },
      { id: 'clientes.excluir', nome: 'Excluir clientes' },
    ],
  },
  {
    id: 'agenda', nome: 'Agenda', icone: 'calendar-outline',
    acoes: [
      { id: 'agenda.ver', nome: 'Ver a agenda' },
      { id: 'agenda.editar', nome: 'Criar, editar e concluir agendamentos' },
      { id: 'agenda.excluir', nome: 'Excluir agendamentos' },
    ],
  },
  {
    id: 'ordens', nome: 'Ordens de serviço', icone: 'construct-outline',
    acoes: [
      { id: 'ordens.ver', nome: 'Ver ordens de serviço', desc: 'Consulta, documentos e etiqueta do aparelho' },
      { id: 'ordens.editar', nome: 'Abrir e editar ordens' },
      { id: 'ordens.status', nome: 'Mudar a situação e marcar procedimentos' },
      { id: 'ordens.etiquetas', nome: 'Alterar modelos de etiqueta', restrita: true },
      { id: 'ordens.excluir', nome: 'Excluir ordens' },
    ],
  },
] as const satisfies readonly Area[];

export type Permissao = (typeof AREAS)[number]['acoes'][number]['id'];
export type AreaDeAcesso = (typeof AREAS)[number];

const ACOES: readonly (Acao & { id: Permissao })[] = AREAS.flatMap((a) => [...a.acoes]);
export const nomeDaPermissao = (p: Permissao) => ACOES.find((a) => a.id === p)!.nome;

/** Nível de quem não tem um nível escolhido. Fica gravado com este id só depois que o administrador o altera. */
export const NIVEL_PADRAO = 'padrao';
export const PERMISSOES_PADRAO: Permissao[] = ACOES.filter((a) => !a.restrita).map((a) => a.id);

export interface Nivel {
  id: string;
  empresa: string;
  nome: string;
  permissoes: Permissao[];
}

/** Descarta ids desconhecidos e as ações de áreas que o nível não abre. */
export function permissoesValidas(lista: readonly string[]): Permissao[] {
  return AREAS.flatMap((a) => (lista.includes(a.acoes[0].id) ? a.acoes.filter((x) => lista.includes(x.id)).map((x) => x.id) : []));
}

/** Liga ou desliga uma ação: ligar abre a área; desligar a primeira ação fecha a área toda. */
export function alternarPermissao(lista: readonly Permissao[], p: Permissao, ligar: boolean): Permissao[] {
  const area = AREAS.find((a) => a.acoes.some((x) => x.id === p))!;
  return permissoesValidas(ligar ? [...lista, area.acoes[0].id, p] : lista.filter((x) => x !== p));
}

/** Pontos de partida para um nível novo. */
export const MODELOS_DE_NIVEL: { nome: string; permissoes: Permissao[] }[] = [
  { nome: 'Vendedor', permissoes: ['vendas.ver', 'vendas.registrar', 'produtos.ver', 'clientes.ver', 'clientes.editar', 'agenda.ver', 'agenda.editar'] },
  {
    nome: 'Estoquista',
    permissoes: ['produtos.ver', 'produtos.cadastrar', 'produtos.editar', 'produtos.estoque', 'produtos.arquivo', 'produtos.indicadores', 'tipos.editar', 'fornecedores.ver', 'fornecedores.editar'],
  },
  { nome: 'Técnico', permissoes: ['clientes.ver', 'clientes.editar', 'agenda.ver', 'agenda.editar', 'ordens.ver', 'ordens.editar', 'ordens.status'] },
  { nome: 'Só consulta', permissoes: ['vendas.ver', 'produtos.ver', 'fornecedores.ver', 'clientes.ver', 'agenda.ver', 'ordens.ver'] },
];

/** Bloqueios da versão 1.16 (assistencia_loja.bloqueios): valem enquanto o script dos níveis não foi rodado. */
export function permissoesPelosBloqueios(bloqueios: readonly string[] = []): Permissao[] {
  const bloqueada = (p: Permissao) =>
    bloqueios.includes(p.split('.')[0]) ||
    (p === 'produtos.arquivo' && bloqueios.includes('arquivo_produtos')) ||
    (p === 'produtos.indicadores' && bloqueios.includes('indicadores_produtos'));
  return permissoesValidas(PERMISSOES_PADRAO.filter((p) => !bloqueada(p)));
}

// Nome da rota (pasta em src/app) -> permissão para abrir. Vale a primeira que casar: as mais específicas antes.
const ROTAS: [string, Permissao][] = [
  ['admin', 'vendas.indicadores'],
  ['produtos/indicadores', 'produtos.indicadores'],
  ['produtos/tipos', 'tipos.editar'],
  ['produtos', 'produtos.ver'],
  ['venda/nova', 'vendas.registrar'],
  ['vendas', 'vendas.ver'],
  ['venda', 'vendas.ver'],
  ['fornecedores', 'fornecedores.ver'],
  ['fornecedor', 'fornecedores.ver'],
  ['clientes', 'clientes.ver'],
  ['cliente/novo', 'clientes.editar'],
  ['cliente', 'clientes.ver'],
  ['agenda', 'agenda.ver'],
  ['agendamento', 'agenda.ver'],
  ['ordens', 'ordens.ver'],
  ['ordem/nova', 'ordens.editar'],
  ['ordem', 'ordens.ver'],
  ['etiquetas', 'ordens.etiquetas'],
  ['etiqueta', 'ordens.ver'],
];

/** Permissão para abrir uma tela, ou undefined se ela não é controlada (Painel, Menu, senha…). */
export const permissaoDaRota = (rota: string) => ROTAS.find(([r]) => rota === r || rota.startsWith(`${r}/`))?.[1];
