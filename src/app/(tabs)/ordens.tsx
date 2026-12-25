import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { estaAtrasada, OrdemItem } from '../../components/Itens';
import { Botao, Busca, Chips, Fab, Vazio } from '../../components/ui';
import { STATUS, STATUS_ORDEM } from '../../lib/format';
import { useDados } from '../../lib/store';
import { useDeitado, useDesktop, useGrade } from '../../lib/desktop';
import { colors, criarEstilos } from '../../theme';
import { tr } from '../../lib/idioma';

type Filtro = 'abertas' | 'atrasadas' | 'todas' | (typeof STATUS_ORDEM)[number];

export default function Ordens() {
  const insets = useSafeAreaInsets();
  const g = useGrade(420);
  const desktop = useDesktop();
  const deitado = useDeitado();
  const params = useLocalSearchParams<{ filtro?: string }>();
  const { ordens, cliente, pode } = useDados();
  const [busca, setBusca] = useState('');
  // o filtro fica no endereço da tela, para o menu marcar o item certo
  const filtro = (params.filtro as Filtro) || 'abertas';
  const setFiltro = (f: Filtro) => router.setParams({ filtro: f });

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return ordens
      .filter((o) => {
        if (filtro === 'abertas') return !['entregue', 'cancelado'].includes(o.status);
        if (filtro === 'atrasadas') return estaAtrasada(o);
        if (filtro === 'todas') return true;
        return o.status === filtro;
      })
      .filter((o) => {
        if (!q) return true;
        const c = cliente(o.clienteId);
        return [String(o.numero), o.marca, o.modelo, o.tipoEquipamento, o.defeito, o.numeroSerie, c?.nome, c?.telefone]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.dataEntrada.localeCompare(a.dataEntrada));
  }, [ordens, filtro, busca, cliente]);

  const opcoes: { value: Filtro; label: string; color?: string }[] = [
    { value: 'abertas', label: tr('Abertas') },
    { value: 'atrasadas', label: tr('Atrasadas'), color: colors.critical },
    ...STATUS_ORDEM.map((s) => ({ value: s as Filtro, label: tr(STATUS[s].label), color: STATUS[s].color })),
    { value: 'todas', label: tr('Todas') },
  ];

  const topo = (
    <>
      <View style={g.conteudo}>
        <Text style={st.h1}>{tr('Ordens de serviço')}</Text>
        <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar por nº, cliente, modelo, série…')} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={[st.filtros, g.conteudo]}>
        <Chips opcoes={opcoes} valor={filtro} onChange={setFiltro} />
      </ScrollView>
    </>
  );

  return (
    <View style={{ flex: 1, paddingTop: desktop ? 24 : insets.top + 12 }}>
      {!deitado && topo}
      <FlatList
        {...g.lista}
        data={lista}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(o) => o.id}
        contentContainerStyle={[{ paddingBottom: 100 }, g.conteudo]}
        renderItem={({ item }) => (
          <View style={g.celula}>
            <OrdemItem o={item} cliente={cliente(item.clienteId)} />
          </View>
        )}
        ListHeaderComponent={
          <>
            {deitado && <View style={g.sangria}>{topo}</View>}
            <Text style={st.contagem}>{lista.length}{tr(' ordem(ns)')}</Text>
          </>
        }
        ListEmptyComponent={
          <Vazio icon="construct-outline" texto={tr('Nenhuma ordem encontrada neste filtro.')}>
            {pode('ordens.editar') && <Botao label={tr('Nova ordem de serviço')} icon="add" onPress={() => router.push('/ordem/nova')} />}
          </Vazio>
        }
      />
      {pode('ordens.editar') && <Fab label={tr('Nova OS (F2)')} onPress={() => router.push('/ordem/nova')} />}
    </View>
  );
}

const st = criarEstilos(() => ({
  h1: { color: colors.text, fontSize: 26, fontWeight: '800', marginBottom: 12 },
  filtros: { paddingHorizontal: 16, paddingTop: 12 },
  contagem: { color: colors.textMuted, fontSize: 12, marginBottom: 8 },
}));
