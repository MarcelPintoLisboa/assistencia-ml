import { Ionicons } from '@expo/vector-icons';
import { type ComponentRef, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SemAcesso } from '../components/ComAcesso';
import { useObrigatorios } from '../components/Obrigatorios';
import { Botao, Campo, Card, Chips, Rotulo, Titulo } from '../components/ui';
import { tr } from '../lib/idioma';
import { ESFERAS, fmtPercentual, lerPercentual, somaPercentuais, SUGESTOES } from '../lib/impostos';
import { useDados } from '../lib/store';
import { nomeComparavel } from '../lib/tipos';
import type { EsferaImposto, Imposto } from '../lib/types';
import { colors } from '../theme';

/** Cadastro dos impostos estaduais e federais que a venda separa do total. Só o administrador. */
export default function Impostos() {
  const { impostos, impostosDisponiveis, salvarImposto, removerImposto, ehAdmin } = useDados();
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const [editando, setEditando] = useState<string | undefined>();
  const [nome, setNome] = useState('');
  const [esfera, setEsfera] = useState<EsferaImposto>('estadual');
  const [percentual, setPercentual] = useState('');

  const pct = lerPercentual(percentual);
  const obrigatorios = useObrigatorios({
    nome: !nome.trim() && { nome: tr('Nome do imposto') },
    percentual: !(pct > 0 && pct < 100) && { nome: tr('Porcentagem'), msg: tr('Informe uma porcentagem maior que 0 e menor que 100. Ex.: 7,6') },
  });

  if (!ehAdmin) return <SemAcesso texto={tr('Somente o administrador pode cadastrar impostos.')} />;
  if (!impostosDisponiveis) {
    return (
      <View style={{ padding: 16 }}>
        <Card>
          <Text style={{ color: colors.warning, lineHeight: 20 }}>
            {tr('O cadastro de impostos ainda não está ativo na base de dados. Rode no Supabase o script 20261229_impostos.sql e abra o app de novo.')}
          </Text>
        </Card>
      </View>
    );
  }

  const limpar = () => {
    obrigatorios.recomecar();
    setEditando(undefined);
    setNome('');
    setEsfera('estadual');
    setPercentual('');
  };
  const editar = (i: Imposto) => {
    setEditando(i.id);
    setNome(i.nome);
    setEsfera(i.esfera);
    setPercentual(fmtPercentual(i.percentual).replace('%', ''));
    rolagem.current?.scrollTo({ y: 0, animated: true });
  };
  const salvar = async () => {
    if (!obrigatorios.conferir()) return;
    try {
      await salvarImposto({ id: editando, nome: nome.trim(), esfera, percentual: pct });
      limpar();
    } catch (e) {
      Alert.alert(tr('Atenção'), (e as Error).message);
    }
  };
  const excluir = (i: Imposto) =>
    Alert.alert(tr('Excluir imposto'), tr('Excluir "{0}"? As vendas já feitas não mudam.', i.nome), [
      { text: tr('Cancelar'), style: 'cancel' },
      {
        text: tr('Excluir'),
        style: 'destructive',
        onPress: async () => {
          try {
            await removerImposto(i.id);
            if (editando === i.id) limpar();
          } catch (e) {
            Alert.alert(tr('Não foi possível excluir'), (e as Error).message);
          }
        },
      },
    ]);

  const sugestoes = editando ? [] : SUGESTOES.filter((s) => !impostos.some((i) => nomeComparavel(i.nome) === nomeComparavel(s.nome)));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={rolagem} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.textSec, lineHeight: 20, marginBottom: 12 }}>
          {tr('A venda separa do total a porcentagem de cada imposto. O valor cobrado do cliente não muda. Confirme as porcentagens com o seu contador.')}
        </Text>
        <Card>
          {sugestoes.length > 0 && (
            <>
              <Rotulo>{tr('Preencher com')}</Rotulo>
              <Chips
                opcoes={sugestoes.map((s) => ({ value: s.nome, label: s.nome }))}
                valor={nome}
                onChange={(n) => {
                  setNome(n);
                  setEsfera(sugestoes.find((s) => s.nome === n)!.esfera);
                }}
              />
            </>
          )}
          <Campo label={`${editando ? tr('Alterar imposto') : tr('Novo imposto')} *`} value={nome} onChangeText={setNome} placeholder={tr('Ex.: ICMS')} maxLength={40} erro={obrigatorios.erro('nome')} />
          <Rotulo>{tr('Esfera')}</Rotulo>
          <Chips opcoes={ESFERAS} valor={esfera} onChange={setEsfera} />
          <Campo label={tr('Porcentagem (%) *')} value={percentual} onChangeText={setPercentual} keyboardType="decimal-pad" placeholder="0,00" erro={obrigatorios.erro('percentual')} />
          <Botao label={editando ? tr('Salvar alteração') : tr('Cadastrar imposto')} icon={editando ? 'checkmark' : 'add'} onPress={salvar} />
          {!!editando && <Botao label={tr('Cancelar')} variante="secundario" onPress={limpar} style={{ marginTop: 10 }} />}
        </Card>

        {ESFERAS.map((e) => {
          const lista = impostos.filter((i) => i.esfera === e.value).sort((a, b) => a.nome.localeCompare(b.nome));
          return (
            <View key={e.value}>
              <Titulo>{tr(e.plural)}</Titulo>
              <Card style={{ paddingVertical: 4 }}>
                {!lista.length && <Text style={{ color: colors.textSec, paddingVertical: 10 }}>{tr('Nenhum imposto cadastrado.')}</Text>}
                {lista.map((i, n) => (
                  <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: n ? 1 : 0, borderTopColor: colors.border }}>
                    <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', flex: 1 }}>{i.nome}</Text>
                    <Text style={{ color: colors.text, fontWeight: '800' }}>{fmtPercentual(i.percentual)}</Text>
                    <Pressable onPress={() => editar(i)} hitSlop={8} style={{ padding: 4 }} accessibilityLabel={tr('Editar {0}', i.nome)}>
                      <Ionicons name="create-outline" size={20} color={colors.primary} />
                    </Pressable>
                    <Pressable onPress={() => excluir(i)} hitSlop={8} style={{ padding: 4 }} accessibilityLabel={tr('Excluir {0}', i.nome)}>
                      <Ionicons name="trash-outline" size={20} color={colors.critical} />
                    </Pressable>
                  </View>
                ))}
              </Card>
            </View>
          );
        })}
        {impostos.length > 0 && (
          <Text style={{ color: colors.textSec, marginTop: 14, textAlign: 'right' }}>
            {tr('Total: ')}<Text style={{ color: colors.text, fontWeight: '800' }}>{fmtPercentual(somaPercentuais(impostos))}</Text>
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
