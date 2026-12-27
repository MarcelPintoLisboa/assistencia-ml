// Ponte entre os dados do app (AppData) e as tabelas assistencia_* da base de dados.
// O app continua trabalhando com o mesmo formato de antes; aqui ficam:
//  - a conversão de nomes (camelCase no app <-> snake_case no banco);
//  - a carga inicial de tudo do usuário logado;
//  - o envio só do que mudou (comparando o estado antes e depois de cada alteração).
import { type Permissao, PERMISSOES_PADRAO, permissoesPelosBloqueios, permissoesValidas } from './acessos';
import { supabase } from './supabase';
import { ordenarTipos, TIPOS_PADRAO } from './tipos';
import type { Agendamento, AppData, Cliente, DadosLoja, Fornecedor, Imposto, ModeloEtiqueta, OrdemServico, Produto, TipoProduto, Venda } from './types';

type Linha = Record<string, unknown>;

// Loja (conta dona) dos dados gravados. Para quem é da equipe, é a conta do dono, não a própria.
let donoAtual: string | null = null;
export function definirDono(id: string | null) {
  donoAtual = id;
}
const num = (v: unknown) => Number(v) || 0;
const vazioParaNull = (v: unknown) => (v === '' || v === undefined ? null : v);

// ---------- conversões ----------
const clienteDb = (c: Cliente): Linha => ({
  id: c.id, nome: c.nome, telefone: c.telefone ?? '', email: c.email ?? '', endereco: c.endereco ?? '',
  documento: c.documento ?? null, notas: c.notas ?? '', criado_em: c.criadoEm,
});
const clienteApp = (r: Linha): Cliente => ({
  id: r.id as string, nome: r.nome as string, telefone: r.telefone as string, email: r.email as string,
  endereco: r.endereco as string, documento: (r.documento as string) ?? undefined, notas: r.notas as string,
  criadoEm: r.criado_em as string,
});

const ordemDb = (o: OrdemServico): Linha => ({
  id: o.id, numero: o.numero, cliente_id: vazioParaNull(o.clienteId), tipo_equipamento: o.tipoEquipamento ?? '',
  marca: o.marca ?? '', modelo: o.modelo ?? '', numero_serie: o.numeroSerie ?? '', cor: o.cor ?? null,
  tecnico: o.tecnico ?? null, itens_orcamento: o.itensOrcamento ?? [], acessorios: o.acessorios ?? '',
  defeito: o.defeito ?? '', defeitos: o.defeitos ?? [], diagnostico: o.diagnostico ?? '', status: o.status,
  prioridade: o.prioridade, valor_orcamento: num(o.valorOrcamento), valor_final: num(o.valorFinal),
  data_entrada: o.dataEntrada, previsao_entrega: o.previsaoEntrega || null, data_saida: o.dataSaida || null,
  garantia_dias: Math.max(0, Math.round(num(o.garantiaDias))), procedimentos: o.procedimentos ?? [],
  historico: o.historico ?? [],
  // só envia quando existe (coluna criada pelo script 20261128_fichas.sql)
  ...(o.fichaEnvio !== undefined ? { ficha: o.fichaEnvio } : {}),
});
const ordemApp = (r: Linha): OrdemServico => ({
  id: r.id as string, numero: r.numero as number, clienteId: (r.cliente_id as string) ?? '',
  tipoEquipamento: r.tipo_equipamento as string, marca: r.marca as string, modelo: r.modelo as string,
  numeroSerie: r.numero_serie as string, cor: (r.cor as string) ?? undefined, tecnico: (r.tecnico as string) ?? undefined,
  itensOrcamento: (r.itens_orcamento as OrdemServico['itensOrcamento']) ?? [], acessorios: r.acessorios as string,
  defeito: r.defeito as string, defeitos: (r.defeitos as string[]) ?? [], diagnostico: r.diagnostico as string,
  status: r.status as OrdemServico['status'], prioridade: r.prioridade as OrdemServico['prioridade'],
  valorOrcamento: num(r.valor_orcamento), valorFinal: num(r.valor_final), dataEntrada: r.data_entrada as string,
  previsaoEntrega: (r.previsao_entrega as string) ?? null, dataSaida: (r.data_saida as string) ?? null,
  garantiaDias: r.garantia_dias as number, procedimentos: (r.procedimentos as OrdemServico['procedimentos']) ?? [],
  historico: (r.historico as OrdemServico['historico']) ?? [],
  fichaEnvio: r.ficha === undefined ? undefined : ((r.ficha as OrdemServico['fichaEnvio']) ?? null),
});

