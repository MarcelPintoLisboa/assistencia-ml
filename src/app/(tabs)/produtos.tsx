import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Botao, Busca, CabecalhoTela, Chips, Vazio } from '../../components/ui';
import { CATEGORIA, fmtMoeda } from '../../lib/format';
import { useDesktop, useGrade } from '../../lib/desktop';
import { useDados } from '../../lib/store';
import type { CategoriaProduto } from '../../lib/types';
import { colors, radius } from '../../theme';

type Filtro = 'todos' | 'baixo' | '3d' | CategoriaProduto;

export default function Produtos() {
  const insets = useSafeAreaInsets();
  const g = useGrade();
  const desktop = useDesktop();
  const { produtos: todos, ehAdmin } = useDados();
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

  return (
    <View style={{ flex: 1, paddingTop: desktop ? 24 : insets.top + 12 }}>
      <View style={g.conteudo}>
        <CabecalhoTela titulo="Produtos" botao={{ label: 'Novo produto', icon: 'add', onPress: () => router.push('/produtos/editar') }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 10 }}>
          <Text style={{ color: baixos ? colors.warning : colors.textSec, flex: 1 }}>
            {produtos.length} produto(s){baixos ? ` · ${baixos} com estoque baixo` : ''}
          </Text>
          <Pressable onPress={() => router.push('/produtos/indicadores')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="bar-chart-outline" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '600' }}>Indicadores</Text>
          </Pressable>
        </View>
        <Busca value={busca} onChangeText={setBusca} placeholder="Buscar produto, marca ou SKU" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={[{ paddingTop: 12 }, g.conteudo]}>
        <Chips<Filtro>
          opcoes={[
            { value: 'todos', label: 'Todos' },
            { value: 'baixo', label: 'Estoque baixo', color: colors.warning },
            { value: '3d', label: 'Produtos 3D', color: colors.neon },
            ...(Object.keys(CATEGORIA) as CategoriaProduto[]).map((c) => ({ value: c as Filtro, label: CATEGORIA[c].label })),
          ]}
          valor={filtro}
          onChange={setFiltro}
        />
      </ScrollView>
      <View style={g.conteudo}>
        <Chips<'todas' | 'novo' | 'usado'>
          opcoes={[
            { value: 'todas', label: 'Novos e usados' },
            { value: 'novo', label: `Novos (${novos})`, color: colors.good },
            { value: 'usado', label: `Usados (${produtos.length - novos})`, color: colors.seriesOut },
          ]}
          valor={condicao}
          onChange={setCondicao}
        />
      </View>
      <FlatList
        {...g.lista}
        data={lista}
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
                  <Ionicons name={CATEGORIA[p.categoria].icon} size={20} color={colors.primary} />
                )}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={st.nome} numberOfLines={1}>
                  {p.nome}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Badge label={p.estoque <= 0 ? 'Sem estoque' : `${p.estoque} un.`} color={p.estoque <= 0 ? colors.critical : baixo ? colors.warning : colors.primary} icon={baixo ? 'alert-circle' : 'cube-outline'} />
                  {p.usado ? <Badge label="Usado" color={colors.seriesOut} icon="refresh-outline" /> : <Badge label="Novo" color={colors.good} icon="sparkles-outline" />}
                  {p.produto3d && <Badge label="3D" color={colors.neon} icon="cube" />}
                  {ehAdmin && <Text style={{ color: colors.textSec, fontSize: 12 }}>Custo {fmtMoeda(p.custo)} · margem {margem}%</Text>}
                </View>
              </View>
              <Text style={st.preco}>{fmtMoeda(p.preco)}</Text>
              <Pressable
                hitSlop={10}
                onPress={() => router.push({ pathname: '/produtos/story', params: { id: p.id } })}
                accessibilityLabel="Story do Instagram"
                style={({ pressed }) => [{ padding: 4 }, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="logo-instagram" size={20} color={colors.primary} />
              </Pressable>
            </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <Vazio icon="cube-outline" texto="Nenhum produto cadastrado.">
            <Botao label="Cadastrar produto" icon="add" onPress={() => router.push('/produtos/editar')} />
          </Vazio>
        }
      />
    </View>
  );
}

const st = StyleSheet.create({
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
});
