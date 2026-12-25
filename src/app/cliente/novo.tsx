import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { CampoDocumento } from '../../components/CampoDocumento';
import { FaltaPreencher, useObrigatorios } from '../../components/Obrigatorios';
import { erroDocumento } from '../../lib/cpfCnpj';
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

  const obrigatorios = useObrigatorios({ nome: !nome.trim() && { nome: tr('Nome do cliente') }, documento: !!erroDocumento(documento, atual?.documento) && { nome: tr('CPF / CNPJ'), msg: erroDocumento(documento, atual?.documento) } });

  const salvar = async () => {
    if (!obrigatorios.conferir()) return;
    await salvarCliente({ id: atual?.id, nome: nome.trim(), telefone: telefone.trim(), email: email.trim(), endereco: endereco.trim(), documento: documento.trim(), notas: notas.trim() });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: atual ? tr('Editar cliente') : tr('Novo cliente') }} />
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Campo label={tr('Nome *')} value={nome} onChangeText={setNome} placeholder={tr('Nome completo')} autoFocus={!atual} erro={obrigatorios.erro('nome')} />
          <Campo label={tr('Telefone / WhatsApp')} value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" placeholder="(00) 00000-0000" />
          <Campo label={tr('E-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <CampoDocumento label={tr('CPF / CNPJ')} valor={documento} onChange={setDocumento} erro={obrigatorios.erro('documento')} />
          <Campo label={tr('Endereço')} value={endereco} onChangeText={setEndereco} placeholder={tr('Para visitas técnicas')} />
          <Campo label={tr('Observações')} value={notas} onChangeText={setNotas} multiline />
        </Card>
        <FaltaPreencher nomes={obrigatorios.nomes} />
        <Botao label={tr('Salvar cliente')} icon="checkmark" onPress={salvar} style={{ marginTop: 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