const agendamentoDb = (a: Agendamento): Linha => ({
  id: a.id, titulo: a.titulo, tipo: a.tipo, data: a.data, lembrete_min: Math.max(0, Math.round(num(a.lembreteMin))),
  cliente_id: vazioParaNull(a.clienteId), ordem_id: vazioParaNull(a.ordemId), notas: a.notas ?? '', concluido: !!a.concluido,
});
const agendamentoApp = (r: Linha): Agendamento => ({
  id: r.id as string, titulo: r.titulo as string, tipo: r.tipo as Agendamento['tipo'], data: r.data as string,
  lembreteMin: r.lembrete_min as number, clienteId: (r.cliente_id as string) ?? null, ordemId: (r.ordem_id as string) ?? null,
  notas: r.notas as string, concluido: r.concluido as boolean,
});

const tipoDb = (t: TipoProduto): Linha => ({ id: t.id, nome: t.nome, icone: t.icone });
const tipoApp = (r: Linha): TipoProduto => ({ id: r.id as string, nome: r.nome as string, icone: r.icone as TipoProduto['icone'] });

const fornecedorDb = (f: Fornecedor): Linha => ({
  id: f.id, nome: f.nome, contato: f.contato, telefone: f.telefone, email: f.email, documento: f.documento,
  endereco: f.endereco, notas: f.notas, criado_em: f.criadoEm,
  // undefined = ainda não carregada: não envia, para não apagar a que está na base
  ...(f.foto !== undefined ? { foto: f.foto } : {}),
});
const fornecedorApp = (r: Linha): Fornecedor => ({
  id: r.id as string, nome: r.nome as string, contato: r.contato as string, telefone: r.telefone as string,
  email: r.email as string, documento: r.documento as string, endereco: r.endereco as string, notas: r.notas as string,
  foto: r.foto === undefined ? undefined : ((r.foto as string) ?? null), criadoEm: r.criado_em as string,
});

const impostoDb = (i: Imposto): Linha => ({ id: i.id, nome: i.nome, esfera: i.esfera, percentual: i.percentual, criado_em: i.criadoEm });
const impostoApp = (r: Linha): Imposto => ({
  id: r.id as string, nome: r.nome as string, esfera: r.esfera as Imposto['esfera'], percentual: num(r.percentual), criadoEm: r.criado_em as string,
});

