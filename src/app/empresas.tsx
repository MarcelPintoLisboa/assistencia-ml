import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useObrigatorios } from '../components/Obrigatorios';
import { OpcaoOrdens } from '../components/OpcaoOrdens';
import { Botao, Busca, Campo, Card, Titulo } from '../components/ui';
import { excluirEmpresa, listarEmpresas, salvarEmpresa, useConta } from '../lib/conta';
import { definirUsaOrdens, lerUsaOrdens } from '../lib/nuvem';
import { useDados } from '../lib/store';
import { mensagemErro } from '../lib/supabase';
import type { Empresa } from '../lib/types';
import { colors, criarEstilos } from '../theme';
import { tr } from '../lib/idioma';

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

  // empresa nova começa sem ordem de serviço; quem cria (ou edita) decide
  const disponivel = useDados().loja.usaOrdens !== undefined;
  const [ordens, setOrdens] = useState<{ antes?: boolean; agora?: boolean }>({ antes: false, agora: false });
  const pedido = useRef(0);

  const obrigatorios = useObrigatorios({ nome: !nome.trim() && { nome: tr('Nome da empresa'), msg: tr('Informe o nome da empresa.') } });

  if (!ehAdminGeral) {
    return (
      <View style={st.centro}>
        <Ionicons name="lock-closed" size={40} color={colors.textSec} />
        <Text style={st.restrito}>{tr('Somente o administrador geral pode cadastrar empresas.')}</Text>
      </View>
    );
  }

  const limpar = () => {
    pedido.current++;
    setEditando(null);
    setNome('');
    setOrdens({ antes: false, agora: false });
  };

  const editar = (e: Empresa) => {
    // a empresa aberta tem tela completa (logo, documentos), que também guarda o nome
    if (e.id === dono) return router.push('/loja');
    obrigatorios.recomecar();
    setEditando(e.id);
    setNome(e.nome);
    if (disponivel) {
      const vez = ++pedido.current;
      setOrdens({}); // desabilitado até chegar o valor atual
      lerUsaOrdens(e.id).then(
        (v) => vez === pedido.current && setOrdens({ antes: v, agora: v }),
        (err) => vez === pedido.current && Alert.alert(tr('Não foi possível carregar'), mensagemErro(err)),
      );
    }
    rolagem.current?.scrollTo({ y: 0, animated: true });
  };

  const salvar = async () => {
    const limpo = nome.trim();
    if (salvando) return;
    if (!obrigatorios.conferir()) return;
    if (lista?.some((e) => e.id !== editando && e.nome.trim().toLowerCase() === limpo.toLowerCase())) {
      return Alert.alert(tr('Atenção'), tr('Já existe uma empresa chamada "{0}".', limpo));
    }
    setSalvando(true);
    try {
      const id = await salvarEmpresa(editando, limpo);
      const nova = !editando;
      if (disponivel && ordens.agora !== undefined && ordens.agora !== ordens.antes) {
        // a empresa já está gravada: se isto falhar, o próximo "Salvar" altera a mesma, sem criar outra
        setEditando(id);
        await definirUsaOrdens(id, ordens.agora).catch((e) => {
          carregar();
          throw e;
        });
      }
      limpar();
      obrigatorios.recomecar();
      carregar();
      recarregarConta(); // lista da troca de empresa
      if (nova) {
        Alert.alert(tr('Empresa criada'), tr('Agora libere o acesso do administrador da empresa "{0}".', limpo), [
          { text: tr('Depois'), style: 'cancel' },
          { text: tr('Liberar acesso'), onPress: () => router.push({ pathname: '/usuarios/novo', params: { empresa: id, admin: '1' } }) },
        ]);
      }
    } catch (e) {
      Alert.alert(tr('Não foi possível salvar'), mensagemErro(e));
    } finally {
      setSalvando(false);
    }
  };

  const excluir = (e: Empresa) =>
    Alert.alert(
      tr('Excluir empresa'),
      tr('Excluir "{0}"?{1} Os dados da empresa continuam guardados no banco, mas ela não aparece mais no app.', e.nome || e.donoEmail, e.usuarios ? tr(' {0} o acesso ao app.', e.usuarios === 1 ? tr('O usuário dela perde') : tr('Os {0} usuários dela perdem', e.usuarios)) : ''),
      [
        { text: tr('Cancelar'), style: 'cancel' },
        {
          text: tr('Excluir'),
          style: 'destructive',
          onPress: async () => {
            try {
              await excluirEmpresa(e.id);
              if (editando === e.id) {
                limpar();
                obrigatorios.recomecar();
              }
              carregar();
              recarregarConta();
            } catch (err) {
              Alert.alert(tr('Não foi possível excluir'), mensagemErro(err));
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
            label={`${editando ? tr('Editar empresa') : tr('Nova empresa')} *`}
            erro={obrigatorios.erro('nome')}
            value={nome}
            onChangeText={setNome}
            placeholder={tr('Ex.: Assistência Silva')}
            maxLength={80}
            returnKeyType="done"
            onSubmitEditing={salvar}
          />
          <View style={{ marginBottom: 16 }}>
            <OpcaoOrdens valor={ordens.agora} disponivel={disponivel} onChange={(v) => setOrdens((o) => ({ ...o, agora: v }))} />
          </View>
          <Botao
            label={salvando ? tr('Salvando…') : editando ? tr('Salvar alteração') : tr('Criar empresa')}
            icon={editando ? 'checkmark' : 'add'}
            onPress={salvar}
          />
          {!!editando && <Botao label={tr('Cancelar')} variante="secundario" onPress={() => { limpar(); obrigatorios.recomecar(); }} style={{ marginTop: 10 }} />}
        </Card>

        <Titulo>{tr('Empresas cadastradas')}</Titulo>
        {!!lista && lista.length > 5 && <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar empresa ou e-mail')} />}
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
                  accessibilityLabel={tr('Usuários de {0}', e.nome)}
                  style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>
                    {e.nome || tr('Empresa sem nome')}
                    {e.id === dono ? tr(' (aberta)') : ''}
                  </Text>
                  <Text style={{ color: colors.textSec, fontSize: 12 }} numberOfLines={1}>
                    {e.usuarios ? `${e.donoEmail ? `${e.donoEmail} · ` : ''}${e.usuarios} ${e.usuarios === 1 ? tr('usuário') : tr('usuários')}` : tr('Nenhum acesso liberado')}
                  </Text>
                </Pressable>
                <Pressable onPress={() => editar(e)} hitSlop={8} style={st.acao} accessibilityRole="button" accessibilityLabel={tr('Editar {0}', e.nome)}>
                  <Ionicons name="create-outline" size={20} color={colors.primary} />
                </Pressable>
                {e.id !== dono && (
                  <Pressable onPress={() => excluir(e)} hitSlop={8} style={st.acao} accessibilityRole="button" accessibilityLabel={tr('Excluir {0}', e.nome)}>
                    <Ionicons name="trash-outline" size={20} color={colors.critical} />
                  </Pressable>
                )}
              </View>
            ))}
          </Card>
        )}
        <Text style={st.nota}>{tr('Toque em uma empresa para ver e cadastrar os usuários dela.')}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = criarEstilos(() => ({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  restrito: { color: colors.textSec, textAlign: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  borda: { borderTopWidth: 1, borderTopColor: colors.border },
  acao: { padding: 4 },
  nota: { color: colors.textMuted, fontSize: 12, marginTop: 12, lineHeight: 18 },
}));
