import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { type Href, router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useConta } from '../lib/conta';
import { emHover, LARGURA_MENU } from '../lib/desktop';
import { useDados } from '../lib/store';
import { estaAtrasada } from './Itens';
import { LogoEmpresa } from './LogoEmpresa';
import { colors, criarEstilos, radius } from '../theme';
import { tr } from '../lib/idioma';

type IconName = keyof typeof Ionicons.glyphMap;

type Item = {
  rotulo: string;
  icone: IconName;
  href: Href;
  /** prefixos de rota que deixam o item marcado */
  ativoEm: string[];
  badge?: number;
  /** filtro da tela de ordens que este item abre */
  filtro?: string;
};

/** Assunto do menu: clicar abre os itens dele e a tela principal (o primeiro item). */
type Grupo = { rotulo: string; icone: IconName; itens: Item[]; badge?: number };

// Menu lateral do layout desktop: substitui as abas de baixo e o "Menu" do celular.
export function MenuLateral() {
  const caminho = usePathname();
  const { filtro } = useGlobalSearchParams<{ filtro?: string }>();
  // tela de cadastro aberta pelos botões do topo
  const criando = caminho === '/ordem/nova' || caminho === '/venda/nova';
  const { sair } = useAuth();
  const { ehAdmin, ehAdminGeral, email, empresas } = useConta();
  const { loja, agendamentos, ordens, usaOrdens, pode, nomeNivel } = useDados();

  const hoje = new Date().toDateString();
  const agendaHoje = agendamentos.filter((a) => !a.concluido && new Date(a.data).toDateString() === hoje).length;
  const atrasadas = ordens.filter(estaAtrasada).length;
  const prontas = ordens.filter((o) => o.status === 'pronto').length;

  const ordensCom = (rotulo: string, icone: IconName, filtro: string, badge?: number): Item => ({
    rotulo, icone, filtro, badge, href: { pathname: '/ordens', params: { filtro } }, ativoEm: filtro === 'abertas' ? ['/ordens', '/ordem'] : ['/ordens'],
  });
  const principais: Item[] = [
    { rotulo: tr('Painel'), icone: 'speedometer-outline', href: '/', ativoEm: ['/'] },
    ...(pode('agenda.ver') ? [{ rotulo: tr('Agenda'), icone: 'calendar-outline', href: '/agenda', ativoEm: ['/agenda', '/agendamento'], badge: agendaHoje } satisfies Item] : []),
  ];
  const todosOsGrupos: Grupo[] = [
    {
      rotulo: tr('Vendas'), icone: 'cart-outline',
      itens: [
        ...(pode('vendas.ver') ? [{ rotulo: tr('Vendas realizadas'), icone: 'receipt-outline', href: '/vendas', ativoEm: ['/vendas', '/venda'] } satisfies Item] : []),
        ...(pode('vendas.indicadores') ? [{ rotulo: tr('Indicadores de vendas'), icone: 'stats-chart-outline', href: '/admin', ativoEm: ['/admin'] } satisfies Item] : []),
        ...(pode('produtos.indicadores') ? [{ rotulo: tr('Indicadores de produtos'), icone: 'bar-chart-outline', href: '/produtos/indicadores', ativoEm: ['/produtos/indicadores'] } satisfies Item] : []),
      ],
    },
    ...(usaOrdens ? [{
      rotulo: tr('Ordens de serviço'), icone: 'construct-outline', badge: prontas,
      itens: [
        ordensCom(tr('Em aberto'), 'folder-open-outline', 'abertas'),
        ordensCom(tr('Atrasadas'), 'alert-circle-outline', 'atrasadas', atrasadas),
        ordensCom(tr('Prontas'), 'checkmark-done-outline', 'pronto', prontas),
        ordensCom(tr('Todas as ordens'), 'list-outline', 'todas'),
        ...(pode('ordens.etiquetas') ? [{ rotulo: tr('Modelos de etiqueta'), icone: 'pricetags-outline', href: '/etiquetas', ativoEm: ['/etiquetas', '/etiqueta'] } satisfies Item] : []),
      ],
    } satisfies Grupo] : []),
    {
      rotulo: tr('Cadastros'), icone: 'albums-outline',
      itens: [
        ...(pode('produtos.ver') ? [{ rotulo: tr('Produtos'), icone: 'cube-outline', href: '/produtos', ativoEm: ['/produtos'] } satisfies Item] : []),
        ...(pode('clientes.ver') ? [{ rotulo: tr('Clientes'), icone: 'people-outline', href: '/clientes', ativoEm: ['/clientes', '/cliente'] } satisfies Item] : []),
        ...(pode('fornecedores.ver') ? [{ rotulo: tr('Fornecedores'), icone: 'business-outline', href: '/fornecedores', ativoEm: ['/fornecedores', '/fornecedor'] } satisfies Item] : []),
        ...(pode('tipos.editar') ? [{ rotulo: tr('Tipos de produto'), icone: 'pricetag-outline', href: '/produtos/tipos', ativoEm: ['/produtos/tipos'] } satisfies Item] : []),
        ...(ehAdmin ? [{ rotulo: tr('Impostos'), icone: 'calculator-outline', href: '/impostos', ativoEm: ['/impostos'] } satisfies Item] : []),
      ],
    },
  ];
  const grupos = todosOsGrupos.filter((g) => g.itens.length);
  const minhaEmpresa: Item = { rotulo: tr('Minha empresa'), icone: 'storefront-outline', href: '/loja', ativoEm: ['/loja'] };
  const cadastroAdmin: Grupo = {
    rotulo: tr('Cadastro admin'), icone: 'shield-checkmark-outline',
    itens: [
      { rotulo: tr('Usuários'), icone: 'person-add-outline', href: '/usuarios', ativoEm: ['/usuarios'] },
      { rotulo: tr('Níveis de acesso'), icone: 'key-outline', href: '/acessos', ativoEm: ['/acessos'] },
      { rotulo: tr('Registro de ações'), icone: 'list-outline', href: '/registro', ativoEm: ['/registro'] },
      ...(ehAdminGeral ? [{ rotulo: tr('Empresas'), icone: 'business-outline', href: '/empresas', ativoEm: ['/empresas'] } satisfies Item] : []),
    ],
  };

  // vale o prefixo mais longo: em /produtos/indicadores só "Indicadores de produtos" fica marcado
  const casa = (p: string) => (p === '/' ? caminho === '/' : caminho.startsWith(p));
  const maisLongo = Math.max(0, ...[...principais, ...grupos.flatMap((g) => g.itens), minhaEmpresa, ...cadastroAdmin.itens].flatMap((i) => i.ativoEm.filter(casa).map((p) => p.length)));
  const ativo = (i: Item) =>
    !criando && i.ativoEm.some((p) => casa(p) && p.length === maisLongo) && (!i.filtro || i.filtro === (filtro ?? 'abertas'));

  // Um grupo aberto por vez: o da tela atual, até a pessoa abrir ou fechar outro
  const grupoDaTela = [...grupos, cadastroAdmin].find((g) => g.itens.some((i) => i.ativoEm.some((p) => casa(p) && p.length === maisLongo)))?.rotulo ?? null;
  const [escolha, setEscolha] = useState<{ tela: string | null; grupo: string | null } | null>(null);
  const grupoAberto = escolha && escolha.tela === grupoDaTela ? escolha.grupo : grupoDaTela;
  const clicarGrupo = (g: Grupo) => {
    if (grupoAberto === g.rotulo) return setEscolha({ tela: grupoDaTela, grupo: null });
    setEscolha(null);
    if (grupoDaTela !== g.rotulo) router.navigate(g.itens[0].href);
  };

  // Atalhos de teclado do desktop
  const podeVender = pode('vendas.registrar');
  const podeOs = usaOrdens && pode('ordens.editar');
  const podeClientes = pode('clientes.editar');
  const podeAgenda = pode('agenda.editar');
  useEffect(() => {
    const doc = globalThis.document;
    if (!doc) return;
    const ir: Record<string, Href> = {
      ...(podeOs && { F2: '/ordem/nova' }), ...(podeVender && { F3: '/venda/nova' }),
      ...(podeClientes && { F4: '/cliente/novo' }), ...(podeAgenda && { F6: '/agendamento/novo' }),
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || !ir[e.key]) return;
      e.preventDefault();
      router.push(ir[e.key]);
    };
    doc.addEventListener('keydown', tecla);
    return () => doc.removeEventListener('keydown', tecla);
  }, [podeOs, podeVender, podeClientes, podeAgenda]);

  const atalhos = [
    podeOs && tr('F2 nova OS'), podeVender && tr('F3 nova venda'), podeClientes && tr('F4 novo cliente'), podeAgenda && tr('F6 agendar'),
  ].filter(Boolean);

  const confirmarSaida = () =>
    Alert.alert(tr('Sair da conta'), tr('Seus dados continuam salvos na nuvem.'), [
      { text: tr('Cancelar'), style: 'cancel' },
      { text: tr('Sair'), style: 'destructive', onPress: sair },
    ]);

  return (
    <View style={st.menu}>
      <View style={st.marca}>
        <LogoEmpresa tamanho={44} />
        <View style={{ flex: 1 }}>
          <Text style={st.nome} numberOfLines={1}>{loja.nome || 'Assistência ML'}</Text>
          {!!loja.slogan && <Text style={st.sub} numberOfLines={2}>{loja.slogan}</Text>}
        </View>
        {empresas.length > 1 && (
          <Pressable onPress={() => router.navigate('/trocar-empresa')} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('Trocar de empresa')}>
            <Ionicons name="swap-horizontal" size={20} color={colors.primary} />
          </Pressable>
        )}
      </View>

      <View style={st.rapidas}>
        {podeVender && <BotaoRapido rotulo={tr('Nova venda')} icone="cart-outline" href="/venda/nova" ativo={caminho === '/venda/nova'} />}
        {podeOs && <BotaoRapido rotulo={tr('Nova OS')} icone="add" href="/ordem/nova" ativo={caminho === '/ordem/nova'} />}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
        {principais.map((i) => (
          <ItemMenu key={i.rotulo} item={i} ativo={ativo(i)} />
        ))}
        {grupos.map((g) => (
          <GrupoMenu key={g.rotulo} grupo={g} aberto={grupoAberto === g.rotulo} onPress={() => clicarGrupo(g)} ativo={ativo} />
        ))}
        {ehAdmin && (
          <>
            <Text style={st.secao}>{tr('Administração')}</Text>
            <ItemMenu item={minhaEmpresa} ativo={ativo(minhaEmpresa)} />
            <GrupoMenu grupo={cadastroAdmin} aberto={grupoAberto === cadastroAdmin.rotulo} onPress={() => clicarGrupo(cadastroAdmin)} ativo={ativo} />
          </>
        )}
        <Text style={st.secao}>{tr('Sistema')}</Text>
        {empresas.length > 1 && (
          <ItemMenu
            item={{ rotulo: tr('Trocar de empresa'), icone: 'swap-horizontal', href: '/trocar-empresa', ativoEm: ['/trocar-empresa'] }}
            ativo={caminho.startsWith('/trocar-empresa')}
          />
        )}
        <ItemMenu item={{ rotulo: tr('Configurações'), icone: 'settings-outline', href: '/ajustes', ativoEm: ['/ajustes', '/senha'] }} ativo={caminho.startsWith('/ajustes') || caminho === '/acessos'} />
        {atalhos.length > 0 && <Text style={st.atalhos}>{tr('Atalhos: ')}{atalhos.join(' · ')}</Text>}
      </ScrollView>

      <View style={st.conta}>
        <View style={st.avatar}>
          <Ionicons name={ehAdmin ? 'shield-checkmark' : 'person'} size={16} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.email} numberOfLines={1}>{email}</Text>
          <Text style={st.papel}>
            {ehAdminGeral ? tr('Administrador geral') : ehAdmin ? tr('Administrador') : nomeNivel || tr('Usuário')} · v{Constants.expoConfig?.version}
          </Text>
        </View>
        <Pressable onPress={confirmarSaida} hitSlop={8} accessibilityLabel={tr('Sair')}>
          <Ionicons name="log-out-outline" size={20} color={colors.textSec} />
        </Pressable>
      </View>
    </View>
  );
}

