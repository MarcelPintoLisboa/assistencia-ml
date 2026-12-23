import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Botao, Campo, Card } from '../../components/ui';
import { useDados } from '../../lib/store';
import { tr } from '../../lib/idioma';

export default function NovoCliente() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { clientes, salvarCliente } = useDados();
  const atual = id ? clientes.find((c) => c.id === id) : undefined;
  const [nome, setNome] = useState(atual?.nome ?? '');
  const [telefone, setTelefone] = useState(atual?.telefone ?? '');
  const [email, setEmail] = useState(atual?.email ?? '');
  const [endereco, setEndereco] = useState(atual?.endereco ?? '');
  const [documento, setDocumento] = useState(atual?.documento ?? '');
  const [notas, setNotas] = useState(atual?.notas ?? '');

  const salvar = async () => {
    if (!nome.trim()) {
      if (Platform.OS === 'web') globalThis.alert?.(tr('Informe o nome do cliente.'));
      else Alert.alert(tr('Atenção'), tr('Informe o nome do cliente.'));
      return;
    }
    await salvarCliente({ id: atual?.id, nome: nome.trim(), telefone: telefone.trim(), email: email.trim(), endereco: endereco.trim(), documento: documento.trim(), notas: notas.trim() });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: atual ? tr('Editar cliente') : tr('Novo cliente') }} />
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Campo label={tr('Nome *')} value={nome} onChangeText={setNome} placeholder={tr('Nome completo')} autoFocus={!atual} />
          <Campo label={tr('Telefone / WhatsApp')} value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" placeholder="(00) 00000-0000" />
          <Campo label={tr('E-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <Campo label={tr('CPF / CNPJ / RG')} value={documento} onChangeText={setDocumento} keyboardType="numbers-and-punctuation" placeholder={tr('Sai nas fichas e no orçamento')} />
          <Campo label={tr('Endereço')} value={endereco} onChangeText={setEndereco} placeholder={tr('Para visitas técnicas')} />
          <Campo label={tr('Observações')} value={notas} onChangeText={setNotas} multiline />
        </Card>
        <Botao label={tr('Salvar cliente')} icon="checkmark" onPress={salvar} style={{ marginTop: 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
