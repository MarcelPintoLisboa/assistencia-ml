import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useObrigatorios } from '../../components/Obrigatorios';
import { Botao, Campo, Card, Rotulo, Titulo, toque } from '../../components/ui';
import { useDados } from '../../lib/store';
import { ICONES_TIPO } from '../../lib/tipos';
import type { TipoProduto } from '../../lib/types';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

/** Cadastro dos tipos de produto. Abre com a permissão de cadastrar; excluir é outra. */
export default function TiposDeProduto() {
  const { tipos, tiposDisponiveis, produtos, salvarTipo, removerTipo, pode } = useDados();
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const [editando, setEditando] = useState<string | undefined>();
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState<TipoProduto['icone']>(ICONES_TIPO[0]);

  const qtdPorTipo = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of produtos) if (!p.excluido) m.set(p.categoria, (m.get(p.categoria) ?? 0) + 1);
    return m;
  }, [produtos]);

  const obrigatorios = useObrigatorios({ nome: !nome.trim() && { nome: tr('Nome do tipo'), msg: tr('Informe o nome do tipo.') } });

  const limpar = () => {
    obrigatorios.recomecar();
    setEditando(undefined);
    setNome('');
    setIcone(ICONES_TIPO[0]);
  };

  const editar = (t: TipoProduto) => {
    setEditando(t.id);
    setNome(t.nome);
    setIcone(t.icone);
    rolagem.current?.scrollTo({ y: 0, animated: true });
  };

  const salvar = async () => {
    if (!obrigatorios.conferir()) return;
    try {
      await salvarTipo({ id: editando, nome, icone });
      limpar();
    } catch (e) {
      Alert.alert(tr('Atenção'), (e as Error).message);
    }
  };

  const excluir = (t: TipoProduto) =>
    Alert.alert(tr('Excluir tipo'), tr('Excluir o tipo "{0}"?', t.nome), [
      { text: tr('Cancelar'), style: 'cancel' },
      {
        text: tr('Excluir'),
        style: 'destructive',
        onPress: async () => {
          try {
            await removerTipo(t.id);
            if (editando === t.id) limpar();
          } catch (e) {
            Alert.alert(tr('Não foi possível excluir'), (e as Error).message);
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: tr('Tipos de produto') }} />
      <ScrollView ref={rolagem} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {tiposDisponiveis ? (
          <Card>
            <Campo
              label={`${editando ? tr('Alterar tipo') : tr('Novo tipo')} *`}
              erro={obrigatorios.erro('nome')}
              value={nome}
              onChangeText={setNome}
              placeholder={tr('Ex.: Celulares')}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={salvar}
            />
            <Rotulo>{tr('Ícone')}</Rotulo>
            <View style={st.icones}>
              {ICONES_TIPO.map((i) => (
                <Pressable
                  key={i}
                  onPress={() => {
                    toque();
                    setIcone(i);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={tr('Ícone {0}', i.replace('-outline', ''))}
                  accessibilityState={{ selected: i === icone }}
                  style={[st.icone, i === icone && { borderColor: colors.primary, backgroundColor: colors.primary + '26' }]}
                >
                  <Ionicons name={i} size={20} color={i === icone ? colors.primary : colors.textSec} />
                </Pressable>
              ))}
            </View>
            <Botao label={editando ? tr('Salvar alteração') : tr('Cadastrar tipo')} icon={editando ? 'checkmark' : 'add'} onPress={salvar} />
            {!!editando && <Botao label={tr('Cancelar')} variante="secundario" onPress={limpar} style={{ marginTop: 10 }} />}
          </Card>
        ) : (
          <Card>
            <Text style={{ color: colors.warning, lineHeight: 20 }}>
              {tr('O cadastro de tipos ainda não está ativo na base de dados. Rode no Supabase o script 20261223_tipos_de_produto.sql e abra o app de novo. Até lá, valem os tipos abaixo.')}
            </Text>
          </Card>
        )}

        <Titulo>{tr('Tipos cadastrados (')}{tipos.length})</Titulo>
        <Card style={{ paddingVertical: 4 }}>
          {tipos.map((t, i) => {
            const qtd = qtdPorTipo.get(t.id) ?? 0;
            return (
              <View key={t.id} style={[st.linha, i > 0 && st.borda]}>
                <Ionicons name={t.icone} size={20} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{t.nome}</Text>
                  <Text style={{ color: colors.textSec, fontSize: 12 }}>{qtd === 1 ? tr('1 produto') : tr('{0} produtos', qtd)}</Text>
                </View>
                {tiposDisponiveis && (
                  <Pressable onPress={() => editar(t)} hitSlop={8} style={st.acao} accessibilityLabel={tr('Editar {0}', t.nome)}>
                    <Ionicons name="create-outline" size={20} color={colors.primary} />
                  </Pressable>
                )}
                {tiposDisponiveis && pode('tipos.excluir') && (
                  <Pressable onPress={() => excluir(t)} hitSlop={8} style={st.acao} accessibilityLabel={tr('Excluir {0}', t.nome)}>
                    <Ionicons name="trash-outline" size={20} color={colors.critical} />
                  </Pressable>
                )}
              </View>
            );
          })}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = criarEstilos(() => ({
  icones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  icone: {
    width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  borda: { borderTopWidth: 1, borderTopColor: colors.border },
  acao: { padding: 4 },
}));
