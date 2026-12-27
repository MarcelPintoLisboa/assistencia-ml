import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, View } from 'react-native';
import { SemAcesso } from '../components/ComAcesso';
import { Botao, Busca, Card, Chips, Vazio } from '../components/ui';
import { useConta } from '../lib/conta';
import { fmtDataHora, fmtMoeda, PAGAMENTO, PRIORIDADE, STATUS } from '../lib/format';
import { tr } from '../lib/idioma';
import { type Acao, listarRegistros, POR_PAGINA, type Registro } from '../lib/registro';
import { useDados } from '../lib/store';
import { mensagemErro } from '../lib/supabase';
import { colors } from '../theme';

type IconName = keyof typeof Ionicons.glyphMap;

const ACOES: Record<Acao, { nome: string; icone: IconName; cor: () => string }> = {
  criou: { nome: 'Cadastrou', icone: 'add-circle-outline', cor: () => colors.good },
  alterou: { nome: 'Alterou', icone: 'create-outline', cor: () => colors.primary },
  cancelou: { nome: 'Cancelou', icone: 'close-circle-outline', cor: () => colors.critical },
  excluiu: { nome: 'Excluiu', icone: 'trash-outline', cor: () => colors.critical },
  entrou: { nome: 'Entrou com a senha', icone: 'log-in-outline', cor: () => colors.textSec },
  abriu: { nome: 'Abriu o app nesta empresa', icone: 'phone-portrait-outline', cor: () => colors.textSec },
  saiu: { nome: 'Saiu da conta', icone: 'log-out-outline', cor: () => colors.textSec },
  exportou: { nome: 'Exportou produtos', icone: 'share-outline', cor: () => colors.warning },
  gerou: { nome: 'Gerou documento', icone: 'document-text-outline', cor: () => colors.textSec },
  trocou_senha: { nome: 'Trocou a própria senha', icone: 'key-outline', cor: () => colors.warning },
  nova_senha: { nome: 'Gerou nova senha provisória', icone: 'key-outline', cor: () => colors.warning },
};

const TABELAS: Record<string, string> = {
  clientes: 'cliente', ordens: 'ordem de serviço', agendamentos: 'agendamento', produtos: 'produto', vendas: 'venda',
  etiquetas: 'modelo de etiqueta', loja: 'dados da empresa', tipos: 'tipo de produto', fornecedores: 'fornecedor',
  impostos: 'imposto', niveis: 'nível de acesso', usuarios: 'usuário', cad_empresas: 'empresa',
};

const AREAS = [
  { value: 'todas', label: 'Todas' },
  { value: 'vendas', label: 'Vendas' },
  { value: 'produtos,tipos', label: 'Produtos' },
  { value: 'clientes', label: 'Clientes' },
  { value: 'fornecedores', label: 'Fornecedores' },
  { value: 'agendamentos', label: 'Agenda' },
  { value: 'ordens,etiquetas', label: 'Ordens de serviço' },
  { value: 'usuarios,niveis', label: 'Usuários e níveis' },
  { value: 'loja,impostos,cad_empresas', label: 'Empresa' },
  { value: 'app', label: 'Acessos e documentos' },
];

// Campos cujo nome no banco não se lê bem na tela; os outros só trocam "_" por espaço
const CAMPOS: Record<string, string> = {
  preco: 'preço', estoque_minimo: 'estoque mínimo', endereco: 'endereço', observacoes: 'observações', situacao: 'situação',
  status: 'situação', valor_orcamento: 'valor do orçamento', valor_final: 'valor final', previsao_entrega: 'previsão de entrega',
  data_saida: 'data de saída', data_entrada: 'data de entrada', garantia_dias: 'garantia (dias)', numero_serie: 'número de série',
  tecnico: 'técnico', diagnostico: 'diagnóstico', historico: 'histórico', acessorios: 'acessórios', itens_orcamento: 'itens do orçamento',
  tipo_equipamento: 'equipamento', lembrete_min: 'lembrete (min)', concluido: 'concluído', cliente_id: 'cliente', ordem_id: 'ordem de serviço',
  fornecedor_id: 'fornecedor', excluido: 'excluído', produto_3d: 'produto 3D', permissoes: 'permissões', nivel: 'nível', admin: 'administrador',
  trocar_senha: 'precisa trocar a senha', usa_ordens: 'usa ordens de serviço', termo_venda: 'termo de venda', obs_orcamento: 'observação do orçamento',
  marca_dagua: "marca d'água", numero: 'número', icone: 'ícone', titulo: 'título', excluida_em: 'excluída em', documento: 'CPF / CNPJ',
};
const DINHEIRO = ['preco', 'custo', 'total', 'desconto', 'valor_orcamento', 'valor_final'];