/** Botão de criar no topo: neutro, e azul só com a tela dele aberta. */
function BotaoRapido({ rotulo, icone, href, ativo }: { rotulo: string; icone: IconName; href: Href; ativo: boolean }) {
  const cor = ativo ? colors.bg : colors.text;
  return (
    <Pressable
      onPress={() => router.navigate(href)}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      aria-selected={ativo}
      style={(e) => [st.rapido, ativo ? st.rapidoAtivo : emHover(e) && st.itemHover]}
    >
      <Ionicons name={icone} size={16} color={cor} />
      <Text style={{ color: cor, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>{rotulo}</Text>
    </Pressable>
  );
}

/** Item que abre e fecha um grupo. Fechado, fica marcado se a tela atual for de um dos itens. */
function GrupoMenu({ grupo, aberto, onPress, ativo }: { grupo: Grupo; aberto: boolean; onPress: () => void; ativo: (i: Item) => boolean }) {
  const { rotulo, icone, itens, badge } = grupo;
  const temAtivo = itens.some(ativo);
  return (
    <>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        aria-expanded={aberto}
        style={(e) => [st.item, !aberto && temAtivo ? st.itemAtivo : emHover(e) && st.itemHover]}
      >
        <Ionicons name={icone} size={19} color={temAtivo ? colors.primary : colors.textSec} />
        <Text style={[st.itemTxt, temAtivo && { color: colors.text, fontWeight: '700' }]} numberOfLines={1}>{rotulo}</Text>
        {!aberto && !!badge && (
          <View style={st.badge}>
            <Text style={st.badgeTxt}>{badge}</Text>
          </View>
        )}
        <Ionicons name={aberto ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </Pressable>
      {aberto && (
        <View style={st.subItens}>
          {itens.map((i) => (
            <ItemMenu key={i.rotulo} item={i} ativo={ativo(i)} sub />
          ))}
        </View>
      )}
    </>
  );
}

function ItemMenu({ item, ativo, sub }: { item: Item; ativo: boolean; sub?: boolean }) {
  return (
    <Pressable
      onPress={() => router.navigate(item.href)}
      style={(e) => [st.item, ativo ? st.itemAtivo : emHover(e) && st.itemHover]}
    >
      <Ionicons name={item.icone} size={19} color={ativo ? colors.primary : colors.textSec} />
      <Text style={[st.itemTxt, sub && { fontSize: 13 }, ativo && { color: colors.text, fontWeight: '700' }]} numberOfLines={1}>
        {item.rotulo}
      </Text>
      {!!item.badge && (
        <View style={st.badge}>
          <Text style={st.badgeTxt}>{item.badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

const st = criarEstilos(() => ({
  menu: { width: LARGURA_MENU, backgroundColor: colors.bgAlt, borderRightWidth: 1, borderRightColor: colors.border, paddingTop: 18 },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, marginBottom: 16 },
  nome: { color: colors.text, fontWeight: '800', fontSize: 15 },
  sub: { color: colors.textMuted, fontSize: 11 },
  rapidas: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, marginBottom: 14 },
  rapido: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 40, paddingHorizontal: 6,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
  rapidoAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  secao: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 16, marginBottom: 4, paddingHorizontal: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 12, marginHorizontal: 8, borderRadius: radius.md },
  subItens: { marginLeft: 20, borderLeftWidth: 1, borderLeftColor: colors.border },
  itemAtivo: { backgroundColor: colors.primary + '1F' },
  itemHover: { backgroundColor: colors.card },
  itemTxt: { color: colors.textSec, fontSize: 14, flex: 1 },
  badge: { minWidth: 20, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeTxt: { color: colors.bg, fontSize: 11, fontWeight: '800' },
  atalhos: { color: colors.textMuted, fontSize: 11, lineHeight: 16, paddingHorizontal: 20, marginTop: 14 },
  conta: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderTopWidth: 1, borderTopColor: colors.border },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center' },
  email: { color: colors.text, fontSize: 12, fontWeight: '600' },
  papel: { color: colors.textMuted, fontSize: 11 },
}));
