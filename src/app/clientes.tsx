import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Botao, Busca, Fab, Vazio } from '../components/ui';
import { useDeitado, useGrade } from '../lib/desktop';
import { useDados } from '../lib/store';
import { colors, criarEstilos, radius } from '../theme';
import { tr } from '../lib/idioma';

export default function Clientes() {
  const { clientes, ordens, vendas, usaOrdens, pode } = useDados();
  const g = useGrade();
  const deitado = useDeitado();
  const [busca, setBusca] = useState('');

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return clientes
      .filter((c) => !q || `${c.nome} ${c.telefone} ${c.email}`.toLowerCase().includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [clientes, busca]);

  const topo = (
      <View style={[g.conteudo, { marginBottom: 12 }]}>
        <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar por nome, telefone ou e-mail')} />
      </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: 12 }}>
      {!deitado && topo}
      <FlatList
        {...g.lista}
        data={lista}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={deitado ? <View style={g.sangria}>{topo}</View> : undefined}
        keyExtractor={(c) => c.id}
        contentContainerStyle={[{ paddingBottom: 100 }, g.conteudo]}
        renderItem={({ item }) => {
          const os = usaOrdens ? ordens.filter((o) => o.clienteId === item.id) : [];
          const compras = vendas.filter((v) => v.clienteId === item.id && v.status === 'concluida').length;
          const abertas = os.filter((o) => !['entregue', 'cancelado'].includes(o.status)).length;
          return (
            <View style={g.celula}>
            <Pressable
              onPress={() => router.push({ pathname: '/cliente/[id]', params: { id: item.id } })}
              style={({ pressed }) => [st.item, pressed && { opacity: 0.75 }]}
            >
              <View style={st.avatar}>
                <Text style={st.avatarTxt}>
                  {item.nome.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={st.nome}>{item.nome}</Text>
                <Text style={st.sub}>{item.telefone || item.email || tr('Sem contato')}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={st.n}>{compras === 1 ? tr('1 compra') : tr('{0} compras', compras)}</Text>
                {usaOrdens && <Text style={st.n}>{os.length}{tr(' OS')}</Text>}
                {abertas > 0 && <Text style={{ color: colors.primary, fontSize: 11 }}>{abertas}{tr(' aberta(s)')}</Text>}
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <Vazio icon="people-outline" texto={tr('Nenhum cliente cadastrado ainda.')}>
            {pode('clientes.editar') && <Botao label={tr('Cadastrar cliente')} icon="person-add" onPress={() => router.push('/cliente/novo')} />}
          </Vazio>
        }
      />
      {pode('clientes.editar') && <Fab icon="person-add" label={tr('Novo cliente (F4)')} onPress={() => router.push('/cliente/novo')} />}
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
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary + '20',
    borderWidth: 1,
    borderColor: colors.primary + '60',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTxt: { color: colors.primary, fontWeight: '800' },
  nome: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.textSec, fontSize: 13, marginTop: 2 },
  n: { color: colors.text, fontWeight: '700', fontSize: 13 },
}));
