import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from 'react-native';
import { SemAcesso } from '../../components/ComAcesso';
import { AvisoNiveis } from '../../components/Niveis';
import { FaltaPreencher, useObrigatorios } from '../../components/Obrigatorios';
import { Botao, Campo, Card, Rotulo, Titulo } from '../../components/ui';
import { alternarPermissao, AREAS, MODELOS_DE_NIVEL, NIVEL_PADRAO, type Nivel, type Permissao, PERMISSOES_PADRAO } from '../../lib/acessos';
import { excluirNivel, listarNiveis, salvarNivel, useConta } from '../../lib/conta';
import { uid } from '../../lib/format';
import { tr } from '../../lib/idioma';
import { useDados } from '../../lib/store';
import { mensagemErro } from '../../lib/supabase';
import { colors } from '../../theme';

/** Cria ou altera um nível de acesso: nome e o que ele pode fazer, ação por ação. */
export default function EditarNivel() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { ehAdmin, dono } = useConta();
  const { loja } = useDados();
  const [niveis, setNiveis] = useState<Nivel[] | null | undefined>();
  const [nome, setNome] = useState('');
  const [permissoes, setPermissoes] = useState<Permissao[]>([]);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const padrao = id === NIVEL_PADRAO;

  useEffect(() => {
    if (!ehAdmin || !dono) return;
    listarNiveis()
      .then((l) => {
        const n = l?.find((x) => x.empresa === dono && x.id === id);
        if (id && id !== NIVEL_PADRAO && l && !n) return setErro(tr('Nível de acesso não encontrado.'));
        setNome(n?.nome ?? (id ? tr('Usuário') : ''));
        setPermissoes(n?.permissoes ?? (id ? PERMISSOES_PADRAO : []));
        setNiveis(l);
      })
      .catch((e) => setErro(mensagemErro(e)));
  }, [id, dono, ehAdmin]);

  const obrigatorios = useObrigatorios({ nome: !padrao && !nome.trim() && { nome: tr('Nome do nível') } });

  if (!ehAdmin || !dono) return <SemAcesso texto={tr('Somente o administrador pode alterar os níveis de acesso.')} />;
  if (niveis === undefined) {
    return erro ? <Text style={{ color: colors.warning, padding: 24, textAlign: 'center' }}>{erro}</Text> : <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />;
  }
  if (!niveis) return <View style={{ padding: 16 }}><AvisoNiveis /></View>;

  const fazer = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try {
      await fn();
      router.back();
    } catch (e) {
      Alert.alert(tr('Não foi possível salvar'), mensagemErro(e));
    } finally {
      setOcupado(false);
    }
  };
  const salvar = () => {
    if (!obrigatorios.conferir()) return;
    fazer(() => salvarNivel({ id: id ?? uid(), empresa: dono, nome: padrao ? 'Usuário' : nome.trim(), permissoes }));
  };
  const excluir = () =>
    Alert.alert(tr('Excluir nível'), tr('Excluir o nível "{0}"?', nome), [
      { text: tr('Cancelar'), style: 'cancel' },
      { text: tr('Excluir'), style: 'destructive', onPress: () => fazer(() => excluirNivel(dono, id!)) },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: padrao ? tr('Usuário (padrão)') : id ? tr('Editar nível') : tr('Novo nível') }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {padrao ? (
          <Text style={{ color: colors.textSec, lineHeight: 20 }}>{tr('Vale para todos os usuários sem um nível próprio.')}</Text>
        ) : (
          <Card>
            <Campo label={tr('Nome do nível *')} value={nome} onChangeText={setNome} placeholder={tr('Ex.: Vendedor')} maxLength={40} erro={obrigatorios.erro('nome')} />
            {!id && (
              <>
                <Rotulo>{tr('Começar com um modelo (opcional)')}</Rotulo>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {MODELOS_DE_NIVEL.map((m) => (
                    <Botao
                      key={m.nome}
                      label={tr(m.nome)}
                      variante="secundario"
                      onPress={() => {
                        setNome(tr(m.nome));
                        setPermissoes(m.permissoes);
                      }}
                    />
                  ))}
                </View>
              </>
            )}
          </Card>
        )}

        {AREAS.filter((a) => a.id !== 'ordens' || loja.usaOrdens !== false).map((area) => (
          <View key={area.id}>
            <Titulo>{tr(area.nome)}</Titulo>
            <Card style={{ paddingVertical: 4 }}>
              {area.acoes.map((acao, i) => {
                const pode = permissoes.includes(acao.id);
                const desc = 'desc' in acao ? acao.desc : '';
                return (
                  <View key={acao.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                    <Ionicons name={i ? (pode ? 'checkmark-circle' : 'close-circle-outline') : area.icone} size={20} color={pode ? colors.primary : colors.textMuted} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 15, fontWeight: i ? '500' : '700' }}>{tr(acao.nome)}</Text>
                      {!!desc && <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr(desc)}</Text>}
                    </View>
                    <Switch
                      value={pode}
                      onValueChange={(v) => setPermissoes((l) => alternarPermissao(l, acao.id, v))}
                      accessibilityLabel={tr(acao.nome)}
                      trackColor={{ true: colors.primaryDim, false: colors.border }}
                      thumbColor={pode ? colors.primary : colors.textMuted}
                    />
                  </View>
                );
              })}
            </Card>
          </View>
        ))}

        <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 12 }}>
          {tr('Impostos, dados da empresa, usuários e níveis são sempre só do administrador. Quem está com o app aberto vê a mudança quando abrir de novo.')}
        </Text>
        <FaltaPreencher nomes={obrigatorios.nomes} />
        {ocupado ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : (
          <>
            <Botao label={tr('Salvar nível')} icon="checkmark" onPress={salvar} style={{ marginTop: 20 }} />
            {!!id && !padrao && <Botao label={tr('Excluir nível')} variante="perigo" icon="trash-outline" onPress={excluir} style={{ marginTop: 10 }} />}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