export default function TelaRegistro() {
  const { ehAdmin, dono } = useConta();
  const { cliente, fornecedor, tipo } = useDados();
  const [area, setArea] = useState('todas');
  const [busca, setBusca] = useState('');
  /** null = carregando; 'sem_script' = tabela ainda não existe */
  const [lista, setLista] = useState<Registro[] | 'sem_script' | null>(null);
  const [erro, setErro] = useState('');
  const [temMais, setTemMais] = useState(false);
  const [buscandoMais, setBuscandoMais] = useState(false);
  // resposta de um filtro anterior que chega atrasada não vale
  const vez = useRef(0);

  useEffect(() => {
    if (!ehAdmin || !dono) return;
    const minha = ++vez.current;
    const espera = setTimeout(async () => {
      try {
        const r = await listarRegistros({ area, busca });
        if (minha !== vez.current) return;
        setLista(r ?? 'sem_script');
        setTemMais(r?.length === POR_PAGINA);
        setErro('');
      } catch (e) {
        if (minha === vez.current) setErro(mensagemErro(e));
      }
    }, busca ? 400 : 0);
    return () => clearTimeout(espera);
  }, [area, busca, dono, ehAdmin]);

  if (!ehAdmin) return <SemAcesso texto={tr('Somente o administrador pode ver o registro de ações.')} />;

  const verMais = async () => {
    if (!Array.isArray(lista) || buscandoMais) return;
    const minha = vez.current;
    setBuscandoMais(true);
    try {
      const r = (await listarRegistros({ area, busca, antesDe: lista[lista.length - 1].id })) ?? [];
      if (minha !== vez.current) return;
      setLista([...lista, ...r]);
      setTemMais(r.length === POR_PAGINA);
      setErro('');
    } catch (e) {
      if (minha === vez.current) setErro(mensagemErro(e));
    } finally {
      setBuscandoMais(false);
    }
  };

  const valor = (campo: string, v: unknown, tabela: string): string => {
    if (v === null || v === undefined || v === '') return tr('vazio');
    if (typeof v === 'boolean') return v ? tr('sim') : tr('não');
    if (typeof v === 'number') return DINHEIRO.includes(campo) ? fmtMoeda(v) : String(v).replace('.', ',');
    if (typeof v !== 'string') return tr('(lista)');
    if (campo === 'cliente_id') return cliente(v)?.nome ?? v;
    if (campo === 'fornecedor_id') return fornecedor(v)?.nome ?? v;
    if (campo === 'categoria') return tr(tipo(v).nome);
    if (campo === 'pagamento') return tr(PAGAMENTO[v as keyof typeof PAGAMENTO] ?? v);
    if (campo === 'prioridade') return tr(PRIORIDADE[v as keyof typeof PRIORIDADE]?.label ?? v);
    if (campo === 'status' && tabela === 'ordens') return tr(STATUS[v as keyof typeof STATUS]?.label ?? v);
    if (v === '(imagem)' || v === '(texto longo)') return tr(v);
    return /^\d{4}-\d\d-\d\dT/.test(v) ? fmtDataHora(v) : v;
  };
  const mudancas = (r: Registro) =>
    Object.entries(r.alteracoes ?? {})
      // na exclusão, só o que estava preenchido
      .filter(([, [antes]]) => r.acao === 'alterou' || !(antes === null || antes === '' || antes === false))
      .map(([campo, [antes, depois]]) => {
        const nome = tr(CAMPOS[campo] ?? campo.replace(/_/g, ' '));
        const a = valor(campo, antes, r.tabela);
        const d = valor(campo, depois, r.tabela);
        if (r.acao !== 'alterou') return `${nome}: ${a}`;
        return a === d ? tr('{0}: alterado', nome) : `${nome}: ${a} → ${d}`;
      });

  return (
    <FlatList
      data={Array.isArray(lista) ? lista : []}
      keyExtractor={(r) => String(r.id)}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      ListHeaderComponent={
        <View style={{ marginBottom: 4 }}>
          <Text style={{ color: colors.textSec, lineHeight: 20, marginBottom: 12 }}>
            {tr('Tudo o que foi feito nesta empresa, do mais novo para o mais antigo. Ninguém altera nem apaga este registro pelo app.')}
          </Text>
          <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar por usuário, produto, cliente, nº da venda')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 12 }}>
            <Chips opcoes={AREAS} valor={area} onChange={setArea} />
          </ScrollView>
          {!!erro && <Card style={{ borderColor: colors.warning }}><Text style={{ color: colors.warning, lineHeight: 20 }}>{erro}</Text></Card>}
          {lista === 'sem_script' && (
            <Card>
              <Text style={{ color: colors.warning, lineHeight: 20 }}>
                {tr('O registro de ações ainda não está ativo na base de dados. Rode no Supabase o script 20270102_registro_de_acoes.sql e abra o app de novo.')}
              </Text>
            </Card>
          )}
        </View>
      }
      renderItem={({ item: r }) => <Item r={r} mudancas={mudancas(r)} />}
      ListEmptyComponent={
        lista === null && !erro ? <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
          : Array.isArray(lista) ? <Vazio icon="list-outline" texto={tr('Nenhuma ação encontrada.')} /> : undefined
      }
      ListFooterComponent={
        temMais && Array.isArray(lista) ? <Botao label={buscandoMais ? tr('Carregando…') : tr('Ver mais antigas')} variante="secundario" onPress={verMais} style={{ marginTop: 6 }} /> : undefined
      }
    />
  );
}

function Item({ r, mudancas }: { r: Registro; mudancas: string[] }) {
  const [aberto, setAberto] = useState(false);
  const acao = ACOES[r.acao] ?? { nome: r.acao, icone: 'ellipse-outline' as IconName, cor: () => colors.textSec };
  const visiveis = aberto ? mudancas : mudancas.slice(0, 3);
  const titulo = [tr(acao.nome), r.tabela && tr(TABELAS[r.tabela] ?? r.tabela)].filter(Boolean).join(' ');
  return (
    <Card style={{ marginBottom: 10 }} onPress={mudancas.length > 3 ? () => setAberto(!aberto) : undefined}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Ionicons name={acao.icone} size={20} color={acao.cor()} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.text, fontWeight: '700', lineHeight: 20 }}>{titulo}{r.descricao ? `: ${r.descricao}` : ''}</Text>
          {visiveis.map((m, i) => <Text key={i} style={{ color: colors.textSec, fontSize: 13, lineHeight: 18 }}>{m}</Text>)}
          {mudancas.length > 3 && (
            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>{aberto ? tr('Ver menos') : tr('Ver mais {0}', mudancas.length - 3)}</Text>
          )}
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{r.usuario} · {fmtDataHora(r.em)}</Text>
        </View>
      </View>
    </Card>
  );
}
