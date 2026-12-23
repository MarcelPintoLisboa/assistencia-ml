import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Botao, Busca, CabecalhoTela, Chips, Vazio } from '../../components/ui';
import { fmtMoeda } from '../../lib/format';
import { useDeitado, useDesktop, useGrade } from '../../lib/desktop';
import { useDados } from '../../lib/store';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

/** 'todos', 'baixo', '3d' ou o id de um tipo de produto */
type Filtro = string;

export default function Produtos() {
  const insets = useSafeAreaInsets();
  const g = useGrade();
  const desktop = useDesktop();
  const deitado = useDeitado();
  const { produtos: todos, tipos, tipo, ehAdmin } = useDados();
  // produtos excluídos (exclusão lógica) não aparecem
  const produtos = useMemo(() => todos.filter((p) => !p.excluido), [todos]);
  const baixos = produtos.filter((p) => p.ativo && p.estoque <= p.estoqueMinimo).length;
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [condicao, setCondicao] = useState<'todas' | 'novo' | 'usado'>('todas');
  const novos = produtos.filter((p) => !p.usado).length;

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return produtos
      .filter((p) => (filtro === 'todos' ? true : filtro === 'baixo' ? p.estoque <= p.estoqueMinimo : filtro === '3d' ? !!p.produto3d : p.categoria === filtro))
      .filter((p) => condicao === 'todas' || (condicao === 'usado' ? p.usado : !p.usado))
      .filter((p) => !q || `${p.nome} ${p.marca} ${p.modelo ?? ''} ${p.sku}`.toLowerCase().includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [produtos, busca, filtro, condicao]);

  const topo = (
    <>
      <View style={g.conteudo}>
        <CabecalhoTela titulo={tr('Produtos')} botao={{ label: tr('Novo produto'), icon: 'add', onPress: () => router.push('/produtos/editar') }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 10 }}>
          <Text style={{ color: baixos ? colors.warning : colors.textSec, flex: 1 }}>
            {produtos.length}{tr(' produto(s)')}{baixos ? tr(' · {0} com estoque baixo', baixos) : ''}
          </Text>
          <Pressable onPress={() => router.push('/produtos/indicadores')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="bar-chart-outline" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '600' }}>{tr('Indicadores')}</Text>
          </Pressable>
        </View>
        <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar produto, marca ou SKU')} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={[{ paddingTop: 12 }, g.conteudo]}>
        <Chips<Filtro>
          opcoes={[
            { value: 'todos', label: tr('Todos') },
            { value: 'baixo', label: tr('Estoque baixo'), color: colors.warning },
            { value: '3d', label: tr('Produtos 3D'), color: colors.neon },
            ...tipos.map((t) => ({ value: t.id, label: t.nome })),
          ]}
          valor={filtro}
          onChange={setFiltro}
        />
      </ScrollView>
      <View style={g.conteudo}>
        <Chips<'todas' | 'novo' | 'usado'>
          opcoes={[
            { value: 'todas', label: tr('Novos e usados') },
            { value: 'novo', label: tr('Novos ({0})', novos), color: colors.good },
            { value: 'usado', label: tr('Usados ({0})', produtos.length - novos), color: colors.seriesOut },
          ]}
          valor={condicao}
          onChange={setCondicao}
        />
      </View>
    </>
  );

  return (
    <View style={{ flex: 1, paddingTop: desktop ? 24 : insets.top + 12 }}>
      {!deitado && topo}
      <FlatList
        {...g.lista}
        data={lista}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={deitado ? <View style={g.sangria}>{topo}</View> : undefined}
        keyExtractor={(p) => p.id}
        contentContainerStyle={[{ paddingBottom: 100 }, g.conteudo]}
        renderItem={({ item: p }) => {
          const baixo = p.estoque <= p.estoqueMinimo;
          const margem = p.preco ? Math.round(((p.preco - p.custo) / p.preco) * 100) : 0;
          return (
            <View style={g.celula}>
            <Pressable
              onPress={() => router.push({ pathname: '/produtos/editar', params: { id: p.id } })}
              style={({ pressed }) => [st.item, pressed && { opacity: 0.75 }, !p.ativo && { opacity: 0.5 }]}
            >
              <View style={st.icone}>
                {p.foto ? (
                  <Image source={{ uri: p.foto }} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff' }} contentFit="cover" />
                ) : (
                  <Ionicons name={tipo(p.categoria).icone} size={20} color={colors.primary} />
                )}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={st.nome} numberOfLines={desktop ? 1 : 2}>
                  {p.nome}
                </Text>
                {/* no celular o preço vai embaixo do nome, para não espremer o texto */}
                {!desktop && <Text style={st.preco}>{fmtMoeda(p.preco)}</Text>}
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Badge label={p.estoque <= 0 ? tr('Sem estoque') : tr('{0} un.', p.estoque)} color={p.estoque <= 0 ? colors.critical : baixo ? colors.warning : colors.primary} icon={baixo ? 'alert-circle' : 'cube-outline'} />
                  {p.usado ? <Badge label={tr('Usado')} color={colors.seriesOut} icon="refresh-outline" /> : <Badge label={tr('Novo')} color={colors.good} icon="sparkles-outline" />}
                  {p.produto3d && <Badge label="3D" color={colors.neon} icon="cube" />}
                  {ehAdmin && <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr('Custo ')}{fmtMoeda(p.custo)}{tr(' · margem ')}{margem}%</Text>}
                </View>
              </View>
              {desktop && <Text style={st.preco}>{fmtMoeda(p.preco)}</Text>}
              <Pressable
                hitSlop={10}
                onPress={() => router.push({ pathname: '/produtos/story', params: { id: p.id } })}
                accessibilityLabel={tr('Story do Instagram')}
                style={({ pressed }) => [{ padding: 4 }, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="logo-instagram" size={20} color={colors.primary} />
              </Pressable>
            </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <Vazio icon="cube-outline" texto={tr('Nenhum produto cadastrado.')}>
            <Botao label={tr('Cadastrar produto')} icon="add" onPress={() => router.push('/produtos/editar')} />
          </Vazio>
        }
      />
    </View>
  );
}

const st = criarEstilos(() => ({
  h1: { color: colors.text, fontSize: 26, fontWeight: '800', marginBottom: 12 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 10,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icone: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  nome: { color: colors.text, fontWeight: '700', fontSize: 15 },
  preco: { color: colors.text, fontWeight: '800' },
}));