const produtoDb = (p: Produto): Linha => ({
  id: p.id, nome: p.nome, categoria: p.categoria, marca: p.marca ?? '', sku: p.sku ?? '', custo: num(p.custo),
  preco: num(p.preco), estoque: Math.round(num(p.estoque)), estoque_minimo: Math.max(0, Math.round(num(p.estoqueMinimo))),
  usado: !!p.usado, ativo: p.ativo !== false, criado_em: p.criadoEm,
  // só envia quando o campo existe (a coluna vem do script de equipe/exclusão lógica)
  ...(p.excluido !== undefined ? { excluido: !!p.excluido, excluido_em: p.excluidoEm ?? null } : {}),
  // idem para a ficha de entrada (coluna criada pelo script 20261128_fichas.sql)
  ...(p.ficha !== undefined ? { ficha: p.ficha } : {}),
  ...(p.modelo !== undefined ? { modelo: p.modelo } : {}),
  ...(p.foto !== undefined ? { foto: p.foto } : {}),
  ...(p.celular !== undefined ? { celular: p.celular } : {}),
  ...(p.produto3d !== undefined ? { produto_3d: !!p.produto3d } : {}),
  // coluna criada pelo script 20261227_fornecedores.sql
  ...(p.fornecedorId !== undefined ? { fornecedor_id: p.fornecedorId } : {}),
  // coluna criada pelo script 20261229_impostos.sql
  ...(p.impostos !== undefined ? { impostos: p.impostos } : {}),
});
const produtoApp = (r: Linha): Produto => ({
  id: r.id as string, nome: r.nome as string, categoria: r.categoria as string, marca: r.marca as string,
  sku: r.sku as string, custo: num(r.custo), preco: num(r.preco), estoque: r.estoque as number,
  estoqueMinimo: r.estoque_minimo as number, usado: r.usado as boolean, ativo: r.ativo as boolean, criadoEm: r.criado_em as string,
  excluido: r.excluido === undefined ? undefined : !!r.excluido, excluidoEm: (r.excluido_em as string) ?? null,
  ficha: r.ficha === undefined ? undefined : ((r.ficha as Produto['ficha']) ?? null),
  modelo: r.modelo === undefined ? undefined : ((r.modelo as string) ?? ''),
  foto: r.foto === undefined ? undefined : ((r.foto as string) ?? null),
  celular: r.celular === undefined ? undefined : ((r.celular as string) ?? ''),
  produto3d: r.produto_3d === undefined ? undefined : !!r.produto_3d,
  fornecedorId: r.fornecedor_id === undefined ? undefined : ((r.fornecedor_id as string) ?? null),
  impostos: r.impostos === undefined ? undefined : ((r.impostos as string[]) ?? null),
});

const vendaDb = (v: Venda): Linha => ({
  id: v.id, numero: v.numero, data: v.data, cliente_id: vazioParaNull(v.clienteId), itens: v.itens ?? [],
  desconto: Math.max(0, num(v.desconto)), total: num(v.total), pagamento: v.pagamento,
  parcelas: Math.max(1, Math.round(num(v.parcelas) || 1)), garantia_dias: Math.max(0, Math.round(num(v.garantiaDias))),
  observacoes: v.observacoes ?? '', status: v.status,
  ...(v.impostos !== undefined ? { impostos: v.impostos } : {}),
});
const vendaApp = (r: Linha): Venda => ({
  id: r.id as string, numero: r.numero as number, data: r.data as string, clienteId: (r.cliente_id as string) ?? null,
  itens: (r.itens as Venda['itens']) ?? [], desconto: num(r.desconto), total: num(r.total),
  pagamento: r.pagamento as Venda['pagamento'], parcelas: r.parcelas as number, garantiaDias: r.garantia_dias as number,
  observacoes: r.observacoes as string, status: r.status as Venda['status'],
  impostos: (r.impostos as Venda['impostos']) ?? undefined,
});

const modeloDb = (m: ModeloEtiqueta): Linha => ({
  id: m.id, nome: m.nome, tamanho: m.tamanho, cor_destaque: m.corDestaque, cor_texto: m.corTexto, cor_fundo: m.corFundo,
  logo: m.logo, fundo: m.fundo, opacidade_fundo: Math.min(1, Math.max(0, num(m.opacidadeFundo))), titulo: m.titulo ?? '',
  rodape: m.rodape ?? '', mostrar: m.mostrar,
});
const modeloApp = (r: Linha): ModeloEtiqueta => ({
  id: r.id as string, nome: r.nome as string, tamanho: r.tamanho as ModeloEtiqueta['tamanho'],
  corDestaque: r.cor_destaque as string, corTexto: r.cor_texto as string, corFundo: r.cor_fundo as string,
  logo: (r.logo as string) ?? null, fundo: (r.fundo as string) ?? null, opacidadeFundo: num(r.opacidade_fundo),
  titulo: r.titulo as string, rodape: r.rodape as string, mostrar: r.mostrar as ModeloEtiqueta['mostrar'],
});

