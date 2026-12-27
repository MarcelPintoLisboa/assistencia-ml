import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { CampoDocumento } from '../../components/CampoDocumento';
import { FaltaPreencher, useObrigatorios } from '../../components/Obrigatorios';
import { erroDocumento } from '../../lib/cpfCnpj';
import { Botao, Campo, Card, Rotulo } from '../../components/ui';
import { linkWhatsapp } from '../../lib/contato';
import { escolherImagem } from '../../lib/imagens';
import { useDados } from '../../lib/store';
import { tr } from '../../lib/idioma';

export default function EditarFornecedor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { fornecedor, salvarFornecedor, removerFornecedor, pode } = useDados();
  const atual = fornecedor(id);
  const edita = pode('fornecedores.editar');
  const soVer = edita ? undefined : ({ pointerEvents: 'none' } as const);
  const [nome, setNome] = useState(atual?.nome ?? '');
  const [contato, setContato] = useState(atual?.contato ?? '');
  const [telefone, setTelefone] = useState(atual?.telefone ?? '');
  const [email, setEmail] = useState(atual?.email ?? '');
  const [documento, setDocumento] = useState(atual?.documento ?? '');
  const [endereco, setEndereco] = useState(atual?.endereco ?? '');
  const [notas, setNotas] = useState(atual?.notas ?? '');

  // undefined = não mexeu na foto (a do cadastro pode ainda estar chegando)
  const [fotoNova, setFoto] = useState<string | null | undefined>(undefined);
  const foto = fotoNova === undefined ? (atual?.foto ?? null) : fotoNova;

  const pegarFoto = async () => {
    try {
      const img = await escolherImagem(800);
      if (img) setFoto(img);
    } catch {
      Alert.alert(tr('Ops'), tr('Não foi possível abrir a galeria.'));
    }
  };

  const obrigatorios = useObrigatorios({ nome: !nome.trim() && { nome: tr('Nome do fornecedor') }, documento: !!erroDocumento(documento, atual?.documento) && { nome: tr('CPF / CNPJ'), msg: erroDocumento(documento, atual?.documento) } });
  const whatsapp = linkWhatsapp(telefone);

  const salvar = async () => {
    if (!obrigatorios.conferir()) return;
    try {
      await salvarFornecedor({
        id: atual?.id, nome: nome.trim(), contato: contato.trim(), telefone: telefone.trim(), email: email.trim(),
        documento: documento.trim(), endereco: endereco.trim(), notas: notas.trim(),
        ...(fotoNova !== undefined ? { foto: fotoNova } : {}),
      });
      router.back();
    } catch (e) {
      Alert.alert(tr('Atenção'), (e as Error).message);
    }
  };

  const excluir = () =>
    Alert.alert(tr('Excluir fornecedor'), tr('Excluir o fornecedor "{0}"?', atual!.nome), [
      { text: tr('Cancelar'), style: 'cancel' },
      {
        text: tr('Excluir'),
        style: 'destructive',
        onPress: async () => {
          try {
            await removerFornecedor(atual!.id);
            router.back();
          } catch (e) {
            Alert.alert(tr('Não foi possível excluir'), (e as Error).message);
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: atual ? (edita ? tr('Editar fornecedor') : tr('Fornecedor')) : tr('Novo fornecedor') }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card>
          <View style={soVer}>
          <Rotulo>{tr('Foto da empresa (opcional)')}</Rotulo>
          {!edita ? (
            !!foto && <Image source={{ uri: foto }} style={{ width: 96, height: 96, borderRadius: 12, backgroundColor: '#fff', marginBottom: 14 }} contentFit="contain" />
          ) : foto ? (
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 14 }}>
              <Image source={{ uri: foto }} style={{ width: 96, height: 96, borderRadius: 12, backgroundColor: '#fff' }} contentFit="contain" />
              <View style={{ flex: 1, gap: 8 }}>
                <Botao label={tr('Trocar foto')} variante="secundario" icon="image-outline" onPress={pegarFoto} />
                <Botao label={tr('Remover')} variante="perigo" icon="trash-outline" onPress={() => setFoto(null)} />
              </View>
            </View>
          ) : (
            <Botao label={tr('Adicionar foto')} variante="secundario" icon="camera-outline" onPress={pegarFoto} style={{ marginBottom: 14 }} />
          )}
          <Campo label={tr('Nome *')} value={nome} onChangeText={setNome} placeholder={tr('Empresa ou pessoa')} autoFocus={!atual} erro={obrigatorios.erro('nome')} />
          <Campo label={tr('Pessoa de contato')} value={contato} onChangeText={setContato} placeholder={tr('Vendedor ou representante')} />
          <Campo label={tr('Telefone / WhatsApp')} value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" placeholder="(00) 00000-0000" />
          </View>
          {!!atual && !!telefone.trim() && (
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              <Botao label={tr('Ligar')} variante="secundario" icon="call" onPress={() => Linking.openURL(`tel:${telefone.replace(/[^\d+]/g, '')}`)} style={{ flex: 1 }} />
              {!!whatsapp && <Botao label="WhatsApp" variante="secundario" icon="logo-whatsapp" onPress={() => Linking.openURL(whatsapp)} style={{ flex: 1 }} />}
            </View>
          )}
          <View style={soVer}>
          <Campo label={tr('E-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <CampoDocumento label={tr('CPF / CNPJ')} valor={documento} onChange={setDocumento} erro={obrigatorios.erro('documento')} />
          <Campo label={tr('Endereço')} value={endereco} onChangeText={setEndereco} />
          <Campo label={tr('Observações')} value={notas} onChangeText={setNotas} multiline placeholder={tr('Prazo de entrega, forma de pagamento…')} />
          </View>
        </Card>
        <FaltaPreencher nomes={obrigatorios.nomes} />
        {edita && <Botao label={tr('Salvar fornecedor')} icon="checkmark" onPress={salvar} style={{ marginTop: 20 }} />}
        {!!atual && pode('fornecedores.excluir') && <Botao label={tr('Excluir fornecedor')} variante="perigo" icon="trash-outline" onPress={excluir} style={{ marginTop: 10 }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
