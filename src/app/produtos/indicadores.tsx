import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Card, Chips, ChipsMulti, Rotulo, s as ui, Titulo } from '../../components/ui';
import { useDesktop, useDuasColunas } from '../../lib/desktop';
import { fmtMoeda, inicioDoDia } from '../../lib/format';
import { useDados } from '../../lib/store';
import type { FichaEntrada, Produto } from '../../lib/types';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
type Condicao = 'todas' | 'novo' | 'usado';
type Situacao = 'todos' | 'ativos' | 'inativos';
type FaixaEstoque = 'todos' | 'com' | 'baixo' | 'sem';
type ComFoto = 'todos' | 'com' | 'sem';
type Tipo3d = 'todos' | 'sim' | 'nao';
type Periodo = '7d' | '30d' | 'mes' | '6m' | 'tudo';
type Origem = NonNullable<FichaEntrada['tipo']>;

const ORIGENS: Record<Origem, string> = { compra: 'Compra', troca: 'Troca', venda: 'Venda', manutencao: 'Manutenção' };
const PERIODOS: { value: Periodo; label: string }[] = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: 'mes', label: 'Este mês' },
  { value: '6m', label: '6 meses' },
  { value: 'tudo', label: 'Tudo' },
];

const FILTROS_INICIAIS = {
  busca: '',
  cats: [] as string[],
  condicao: 'todas' as Condicao,
  situacao: 'todos' as Situacao,
  estoque: 'todos' as FaixaEstoque,
  marcas: [] as string[],
  origens: [] as Origem[],
  foto: 'todos' as ComFoto,
  tipo3d: 'todos' as Tipo3d,
};

const inicioPeriodo = (p: Periodo) => {
  const hoje = inicioDoDia(new Date());
  if (p === '7d') return new Date(hoje.getTime() - 6 * 86400000);
  if (p === '30d') return new Date(hoje.getTime() - 29 * 86400000);
  if (p === 'mes') return new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  if (p === '6m') return new Date(hoje.getFullYear(), hoje.getMonth() - 5, 1);
  return new Date(0);
};

const baixo = (p: Produto) => p.estoque > 0 && p.estoque <= p.estoqueMinimo;
const pct = (v: number, t: number) => (t > 0 ? Math.round((v / t) * 100) : 0);