const lojaDb = (l: DadosLoja): Linha => ({
  nome: l.nome ?? '', slogan: l.slogan ?? '', endereco: l.endereco ?? '', telefone: l.telefone ?? '', email: l.email ?? '',
  instagram: l.instagram ?? '', documento: l.documento ?? '', logo: l.logo ?? null, marca_dagua: !!l.marcaDagua,
  obs_orcamento: l.obsOrcamento ?? '', termo_venda: l.termoVenda ?? '',
  // só envia quando existe (coluna criada pelo script 20261226_ordens_opcionais.sql)
  ...(l.usaOrdens !== undefined ? { usa_ordens: l.usaOrdens } : {}),
});
const lojaApp = (r: Linha): Partial<DadosLoja> => ({
  nome: r.nome as string, slogan: r.slogan as string, endereco: r.endereco as string, telefone: r.telefone as string,
  email: r.email as string, instagram: r.instagram as string, documento: r.documento as string,
  logo: (r.logo as string) ?? null, marcaDagua: r.marca_dagua as boolean, obsOrcamento: r.obs_orcamento as string,
  termoVenda: r.termo_venda as string,
  usaOrdens: r.usa_ordens === undefined ? undefined : !!r.usa_ordens,
});

// Coleções do AppData e suas tabelas, na ordem certa para inserir (clientes antes das ordens etc.)
type Colecao = 'clientes' | 'ordens' | 'agendamentos' | 'tipos' | 'fornecedores' | 'impostos' | 'produtos' | 'vendas';
const TABELAS: { chave: Colecao; tabela: string; paraDb: (x: never) => Linha; paraApp: (r: Linha) => unknown }[] = [
  { chave: 'clientes', tabela: 'assistencia_clientes', paraDb: clienteDb as (x: never) => Linha, paraApp: clienteApp },
  { chave: 'ordens', tabela: 'assistencia_ordens', paraDb: ordemDb as (x: never) => Linha, paraApp: ordemApp },
  { chave: 'agendamentos', tabela: 'assistencia_agendamentos', paraDb: agendamentoDb as (x: never) => Linha, paraApp: agendamentoApp },
  { chave: 'tipos', tabela: 'assistencia_tipos', paraDb: tipoDb as (x: never) => Linha, paraApp: tipoApp },
  { chave: 'fornecedores', tabela: 'assistencia_fornecedores', paraDb: fornecedorDb as (x: never) => Linha, paraApp: fornecedorApp },
  { chave: 'impostos', tabela: 'assistencia_impostos', paraDb: impostoDb as (x: never) => Linha, paraApp: impostoApp },
  { chave: 'produtos', tabela: 'assistencia_produtos', paraDb: produtoDb as (x: never) => Linha, paraApp: produtoApp },
  { chave: 'vendas', tabela: 'assistencia_vendas', paraDb: vendaDb as (x: never) => Linha, paraApp: vendaApp },
];

const pedacos = <T,>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, k) => arr.slice(k * n, k * n + n));

async function lerTabela(tabela: string, ordem: string, asc = false, colunas = '*'): Promise<Linha[]> {
  const todos: Linha[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from(tabela).select(colunas).order(ordem, { ascending: asc }).range(de, de + 999);
    if (error) throw error;
    todos.push(...(data as unknown as Linha[]));
    if (data.length < 1000) break;
  }
  return todos;
}

// As fotos ficam dentro da própria linha (data URI) e são quase todo o peso da carga: a abertura lê o
// resto destas tabelas e carregarFotos() traz as fotos depois. Coluna nova na tabela entra aqui também.
const SEM_FOTO: Record<string, string> = {
  assistencia_produtos:
    'id,nome,categoria,marca,sku,custo,preco,estoque,estoque_minimo,usado,ativo,criado_em,excluido,excluido_em,ficha,modelo,celular,produto_3d,fornecedor_id,impostos',
  assistencia_fornecedores: 'id,nome,contato,telefone,email,documento,endereco,notas,criado_em',
};
async function lerSemFoto(tabela: string, ordem: string, asc = false) {
  try {
    return await lerTabela(tabela, ordem, asc, SEM_FOTO[tabela]);
  } catch (e) {
    // alguma coluna ainda não existe (script não rodado): lê tudo, como antes
    if ((e as { code?: string }).code !== '42703') throw e;
    return lerTabela(tabela, ordem, asc);
  }
}

