import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import { ListaDocumentos } from '../../components/Documentos';
import { NotaVenda } from '../../components/NotaVenda';
import { Badge, Botao, Card, Linha, Titulo, Vazio } from '../../components/ui';
import { htmlNotaSimplificada, htmlOrdemVenda } from '../../lib/documentos';
import { fmtData, fmtDataHora, fmtMoeda, PAGAMENTO } from '../../lib/format';
import { useDados } from '../../lib/store';
import { colors, radius } from '../../theme';
import { tr } from '../../lib/idioma';

export default function DetalheVenda() {
  const { id, nova } = useLocalSearchParams<{ id: string; nova?: string }>();
  const { vendas, produtos, cliente, loja, cancelarVenda, pode } = useDados();
  const v = vendas.find((x) => x.id === id);
  if (!v) return <Vazio icon="help-circle-outline" texto={tr('Venda não encontrada.')} />;

  const c = cliente(v.clienteId);
  const usado = v.itens.some((i) => produtos.find((p) => p.id === i.produtoId)?.usado);
  const lucro = v.itens.reduce((t, i) => t + i.qtd * (i.precoUnit - i.custoUnit), 0) - v.desconto;
  const fimGarantia = v.garantiaDias ? fmtData(new Date(new Date(v.data).getTime() + v.garantiaDias * 86400000).toISOString()) : null;

  const cancelar = () => {
    const fazer = () => cancelarVenda(v.id);
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(tr('Cancelar esta venda? Os itens voltam ao estoque.'))) fazer();
    } else {
      Alert.alert(tr('Cancelar venda'), tr('Os itens voltam ao estoque.'), [
        { text: tr('Voltar'), style: 'cancel' },
        { text: tr('Cancelar venda'), style: 'destructive', onPress: fazer },
      ]);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: tr('Venda #{0}', String(v.numero).padStart(4, '0')) }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {nova === '1' && (
          <View
            style={{
              flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, marginBottom: 12, borderRadius: radius.md,
              backgroundColor: colors.good + '18', borderWidth: 1, borderColor: colors.good + '66',
            }}
          >
            <Ionicons name="checkmark-circle" size={22} color={colors.good} />
            <Text style={{ color: colors.text, flex: 1 }}>{tr('Venda registrada e estoque atualizado. Confira a nota abaixo.')}</Text>
          </View>
        )}

        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: colors.textSec }}>{fmtDataHora(v.data)}</Text>
            {v.status === 'cancelada' ? (
              <Badge label={tr('Cancelada')} color={colors.critical} icon="close-circle-outline" />
            ) : (
              <Badge label={tr('Concluída')} color={colors.good} icon="checkmark-circle-outline" />
            )}
          </View>
          {pode('produtos.custo') && (
            <Text style={{ color: colors.textSec, textAlign: 'right', fontSize: 12 }}>
              {tr('Lucro bruto: ')}{fmtMoeda(lucro)} ({v.total ? Math.round((lucro / v.total) * 100) : 0}%)
            </Text>
          )}
        </Card>

        <Titulo>{tr('Nota simplificada')}</Titulo>
        <NotaVenda v={v} cliente={c} loja={loja} />

        <Titulo>{tr('Detalhes')}</Titulo>
        <Card>
          <Linha icon="person-outline" label={tr('Cliente')} valor={c?.nome ?? tr('Consumidor')} />
          <Linha icon="card-outline" label={tr('Pagamento')} valor={`${tr(PAGAMENTO[v.pagamento])}${v.pagamento === 'parcelado' ? tr(' em {0}×', v.parcelas) : ''}`} />
          <Linha icon="shield-checkmark-outline" label={tr('Garantia')} valor={v.garantiaDias ? tr('{0} dias (até {1})', v.garantiaDias, fimGarantia) : tr('Conforme fabricante')} />
          <Linha icon="document-text-outline" label={tr('Observações')} valor={v.observacoes} />
        </Card>

        <Titulo>{tr('Documentos')}</Titulo>
        <ListaDocumentos
          de={`Venda #${v.numero}`}
          docs={[
            {
              titulo: tr('Nota simplificada'),
              descricao: tr('Bruto, impostos e líquido de cada produto e do total'),
              icon: 'document-text-outline',
              cor: colors.primary,
              html: () => htmlNotaSimplificada(v, c, loja),
              destaque: true,
            },
            {
              titulo: tr('Ordem de venda / Ficha de saída'),
              descricao: tr('Itens, garantia e termo de venda para o cliente assinar'),
              icon: 'receipt-outline',
              cor: colors.good,
              html: () => htmlOrdemVenda(v, c, loja, usado),
              destaque: true,
            },
          ]}
        />

        {v.status === 'concluida' && pode('vendas.cancelar') && (
          <Botao label={tr('Cancelar venda')} variante="perigo" icon="close-circle-outline" onPress={cancelar} style={{ marginTop: 28 }} />
        )}
        {pode('vendas.registrar') && <Botao label={tr('Nova venda')} variante="secundario" icon="cart-outline" onPress={() => router.replace('/venda/nova')} style={{ marginTop: 10 }} />}
      </ScrollView>
    </>
  );
}
