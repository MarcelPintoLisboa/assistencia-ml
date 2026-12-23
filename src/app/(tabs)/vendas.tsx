import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Botao, Busca, CabecalhoTela, Vazio } from '../../components/ui';
import { fmtDataHora, fmtMoeda, mesmoDia, PAGAMENTO } from '../../lib/format';
import { useDeitado, useDesktop, useGrade } from '../../lib/desktop';
import { useDados } from '../../lib/store';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

export default function Vendas() {
  const insets = useSafeAreaInsets();
  const g = useGrade();
  const desktop = useDesktop();
  const deitado = useDeitado();
  const { vendas, cliente, tipo, ehAdmin } = useDados();
  const [busca, setBusca] = useState('');

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return [...vendas]
      .filter((v) => !q || `${v.numero} ${cliente(v.clienteId)?.nome ?? ''} ${v.itens.map((i) => i.nome).join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => b.data.localeCompare(a.data));
  }, [vendas, busca, cliente]);

  const hoje = vendas.filter((v) => v.status === 'concluida' && mesmoDia(new Date(v.data), new Date()));

  const topo = (
      <View style={g.conteudo}>
        <CabecalhoTela titulo={tr('Vendas')} botao={{ label: desktop ? tr('Nova venda (F3)') : tr('Nova venda'), icon: 'cart', onPress: () => router.push('/venda/nova') }} />
        {ehAdmin && (
          <View style={st.atalhos}>
            <Atalho icon="stats-chart" label={tr('Indicadores de vendas')} sub={tr('Faturamento, lucro e mais vendidos')} onPress={() => router.push('/admin')} />
          </View>
        )}
        <View style={st.hoje}>
          <Ionicons name="today-outline" size={18} color={colors.primary} />
          <Text style={{ color: colors.text, flex: 1 }}>
            {tr('Hoje: ')}<Text style={{ fontWeight: '800' }}>{hoje.length}</Text>{tr(' venda(s)')}
          </Text>
          {ehAdmin && <Text style={{ color: colors.primary, fontWeight: '800' }}>{fmtMoeda(hoje.reduce((t, v) => t + v.total, 0))}</Text>}
        </View>
        <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar por nº, cliente ou produto')} />
      </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: desktop ? 24 : insets.top + 12 }}>
      {!deitado && topo}
      <FlatList
        {...g.lista}
        data={lista}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={deitado ? <View style={[g.sangria, { marginBottom: 16 }]}>{topo}</View> : undefined}
        keyExtractor={(v) => v.id}
        contentContainerStyle={[{ paddingTop: deitado ? 0 : 16, paddingBottom: 100 }, g.conteudo]}
        renderItem={({ item: v }) => {
          const cat = tipo(v.itens[0]?.categoria ?? 'acessorio');
          return (
            <View style={g.celula}>
            <Pressable
              onPress={() => router.push({ pathname: '/venda/[id]', params: { id: v.id } })}
              style={({ pressed }) => [st.item, pressed && { opacity: 0.75 }, v.status === 'cancelada' && { opacity: 0.5 }]}
            >
              <View style={st.icone}>
                <Ionicons name={cat.icone} size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={st.num}>{tr('VENDA #')}{String(v.numero).padStart(4, '0')}</Text>
                  {v.status === 'cancelada' && <Badge label={tr('Cancelada')} color={colors.critical} icon="close-circle-outline" />}
                </View>
                <Text style={st.titulo} numberOfLines={desktop ? 1 : 2}>
                  {v.itens.map((i) => (i.qtd > 1 ? `${i.qtd}× ${i.nome}` : i.nome)).join(', ')}
                </Text>
                <Text style={st.sub}>
                  {cliente(v.clienteId)?.nome ?? tr('Consumidor')} · {tr(PAGAMENTO[v.pagamento])} · {fmtDataHora(v.data)}
                </Text>
                {!desktop && <Text style={st.total}>{fmtMoeda(v.total)}</Text>}
              </View>
              {desktop && <Text style={st.total}>{fmtMoeda(v.total)}</Text>}
            </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <Vazio icon="cart-outline" texto={tr('Nenhuma venda registrada ainda.')}>
            <Botao label={tr('Nova venda')} icon="add" onPress={() => router.push('/venda/nova')} />
          </Vazio>
        }
      />
    </View>
  );
}

function Atalho({ icon, label, sub, onPress, alerta }: { icon: keyof typeof Ionicons.glyphMap; label: string; sub: string; onPress: () => void; alerta?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.atalho, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={22} color={colors.primary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{label}</Text>
        <Text style={{ color: alerta ? colors.warning : colors.textSec, fontSize: 11 }} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const st = criarEstilos(() => ({
  h1: { color: colors.text, fontSize: 26, fontWeight: '800', marginBottom: 12 },
  atalhos: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  atalho: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hoje: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primary + '12',
    marginBottom: 10,
  },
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
  icone: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center' },
  num: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  titulo: { color: colors.text, fontWeight: '700', fontSize: 14 },
  sub: { color: colors.textSec, fontSize: 12 },
  total: { color: colors.text, fontWeight: '800', fontSize: 15 },
}));