export type ComFotos = 'produtos' | 'fornecedores';
/**
 * Traz as fotos dos registros informados, em partes. aoReceber é chamado a cada grupo, com a foto (ou
 * null) de cada id. Para quando continuar() devolver false.
 */
export async function carregarFotos(
  ids: Record<ComFotos, string[]>, aoReceber: (chave: ComFotos, fotos: Map<string, string | null>) => void, continuar: () => boolean,
) {
  for (const chave of ['produtos', 'fornecedores'] as const) {
    for (const grupo of pedacos(pedacos(ids[chave], 20), 4)) {
      if (!continuar()) return;
      const respostas = await Promise.all(grupo.map((parte) => supabase.from(`assistencia_${chave}`).select('id,foto').in('id', parte)));
      const fotos = new Map<string, string | null>();
      for (const { data, error } of respostas) {
        if (error?.code === '42703') continue; // base ainda sem a coluna foto
        if (error) throw error;
        for (const r of data) fotos.set(r.id as string, (r.foto as string) ?? null);
      }
      if (!continuar()) return;
      aoReceber(chave, fotos);
    }
  }
}

// Em um envio com várias linhas, o campo que falta em uma delas é gravado como vazio: as que têm foto
// carregada e as que ainda não têm precisam ir separadas.
function porCampos(linhas: Linha[]) {
  const grupos = new Map<string, Linha[]>();
  for (const l of linhas) {
    const campos = Object.keys(l).sort().join();
    const grupo = grupos.get(campos);
    if (grupo) grupo.push(l);
    else grupos.set(campos, [l]);
  }
  return [...grupos.values()];
}

// Colunas novas que podem ainda não existir (scripts 20261128, 20261227 e 20261229 não rodados).
// Se o banco reclamar de uma delas, grava o resto sem ela; o dado fica só no aparelho até rodar o script.
const COLUNAS_NOVAS = ['ficha', 'foto', 'modelo', 'celular', 'produto_3d', 'fornecedor_id', 'impostos'];
const colunasAusentes = new Map<string, Set<string>>();
const colunaAusente = (e: { code?: string; message?: string }) => {
  const m = e.code === 'PGRST204' ? /'(\w+)' column/.exec(e.message ?? '') : null;
  return m && COLUNAS_NOVAS.includes(m[1]) ? m[1] : null;
};

async function enviar(tabela: string, linhas: Linha[]) {
  const ausentes = colunasAusentes.get(tabela) ?? new Set<string>();
  colunasAusentes.set(tabela, ausentes);
  // produtos e fornecedores levam a foto junto: partes menores para o envio não ficar pesado demais
  const partes = porCampos(linhas).flatMap((g) => pedacos(g, tabela in SEM_FOTO ? 25 : 300));
  for (const parte of partes) {
    const montar = () =>
      parte.map((l) => {
        const linha = Object.fromEntries(Object.entries(l).filter(([k]) => !ausentes.has(k)));
        return donoAtual ? { ...linha, owner_id: donoAtual } : linha;
      });
    let { error } = await supabase.from(tabela).upsert(montar());
    for (let col = error && colunaAusente(error); col && !ausentes.has(col); col = error && colunaAusente(error)) {
      console.warn(`[nuvem] ${tabela} sem a coluna "${col}" — rode supabase/migrations/${col === 'impostos' ? '20261229_impostos' : col === 'fornecedor_id' || tabela === 'assistencia_fornecedores' ? '20261227_fornecedores' : '20261128_fichas'}.sql`);
      ausentes.add(col);
      ({ error } = await supabase.from(tabela).upsert(montar()));
    }
    if (error) throw error;
  }
}

async function apagar(tabela: string, ids: string[]) {
  for (const parte of pedacos(ids, 200)) {
    const { error } = await supabase.from(tabela).delete().in('id', parte);
    if (error) throw error;
  }
}

// ---------- carga inicial ----------
const tabelaNaoExiste = (e: unknown) => ['PGRST205', '42P01'].includes((e as { code?: string }).code ?? '');