/** Indicadores de produtos com filtros pelos campos do cadastro. Custo e lucro só para quem tem a permissão. */
export default function IndicadoresProdutos() {
  const { produtos: todos, tipos, tipo, vendas, pode } = useDados();
  const verCusto = pode('produtos.custo');
  const desktop = useDesktop();
  const produtos = useMemo(() => todos.filter((p) => !p.excluido), [todos]);
  const [f, setF] = useState(FILTROS_INICIAIS);
  const [periodo, setPeriodo] = useState<Periodo>('30d');
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  // opções que só aparecem quando existem nos cadastros
  const marcasDisponiveis = useMemo(
    () => [...new Set(produtos.map((p) => p.marca?.trim()).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b)),
    [produtos],
  );
  const origensDisponiveis = useMemo(
    () => (Object.keys(ORIGENS) as Origem[]).filter((o) => produtos.some((p) => p.ficha?.tipo === o)),
    [produtos],
  );

  const ativos =
    (f.busca.trim() ? 1 : 0) + (f.cats.length ? 1 : 0) + (f.condicao !== 'todas' ? 1 : 0) + (f.situacao !== 'todos' ? 1 : 0) +
    (f.estoque !== 'todos' ? 1 : 0) + (f.marcas.length ? 1 : 0) + (f.origens.length ? 1 : 0) + (f.foto !== 'todos' ? 1 : 0) + (f.tipo3d !== 'todos' ? 1 : 0);

  const r = useMemo(() => {
    const q = f.busca.trim().toLowerCase();
    const lista = produtos.filter(
      (p) =>
        (!q || `${p.nome} ${p.marca} ${p.modelo ?? ''} ${p.sku}`.toLowerCase().includes(q)) &&
        (!f.cats.length || f.cats.includes(p.categoria)) &&
        (f.condicao === 'todas' || (f.condicao === 'usado' ? p.usado : !p.usado)) &&
        (f.situacao === 'todos' || (f.situacao === 'ativos' ? p.ativo : !p.ativo)) &&
        (f.estoque === 'todos' || (f.estoque === 'com' ? p.estoque > 0 : f.estoque === 'sem' ? p.estoque <= 0 : baixo(p))) &&
        (!f.marcas.length || f.marcas.includes(p.marca?.trim())) &&
        (!f.origens.length || (!!p.ficha?.tipo && f.origens.includes(p.ficha.tipo))) &&
        (f.foto === 'todos' || (f.foto === 'com' ? !!p.foto : !p.foto)) &&
        (f.tipo3d === 'todos' || (f.tipo3d === 'sim' ? !!p.produto3d : !p.produto3d)),
    );
    const ids = new Set(lista.map((p) => p.id));

    // estoque
    const un = (p: Produto) => Math.max(0, p.estoque);
    const unidades = lista.reduce((t, p) => t + un(p), 0);
    const valorVenda = lista.reduce((t, p) => t + un(p) * p.preco, 0);
    const valorCusto = lista.reduce((t, p) => t + un(p) * p.custo, 0);
    const precoMedio = lista.length ? lista.reduce((t, p) => t + p.preco, 0) / lista.length : 0;
    const usados = lista.filter((p) => p.usado).length;
    const em3d = lista.filter((p) => p.produto3d).length;

    // vendas dos produtos filtrados no período (desconto rateado entre os itens)
    const ini = inicioPeriodo(periodo);
    const vendidos = new Map<string, { nome: string; qtd: number; valor: number }>();
    let unVendidas = 0;
    let faturamento = 0;
    let custoVendido = 0;
    for (const v of vendas) {
      if (v.status !== 'concluida' || new Date(v.data) < ini) continue;
      const bruto = v.itens.reduce((t, i) => t + i.qtd * i.precoUnit, 0) || 1;
      for (const i of v.itens) {
        if (!ids.has(i.produtoId)) continue;
        const val = i.qtd * i.precoUnit * (v.total / bruto);
        unVendidas += i.qtd;
        faturamento += val;
        custoVendido += i.qtd * i.custoUnit;
        const x = vendidos.get(i.produtoId) ?? { nome: i.nome, qtd: 0, valor: 0 };
        vendidos.set(i.produtoId, { ...x, qtd: x.qtd + i.qtd, valor: x.valor + val });
      }
    }
    const top = [...vendidos.entries()].sort((a, b) => b[1].qtd - a[1].qtd).slice(0, 5);
    const parados = lista.filter((p) => p.estoque > 0 && !vendidos.has(p.id));

    // distribuição por tipo e marca (valor em estoque a preço de venda)
    const porCat = [...new Set(lista.map((p) => p.categoria))]
      .map((c) => {
        const ps = lista.filter((p) => p.categoria === c);
        return { id: c, label: tr(tipo(c).nome), n: ps.length, valor: ps.reduce((t, p) => t + un(p) * p.preco, 0) };
      })
      .sort((a, b) => b.valor - a.valor);
    const mapaMarca = new Map<string, { n: number; valor: number }>();
    for (const p of lista) {
      const m = p.marca?.trim() || tr('Sem marca');
      const x = mapaMarca.get(m) ?? { n: 0, valor: 0 };
      mapaMarca.set(m, { n: x.n + 1, valor: x.valor + un(p) * p.preco });
    }
    const porMarca = [...mapaMarca.entries()].map(([label, x]) => ({ label, ...x })).sort((a, b) => b.valor - a.valor);
    // até 7 marcas; o resto vira "Outras"
    const marcasTop = porMarca.length > 8
      ? [...porMarca.slice(0, 7), porMarca.slice(7).reduce((o, x) => ({ label: tr('Outras'), n: o.n + x.n, valor: o.valor + x.valor }), { label: tr('Outras'), n: 0, valor: 0 })]
      : porMarca;

    const atencao = lista.filter((p) => p.ativo && p.estoque <= p.estoqueMinimo).sort((a, b) => a.estoque - b.estoque);

    return {
      lista, unidades, valorVenda, valorCusto, precoMedio, usados, em3d,
      unVendidas, faturamento, lucro: faturamento - custoVendido, top, parados,
      porCat, marcasTop, atencao,
      sem: lista.filter((p) => p.estoque <= 0).length,
      baixos: lista.filter(baixo).length,
    };
  }, [produtos, tipo, vendas, f, periodo]);

  const editar = (id: string) => router.push({ pathname: '/produtos/editar', params: { id } });

  return (
    <ScrollView contentContainerStyle={[{ padding: 16, paddingBottom: 48 }, desktop && { paddingHorizontal: 24 }]} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: tr('Indicadores de produtos') }} />

      {/* filtros */}
      <Card>
        <Pressable onPress={() => setFiltrosAbertos(!filtrosAbertos)} style={st.cabFiltro} accessibilityRole="button">
          <Ionicons name="options-outline" size={20} color={colors.primary} />
          <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }}>
            {tr('Filtros')}{ativos ? ` (${ativos})` : ''}
          </Text>
          {ativos > 0 && (
            <Pressable onPress={() => setF(FILTROS_INICIAIS)} hitSlop={8}>
              <Text style={{ color: colors.primary, fontWeight: '600' }}>{tr('Limpar')}</Text>
            </Pressable>
          )}
          <Ionicons name={filtrosAbertos ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSec} />
        </Pressable>
        {filtrosAbertos && (
          <View style={{ marginTop: 14 }}>
            <TextInput
              value={f.busca}
              onChangeText={(t) => set('busca', t)}
              placeholder={tr('Nome, modelo, marca ou SKU')}
              placeholderTextColor={colors.textMuted}
              style={[ui.input, { marginBottom: 12 }]}
            />
            <Rotulo>{tr('Tipo')}</Rotulo>
            <ChipsMulti
              opcoes={tipos.map((t) => ({ value: t.id, label: t.nome }))}
              valores={f.cats}
              onChange={(v) => set('cats', v)}
            />
            <Rotulo>{tr('Condição')}</Rotulo>
            <Chips<Condicao>
              opcoes={[{ value: 'todas', label: tr('Todas') }, { value: 'novo', label: tr('Novos') }, { value: 'usado', label: tr('Usados') }]}
              valor={f.condicao}
              onChange={(v) => set('condicao', v)}
            />
            <Rotulo>{tr('Produto 3D')}</Rotulo>
            <Chips<Tipo3d>
              opcoes={[{ value: 'todos', label: tr('Todos') }, { value: 'sim', label: tr('Só 3D') }, { value: 'nao', label: tr('Sem 3D') }]}
              valor={f.tipo3d}
              onChange={(v) => set('tipo3d', v)}
            />
            <Rotulo>{tr('Estoque')}</Rotulo>
            <Chips<FaixaEstoque>
              opcoes={[
                { value: 'todos', label: tr('Todos') },
                { value: 'com', label: tr('Com estoque') },
                { value: 'baixo', label: tr('Estoque baixo') },
                { value: 'sem', label: tr('Sem estoque') },
              ]}
              valor={f.estoque}
              onChange={(v) => set('estoque', v)}
            />
            <Rotulo>{tr('Situação')}</Rotulo>
            <Chips<Situacao>
              opcoes={[{ value: 'todos', label: tr('Todos') }, { value: 'ativos', label: tr('Disponíveis') }, { value: 'inativos', label: tr('Indisponíveis') }]}
              valor={f.situacao}
              onChange={(v) => set('situacao', v)}
            />
            {marcasDisponiveis.length > 0 && (
              <>
                <Rotulo>{tr('Marca')}</Rotulo>
                <ChipsMulti opcoes={marcasDisponiveis.map((m) => ({ value: m, label: m }))} valores={f.marcas} onChange={(v) => set('marcas', v)} />
              </>
            )}
            {origensDisponiveis.length > 0 && (
              <>
                <Rotulo>{tr('Origem (ficha de entrada)')}</Rotulo>
                <ChipsMulti opcoes={origensDisponiveis.map((o) => ({ value: o, label: ORIGENS[o] }))} valores={f.origens} onChange={(v) => set('origens', v)} />
              </>
            )}
            <Rotulo>{tr('Foto')}</Rotulo>
            <Chips<ComFoto>
              opcoes={[{ value: 'todos', label: tr('Todos') }, { value: 'com', label: tr('Com foto') }, { value: 'sem', label: tr('Sem foto') }]}
              valor={f.foto}
              onChange={(v) => set('foto', v)}
            />
          </View>
        )}
      </Card>

      <Titulo>{tr('Estoque')}</Titulo>
      <View style={st.kpis}>
        <Kpi icon="cube-outline" label={tr('Produtos')} valor={String(r.lista.length)} detalhe={tr('{0} novos · {1} usados · {2} 3D', r.lista.length - r.usados, r.usados, r.em3d)} />
        <Kpi icon="layers-outline" label={tr('Unidades em estoque')} valor={String(r.unidades)} />
        <Kpi icon="pricetag-outline" label={tr('Valor em estoque (venda)')} valor={fmtMoeda(r.valorVenda)} pequeno />
        <Kpi icon="calculator-outline" label={tr('Preço médio')} valor={fmtMoeda(r.precoMedio)} pequeno />
        {verCusto && <Kpi icon="wallet-outline" label={tr('Custo em estoque')} valor={fmtMoeda(r.valorCusto)} pequeno />}
        {verCusto && (
          <Kpi icon="trending-up-outline" label={tr('Margem potencial')} valor={fmtMoeda(r.valorVenda - r.valorCusto)} detalhe={tr('{0}% do valor de venda', pct(r.valorVenda - r.valorCusto, r.valorVenda))} pequeno />
        )}
        <Kpi icon="alert-circle-outline" label={tr('Estoque baixo')} valor={String(r.baixos)} cor={r.baixos ? colors.warning : undefined} />
        <Kpi icon="close-circle-outline" label={tr('Sem estoque')} valor={String(r.sem)} cor={r.sem ? colors.critical : undefined} />
      </View>

      <Titulo>{tr('Vendas destes produtos')}</Titulo>
      <Chips<Periodo> opcoes={PERIODOS} valor={periodo} onChange={setPeriodo} />
      <View style={st.kpis}>
        <Kpi icon="cart-outline" label={tr('Unidades vendidas')} valor={String(r.unVendidas)} />
        <Kpi icon="cash-outline" label={tr('Faturamento')} valor={fmtMoeda(r.faturamento)} pequeno />
        {verCusto && <Kpi icon="stats-chart-outline" label={tr('Lucro')} valor={fmtMoeda(r.lucro)} detalhe={tr('{0}% de margem', pct(r.lucro, r.faturamento))} pequeno />}
        <Kpi icon="hourglass-outline" label={tr('Parados (sem venda)')} valor={String(r.parados.length)} detalhe={tr('com estoque e nenhuma venda no período')} />
      </View>

      {r.top.length > 0 && (
        <>
          <Titulo>{tr('Mais vendidos no período')}</Titulo>
          <Card style={{ paddingVertical: 6 }}>
            {r.top.map(([id, x], i) => (
              <Pressable key={id} onPress={() => editar(id)} style={[st.linha, i > 0 && st.borda]}>
                <Text style={st.pos}>{i + 1}</Text>
                <Text style={{ color: colors.text, flex: 1 }} numberOfLines={1}>{x.nome}</Text>
                <Text style={st.num}>{x.qtd}{tr(' un.')}</Text>
                <Text style={[st.num, { minWidth: 84 }]}>{fmtMoeda(x.valor)}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      )}

      {r.porCat.length > 0 && (
        <>
          <Titulo>{tr('Valor em estoque por tipo')}</Titulo>
          <Card>
            <BarrasH dados={r.porCat.map((c) => ({ label: c.label, valor: c.valor, extra: tr('{0} prod.', c.n) }))} />
          </Card>
        </>
      )}

      {r.marcasTop.length > 1 && (
        <>
          <Titulo>{tr('Valor em estoque por marca')}</Titulo>
          <Card>
            <BarrasH dados={r.marcasTop.map((m) => ({ label: m.label, valor: m.valor, extra: tr('{0} prod.', m.n) }))} />
          </Card>
        </>
      )}

      {r.atencao.length > 0 && (
        <>
          <Titulo>{tr('Repor estoque (')}{r.atencao.length})</Titulo>
          <Card style={{ paddingVertical: 6 }}>
            {r.atencao.slice(0, 12).map((p, i) => (
              <Pressable key={p.id} onPress={() => editar(p.id)} style={[st.linha, i > 0 && st.borda]}>
                <Ionicons name={p.estoque <= 0 ? 'close-circle' : 'alert-circle'} size={18} color={p.estoque <= 0 ? colors.critical : colors.warning} />
                <Text style={{ color: colors.text, flex: 1 }} numberOfLines={1}>{p.nome}</Text>
                <Text style={st.num}>{p.estoque <= 0 ? tr('Sem estoque') : tr('{0} de mín. {1}', p.estoque, p.estoqueMinimo)}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      )}

      {r.lista.length === 0 && (
        <Text style={{ color: colors.textSec, textAlign: 'center', marginTop: 24 }}>{tr('Nenhum produto com esses filtros.')}</Text>
      )}
    </ScrollView>
  );
}

function Kpi({ icon, label, valor, detalhe, pequeno, cor }: { icon: IconName; label: string; valor: string; detalhe?: string; pequeno?: boolean; cor?: string }) {
  const duas = useDuasColunas();
  return (
    <View style={[st.kpi, duas && { width: '23%' }]}>
      <View style={[st.kpiIcone, cor && { backgroundColor: cor + '22' }]}>
        <Ionicons name={icon} size={18} color={cor ?? colors.primary} />
      </View>
      <Text style={[st.kpiValor, pequeno && { fontSize: 18 }]} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
      </Text>
      <Text style={st.kpiLabel}>{label}</Text>
      {!!detalhe && <Text style={[st.kpiLabel, { color: colors.textMuted, fontSize: 11 }]}>{detalhe}</Text>}
    </View>
  );
}

/** Barras horizontais de uma série (uma cor só, valor escrito ao lado — sem legenda). */
function BarrasH({ dados }: { dados: { label: string; valor: number; extra: string }[] }) {
  const max = Math.max(1, ...dados.map((d) => d.valor));
  return (
    <View style={{ gap: 10 }}>
      {dados.map((d) => (
        <View key={d.label} accessible accessibilityLabel={`${d.label}: ${fmtMoeda(d.valor)}, ${d.extra}`}>
          <View style={{ flexDirection: 'row', marginBottom: 4 }}>
            <Text style={{ color: colors.text, flex: 1, fontSize: 13 }} numberOfLines={1}>{d.label}</Text>
            <Text style={{ color: colors.textSec, fontSize: 12, marginRight: 8 }}>{d.extra}</Text>
            <Text style={[st.num, { color: colors.text }]}>{fmtMoeda(d.valor)}</Text>
          </View>
          <View style={st.trilho}>
            <View style={[st.barra, { width: `${Math.max(d.valor > 0 ? 2 : 0, (d.valor / max) * 100)}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const st = criarEstilos(() => ({
  cabFiltro: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: {
    width: '47%',
    minWidth: 150,
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  kpiIcone: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  kpiValor: { color: colors.text, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  kpiLabel: { color: colors.textSec, fontSize: 12, marginTop: 2 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  borda: { borderTopWidth: 1, borderTopColor: colors.border },
  pos: { color: colors.primary, fontWeight: '800', width: 18 },
  num: { color: colors.textSec, fontSize: 13, fontVariant: ['tabular-nums'], textAlign: 'right' },
  trilho: { height: 8, backgroundColor: colors.bgAlt, borderRadius: 4, overflow: 'hidden' },
  barra: { height: 8, borderRadius: 4, backgroundColor: colors.seriesIn },
}));
