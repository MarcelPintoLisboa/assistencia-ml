import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { OrdemItem, VendaItem } from '../../components/Itens';
import { Botao, Card, Linha, Titulo, Vazio } from '../../components/ui';
import { fmtData, fmtMoeda } from '../../lib/format';
import { useDados } from '../../lib/store';
import { colors } from '../../theme';
import { tr } from '../../lib/idioma';

export default function DetalheCliente() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { cliente, ordens, vendas, removerCliente, usaOrdens, pode } = useDados();
  const c = cliente(id);
  if (!c) return <Vazio icon="help-circle-outline" texto={tr('Cliente não encontrado.')} />;

  const os = ordens.filter((o) => o.clienteId === c.id).sort((a, b) => b.dataEntrada.localeCompare(a.dataEntrada));
  const compras = vendas.filter((v) => v.clienteId === c.id).sort((a, b) => b.data.localeCompare(a.data));
  const concluidas = compras.filter((v) => v.status === 'concluida');
  const total =
    concluidas.reduce((t, v) => t + v.total, 0) +
    (usaOrdens ? os.filter((o) => o.status === 'entregue').reduce((t, o) => t + (o.valorFinal || o.valorOrcamento), 0) : 0);

  const excluir = () => {
    if (os.length) {
      const msg = tr('Este cliente possui ordens de serviço vinculadas. Exclua as OS antes.');
      return Platform.OS === 'web' ? globalThis.alert?.(msg) : Alert.alert(tr('Não é possível excluir'), msg);
    }
    const fazer = async () => {
      await removerCliente(c.id);
      router.back();
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(tr('Excluir este cliente?'))) fazer();
    } else {
      Alert.alert(tr('Excluir cliente'), tr('Deseja excluir este cliente?'), [
        { text: tr('Cancelar'), style: 'cancel' },
        { text: tr('Excluir'), style: 'destructive', onPress: fazer },
      ]);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: c.nome,
          headerRight: () => pode('clientes.editar') && (
            <Pressable onPress={() => router.push({ pathname: '/cliente/novo', params: { id: c.id } })} hitSlop={10}>
              <Ionicons name="create-outline" size={24} color={colors.primary} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Card>
          <Linha icon="call-outline" label={tr('Telefone')} valor={c.telefone} />
          <Linha icon="mail-outline" label={tr('E-mail')} valor={c.email} />
          <Linha icon="card-outline" label={tr('CPF / CNPJ')} valor={c.documento ?? ''} />
          <Linha icon="location-outline" label={tr('Endereço')} valor={c.endereco} />
          <Linha icon="document-text-outline" label={tr('Observações')} valor={c.notas} />
          <Linha icon="calendar-outline" label={tr('Cliente desde')} valor={fmtData(c.criadoEm)} />
          {!!c.telefone && (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Botao label={tr('Ligar')} variante="secundario" icon="call" onPress={() => Linking.openURL(`tel:${c.telefone.replace(/\D/g, '')}`)} style={{ flex: 1 }} />
              <Botao
                label="WhatsApp"
                variante="secundario"
                icon="logo-whatsapp"
                onPress={() => {
                  const n = c.telefone.replace(/\D/g, '');
                  Linking.openURL(`https://wa.me/${n.length <= 11 ? '55' + n : n}`);
                }}
                style={{ flex: 1 }}
              />
            </View>
          )}
        </Card>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Card style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: colors.primary, fontSize: 22, fontWeight: '800' }}>{concluidas.length}</Text>
            <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr('Compras')}</Text>
          </Card>
          {usaOrdens && (
            <Card style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ color: colors.primary, fontSize: 22, fontWeight: '800' }}>{os.length}</Text>
              <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr('Atendimentos')}</Text>
            </Card>
          )}
          <Card style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: colors.primary, fontSize: 18, fontWeight: '800' }}>{fmtMoeda(total)}</Text>
            <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr('Total gasto')}</Text>
          </Card>
        </View>

        {pode('vendas.ver') && <Titulo>{tr('Compras')}</Titulo>}
        {!pode('vendas.ver') ? null : compras.length === 0 ? (
          <Card>
            <Text style={{ color: colors.textSec }}>{tr('Nenhuma compra deste cliente.')}</Text>
          </Card>
        ) : (
          compras.map((v) => <VendaItem key={v.id} v={v} cliente={c} />)
        )}

        {usaOrdens && (
          <>
        <Titulo acao={pode('ordens.editar') ? { label: tr('+ Nova OS'), onPress: () => router.push({ pathname: '/ordem/nova', params: { clienteId: c.id } }) } : undefined}>
          {tr('Ordens de serviço')}
        </Titulo>
        {os.length === 0 ? (
          <Card>
            <Text style={{ color: colors.textSec }}>{tr('Nenhuma OS para este cliente.')}</Text>
          </Card>
        ) : (
          os.map((o) => <OrdemItem key={o.id} o={o} cliente={c} />)
        )}
          </>
        )}

        {pode('clientes.excluir') && <Botao label={tr('Excluir cliente')} variante="perigo" icon="trash-outline" onPress={excluir} style={{ marginTop: 28 }} />}
      </ScrollView>
    </>
  );
}