// Cadastro de uma tabela nova. null: não dá para cadastrar (script ainda não rodado)
async function carregarCadastro<T>(tabela: string, script: string, paraApp: (r: Linha) => T): Promise<T[] | null> {
  try {
    return (await (tabela in SEM_FOTO ? lerSemFoto : lerTabela)(tabela, 'nome', true)).map(paraApp);
  } catch (e) {
    if (!tabelaNaoExiste(e)) throw e;
    console.warn(`[nuvem] sem a tabela ${tabela} — rode supabase/migrations/${script}.sql`);
    return null;
  }
}

// Tipos de produto da empresa. Na primeira vez (tabela vazia) cadastra os tipos padrão.
// disponivel = false: não dá para cadastrar (script 20261223_tipos_de_produto.sql não rodado); valem os padrão.
async function carregarTipos(): Promise<{ tipos: TipoProduto[]; disponivel: boolean }> {
  let linhas: Linha[];
  try {
    linhas = await lerTabela('assistencia_tipos', 'nome', true);
  } catch (e) {
    if (!tabelaNaoExiste(e)) throw e;
    console.warn('[nuvem] sem a tabela assistencia_tipos — rode supabase/migrations/20261223_tipos_de_produto.sql');
    return { tipos: TIPOS_PADRAO, disponivel: false };
  }
  if (linhas.length) return { tipos: linhas.map(tipoApp), disponivel: true };
  await enviar('assistencia_tipos', TIPOS_PADRAO.map(tipoDb));
  return { tipos: TIPOS_PADRAO, disponivel: true };
}

// O que a pessoa logada pode fazer na empresa aberta (o administrador pode tudo e não usa esta lista).
// undefined: script 20261230_niveis_de_acesso.sql ainda não rodado.
async function carregarNivel(): Promise<{ nome: string; permissoes: Permissao[] } | undefined> {
  const { data, error } = await supabase.rpc('assistencia_minhas_permissoes');
  if (error && ['PGRST202', '42883'].includes(error.code)) return undefined;
  if (error) throw error;
  const n = data as { nome: string | null; permissoes: string[] | null } | null;
  return { nome: n?.nome ?? '', permissoes: n?.permissoes ? permissoesValidas(n.permissoes) : PERMISSOES_PADRAO };
}

export async function carregarDaNuvem(): Promise<{
  dados: AppData; tiposDisponiveis: boolean; fornecedoresDisponiveis: boolean; impostosDisponiveis: boolean; modelos: ModeloEtiqueta[]; loja: Partial<DadosLoja> | null; usaOrdens: boolean | undefined; permissoes: Permissao[]; nomeNivel: string;
}> {
  const [clientes, ordens, agendamentos, tipos, fornecedores, impostos, produtos, vendas, modelos, loja, nivel] = await Promise.all([
    lerTabela('assistencia_clientes', 'criado_em'),
    lerTabela('assistencia_ordens', 'numero'),
    lerTabela('assistencia_agendamentos', 'data', true),
    carregarTipos(),
    carregarCadastro('assistencia_fornecedores', '20261227_fornecedores', fornecedorApp),
    carregarCadastro('assistencia_impostos', '20261229_impostos', impostoApp),
    lerSemFoto('assistencia_produtos', 'criado_em'),
    lerTabela('assistencia_vendas', 'numero'),
    lerTabela('assistencia_etiquetas', 'criado_em', true),
    supabase.from('assistencia_loja').select('*').maybeSingle(),
    carregarNivel(),
  ]);
  if (loja.error) throw loja.error;
  const lojaLida = loja.data ? lojaApp(loja.data as Linha) : null;
  // empresa sem registro na loja: desligado, a não ser que a coluna ainda não exista
  const semColuna = async (coluna: string) => (await supabase.from('assistencia_loja').select(coluna).limit(1)).error?.code === '42703';
  const usaOrdens = lojaLida ? lojaLida.usaOrdens : (await semColuna('usa_ordens')) ? undefined : false;
  const os = ordens.map(ordemApp);
  const vs = vendas.map(vendaApp);
  return {
    dados: {
      clientes: clientes.map(clienteApp),
      ordens: os,
      agendamentos: agendamentos.map(agendamentoApp),
      tipos: ordenarTipos(tipos.tipos),
      fornecedores: fornecedores ?? [],
      impostos: impostos ?? [],
      produtos: produtos.map(produtoApp),
      vendas: vs,
      proximoNumero: Math.max(0, ...os.map((o) => o.numero || 0)) + 1,
      proximaVenda: Math.max(0, ...vs.map((v) => v.numero || 0)) + 1,
    },
    tiposDisponiveis: tipos.disponivel,
    fornecedoresDisponiveis: fornecedores !== null,
    impostosDisponiveis: impostos !== null,
    modelos: modelos.map(modeloApp),
    loja: lojaLida,
    usaOrdens,
    permissoes: nivel?.permissoes ?? permissoesPelosBloqueios((loja.data as { bloqueios?: string[] } | null)?.bloqueios),
    nomeNivel: nivel?.nome ?? '',
  };
}

