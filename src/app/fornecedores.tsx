import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Botao, Busca, Card, Fab, Vazio } from '../components/ui';
import { useDeitado, useGrade } from '../lib/desktop';
import { useDados } from '../lib/store';
import { nomeComparavel } from '../lib/tipos';
import { colors, criarEstilos, radius } from '../theme';
import { tr } from '../lib/idioma';

/** Cadastro de fornecedores. O que cada pessoa pode fazer depende do nível de acesso. */
export default function Fornecedores() {
  const { fornecedores, fornecedoresDisponiveis, produtos, pode } = useDados();
  const g = useGrade();
  const deitado = useDeitado();
  const [busca, setBusca] = useState('');

  const lista = useMemo(() => {
    const q = nomeComparavel(busca);
    return fornecedores
      .filter((f) => !q || nomeComparavel(`${f.nome} ${f.contato} ${f.telefone} ${f.email} ${f.documento}`).includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [fornecedores, busca]);

  const qtdPorFornecedor = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of produtos) if (!p.excluido && p.fornecedorId) m.set(p.fornecedorId, (m.get(p.fornecedorId) ?? 0) + 1);
    return m;
  }, [produtos]);

  if (!fornecedoresDisponiveis) {
    return (
      <View style={{ padding: 16 }}>
        <Card>
          <Text style={{ color: colors.warning, lineHeight: 20 }}>
            {tr('O cadastro de fornecedores ainda não está ativo na base de dados. Rode no Supabase o script 20261227_fornecedores.sql e abra o app de novo.')}
          </Text>
        </Card>
      </View>
    );
  }

  const novo = () => router.push('/fornecedor/editar');
  const topo = (
    <View style={[g.conteudo, { marginBottom: 12 }]}>
      <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar por nome, contato, telefone ou CNPJ')} />
    </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: 12 }}>
      {!deitado && topo}
      <FlatList
        {...g.lista}
        data={lista}
        extraData={qtdPorFornecedor}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={deitado ? <View style={g.sangria}>{topo}</View> : undefined}
        keyExtractor={(f) => f.id}
        contentContainerStyle={[{ paddingBottom: 100 }, g.conteudo]}
        renderItem={({ item: f }) => {
          const qtd = qtdPorFornecedor.get(f.id) ?? 0;
          return (
            <View style={g.celula}>
              <Pressable
                onPress={() => router.push({ pathname: '/fornecedor/editar', params: { id: f.id } })}
                accessibilityRole="button"
                style={({ pressed }) => [st.item, pressed && { opacity: 0.75 }]}
              >
                <View style={st.icone}>
                  {f.foto ? (
                    <Image source={{ uri: f.foto }} style={{ width: 40, height: 40, backgroundColor: '#fff' }} contentFit="cover" />
                  ) : (
                    <Ionicons name="business-outline" size={20} color={colors.primary} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={st.nome}>{f.nome}</Text>
                  <Text style={st.sub}>{[f.contato, f.telefone || f.email].filter(Boolean).join(' · ') || tr('Sem contato')}</Text>
                </View>
                <Text style={st.n}>{qtd === 1 ? tr('1 produto') : tr('{0} produtos', qtd)}</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          fornecedores.length ? (
            <Vazio icon="search-outline" texto={tr('Nenhum fornecedor encontrado.')} />
          ) : (
            <Vazio icon="business-outline" texto={tr('Nenhum fornecedor cadastrado ainda.')}>
              {pode('fornecedores.editar') && <Botao label={tr('Cadastrar fornecedor')} icon="add" onPress={novo} />}
            </Vazio>
          )
        }
      />
      {pode('fornecedores.editar') && <Fab icon="add" label={tr('Novo fornecedor')} onPress={novo} />}
    </View>
  );
}

const st = criarEstilos(() => ({
  item: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10, backgroundColor: colors.card,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
  icone: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  nome: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.textSec, fontSize: 13, marginTop: 2 },
  n: { color: colors.textSec, fontSize: 12 },
}));
