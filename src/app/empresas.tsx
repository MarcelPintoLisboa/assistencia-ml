import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Botao, Busca, Campo, Card, Titulo } from '../components/ui';
import { excluirEmpresa, listarEmpresas, salvarEmpresa, useConta } from '../lib/conta';
import { mensagemErro } from '../lib/supabase';
import type { Empresa } from '../lib/types';
import { colors } from '../theme';

/** Cadastro de empresas (só o administrador geral): criar, editar e excluir. Tocar na empresa abre os usuários dela. */
export default function Empresas() {
  const { ehAdminGeral, dono, recarregarConta } = useConta();
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const [lista, setLista] = useState<Empresa[] | null>(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(() => {
    if (!ehAdminGeral) return;
    listarEmpresas()
      .then((l) => {
        setLista(l);
        setErro('');
      })
      .catch((e) => setErro(mensagemErro(e)));
  }, [ehAdminGeral]);

  useFocusEffect(carregar);

  if (!ehAdminGeral) {
    return (
      <View style={st.centro}>
        <Ionicons name="lock-closed" size={40} color={colors.textSec} />
        <Text style={st.restrito}>Somente o administrador geral pode cadastrar empresas.</Text>
      </View>
    );
  }

  const limpar = () => {
    setEditando(null);
    setNome('');
  };

  const editar = (e: Empresa) => {
    // a empresa aberta tem tela completa (logo, documentos), que também guarda o nome
    if (e.id === dono) return router.push('/loja');
    setEditando(e.id);
    setNome(e.nome);
    rolagem.current?.scrollTo({ y: 0, animated: true });
  };

  const salvar = async () => {
    const limpo = nome.trim();
    if (salvando) return;
    if (!limpo) return Alert.alert('Atenção', 'Informe o nome da empresa.');
    if (lista?.some((e) => e.id !== editando && e.nome.trim().toLowerCase() === limpo.toLowerCase())) {
      return Alert.alert('Atenção', `Já existe uma empresa chamada "${limpo}".`);
    }
    setSalvando(true);
    try {
      const id = await salvarEmpresa(editando, limpo);
      const nova = !editando;
      limpar();
      carregar();
      recarregarConta(); // lista da troca de empresa
      if (nova) {
        Alert.alert('Empresa criada', `Agora libere o acesso do administrador da empresa "${limpo}".`, [
          { text: 'Depois', style: 'cancel' },
          { text: 'Liberar acesso', onPress: () => router.push({ pathname: '/usuarios/novo', params: { empresa: id, admin: '1' } }) },
        ]);
      }
    } catch (e) {
      Alert.alert('Não foi possível salvar', mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };

  const excluir = (e: Empresa) =>
    Alert.alert(
      'Excluir empresa',
      `Excluir "${e.nome || e.donoEmail}"?${
        e.usuarios ? ` ${e.usuarios === 1 ? 'O usuário dela perde' : `Os ${e.usuarios} usuários dela perdem`} o acesso ao app.` : ''
      } Os dados da empresa continuam guardados no banco, mas ela não aparece mais no app.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await excluirEmpresa(e.id);
              if (editando === e.id) limpar();
              carregar();
              recarregarConta();
            } catch (err) {
              Alert.alert('Não foi possível excluir', mensagemErro(err));
            }
          },
        },
      ],
    );

  const termo = busca.trim().toLowerCase();
  const filtradas = (lista ?? []).filter(
    (e) => !termo || e.nome.toLowerCase().includes(termo) || e.donoEmail.toLowerCase().includes(termo),
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={rolagem} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Campo
            label={editando ? 'Editar empresa' : 'Nova empresa'}
            value={nome}
            onChangeText={setNome}
            placeholder="Ex.: Assistência Silva"
            maxLength={80}
            returnKeyType="done"
            onSubmitEditing={salvar}
          />
          <Botao
            label={salvando ? 'Salvando…' : editando ? 'Salvar alteração' : 'Criar empresa'}
            icon={editando ? 'checkmark' : 'add'}
            onPress={salvar}
          />
          {!!editando && <Botao label="Cancelar" variante="secundario" onPress={limpar} style={{ marginTop: 10 }} />}
        </Card>

        <Titulo>Empresas cadastradas</Titulo>
        {!!lista && lista.length > 5 && <Busca value={busca} onChangeText={setBusca} placeholder="Buscar empresa ou e-mail" />}
        {!!erro && (
          <Card style={{ borderColor: colors.warning }}>
            <Text style={{ color: colors.warning, lineHeight: 20 }}>{erro}</Text>
          </Card>
        )}
        {!erro && lista === null && <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />}
        {filtradas.length > 0 && (
          <Card style={{ paddingVertical: 4 }}>
            {filtradas.map((e, k) => (
              <View key={e.id} style={[st.linha, k > 0 && st.borda]}>
                <Ionicons name="business" size={20} color={colors.primary} />
                <Pressable
                  onPress={() => router.push({ pathname: '/usuarios', params: { empresa: e.id, nome: e.nome || e.donoEmail } })}
                  accessibilityRole="button"
                  accessibilityLabel={`Usuários de ${e.nome}`}
                  style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>
                    {e.nome || 'Empresa sem nome'}
                    {e.id === dono ? ' (aberta)' : ''}
                  </Text>
                  <Text style={{ color: colors.textSec, fontSize: 12 }} numberOfLines={1}>
                    {e.usuarios ? `${e.donoEmail ? `${e.donoEmail} · ` : ''}${e.usuarios} ${e.usuarios === 1 ? 'usuário' : 'usuários'}` : 'Nenhum acesso liberado'}
                  </Text>
                </Pressable>
                <Pressable onPress={() => editar(e)} hitSlop={8} style={st.acao} accessibilityRole="button" accessibilityLabel={`Editar ${e.nome}`}>
                  <Ionicons name="create-outline" size={20} color={colors.primary} />
                </Pressable>
                {e.id !== dono && (
                  <Pressable onPress={() => excluir(e)} hitSlop={8} style={st.acao} accessibilityRole="button" accessibilityLabel={`Excluir ${e.nome}`}>
                    <Ionicons name="trash-outline" size={20} color={colors.critical} />
                  </Pressable>
                )}
              </View>
            ))}
          </Card>
        )}
        <Text style={st.nota}>Toque em uma empresa para ver e cadastrar os usuários dela.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  restrito: { color: colors.textSec, textAlign: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  borda: { borderTopWidth: 1, borderTopColor: colors.border },
  acao: { padding: 4 },
  nota: { color: colors.textMuted, fontSize: 12, marginTop: 12, lineHeight: 18 },
});