// ---------- opção de outra empresa ----------
/** Outra empresa usa ordens de serviço? (Só na tela Empresas; na empresa aberta vem com os dados da loja.) */
export async function lerUsaOrdens(empresa: string) {
  const { data, error } = await supabase.from('assistencia_loja').select('usa_ordens').eq('owner_id', empresa).maybeSingle().setHeader('x-empresa', empresa);
  if (error) throw error;
  return !!data?.usa_ordens;
}
export async function definirUsaOrdens(empresa: string, usa: boolean) {
  const { error } = await supabase.from('assistencia_loja').upsert({ owner_id: empresa, usa_ordens: usa }, { onConflict: 'owner_id' }).setHeader('x-empresa', empresa);
  if (error) throw error;
}

// ---------- envio das diferenças ----------
// Compara o estado antes e depois de uma alteração. Itens novos ou alterados (objeto diferente)
// são gravados; itens que sumiram são apagados. Os objetos que não mudaram mantêm a mesma referência.
export async function enviarDiferencas(antes: AppData, depois: AppData) {
  const apagarDepois: { tabela: string; ids: string[] }[] = [];
  for (const t of TABELAS) {
    const a = antes[t.chave] as { id: string }[];
    const d = depois[t.chave] as { id: string }[];
    if (a === d) continue;
    const mapaAntes = new Map(a.map((x) => [x.id, x]));
    const idsDepois = new Set(d.map((x) => x.id));
    const mudou = d.filter((x) => mapaAntes.get(x.id) !== x);
    if (mudou.length) await enviar(t.tabela, mudou.map((x) => t.paraDb(x as never)));
    const sumiu = a.filter((x) => !idsDepois.has(x.id)).map((x) => x.id);
    if (sumiu.length) apagarDepois.push({ tabela: t.tabela, ids: sumiu });
  }
  // apaga na ordem inversa (vendas/agendamentos antes de ordens/clientes)
  for (const x of apagarDepois.reverse()) await apagar(x.tabela, x.ids);
}

export async function salvarModeloNaNuvem(m: ModeloEtiqueta) {
  await enviar('assistencia_etiquetas', [modeloDb(m)]);
}
export async function removerModeloDaNuvem(id: string) {
  await apagar('assistencia_etiquetas', [id]);
}
export async function salvarLojaNaNuvem(l: DadosLoja, ownerId: string) {
  const { error } = await supabase.from('assistencia_loja').upsert({ owner_id: donoAtual ?? ownerId, ...lojaDb(l) }, { onConflict: 'owner_id' });
  if (error) throw error;
}

// Envia de uma vez todos os dados (usado para levar para a conta o que estava só no aparelho)
export async function enviarTudo(d: AppData, modelos: ModeloEtiqueta[]) {
  for (const t of TABELAS) {
    const lista = d[t.chave] as never[];
    if (lista.length) await enviar(t.tabela, lista.map((x) => t.paraDb(x)));
  }
  if (modelos.length) await enviar('assistencia_etiquetas', modelos.map(modeloDb));
}
