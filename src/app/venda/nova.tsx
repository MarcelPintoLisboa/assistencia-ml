import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { EscolhaCliente } from '../../components/EscolhaCliente';
import { FaltaPreencher, useObrigatorios } from '../../components/Obrigatorios';
import { ResumoImpostos } from '../../components/ResumoImpostos';
import { Botao, Busca, Campo, Card, Chips, Rotulo, Titulo, toque } from '../../components/ui';
import { fmtMoeda, PAGAMENTO, parseMoeda } from '../../lib/format';
import { useDesktop, useDuasColunas } from '../../lib/desktop';
import { itensSemEstoque } from '../../lib/estoque';
import { separarImpostos } from '../../lib/impostos';
import { useDados } from '../../lib/store';
import type { FormaPagamento, ItemVenda } from '../../lib/types';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

/** No celular em pé o carrinho fica embaixo da lista: mostra estes e um botão para ver todos. */
const PRIMEIROS = 8;

export default function NovaVenda() {
  const { produtos, tipo, impostos, impostosDisponiveis, ehAdmin, cliente, registrarVenda, pode } = useDados();
  const desktop = useDesktop();
  const duas = useDuasColunas();
  const [busca, setBusca] = useState('');
  const [verTodos, setVerTodos] = useState(false);
  const [itens, setItens] = useState<ItemVenda[]>([]);
  const [desconto, setDesconto] = useState('');
  const [pagamento, setPagamento] = useState<FormaPagamento>('pix');
  const [parcelas, setParcelas] = useState(2);
  const [clienteId, setClienteId] = useState<string | null>(null);
  const [garantia, setGarantia] = useState(90);
  const [obs, setObs] = useState('');

  const disponiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return produtos.filter((p) => p.ativo && !p.excluido && (!q || `${p.nome} ${p.marca} ${p.sku}`.toLowerCase().includes(q)));
  }, [produtos, busca]);
  const recolhe = !duas && !busca.trim() && disponiveis.length > PRIMEIROS;
  const visiveis = recolhe && !verTodos ? disponiveis.slice(0, PRIMEIROS) : disponiveis;

  const subtotal = itens.reduce((t, i) => t + i.qtd * i.precoUnit, 0);
  const desc = Math.min(subtotal, parseMoeda(desconto));
  const total = subtotal - desc;
  const separados = separarImpostos(itens, total, produtos, impostos).impostos;
  const obrigatorios = useObrigatorios({ cliente: !cliente(clienteId) && { nome: tr('Cliente'), msg: tr('Escolha um cliente cadastrado.') } });

  const qtdNoCarrinho = (id: string) => itens.filter((i) => i.produtoId === id).reduce((t, i) => t + i.qtd, 0);

  const adicionar = (pid: string) => {
    const p = produtos.find((x) => x.id === pid);
    if (!p) return;
    // nunca coloca no carrinho mais do que há em estoque
    if (p.estoque <= 0) {
      return Alert.alert(tr('Sem estoque'), tr('{0} está sem estoque e não pode ser vendido. Adicione o estoque antes de vender.', p.nome), [
        { text: tr('Voltar'), style: 'cancel' },
        ...(pode('produtos.estoque') ? [{ text: tr('Adicionar estoque'), onPress: () => router.push({ pathname: '/produtos/editar', params: { id: p.id } }) }] : []),
      ]);
    }
    if (qtdNoCarrinho(pid) >= p.estoque) {
      return Alert.alert(tr('Estoque insuficiente'), tr('Só há {0} unidade(s) de {1} em estoque.', p.estoque, p.nome));
    }
    toque();
    setItens((l) =>
      l.some((i) => i.produtoId === pid)
        ? l.map((i) => (i.produtoId === pid ? { ...i, qtd: i.qtd + 1 } : i))
        : [...l, { produtoId: p.id, nome: p.nome, categoria: p.categoria, qtd: 1, precoUnit: p.preco, custoUnit: p.custo }],
    );
    if (p.usado) setGarantia(90);
  };

  const mudarQtd = (idx: number, delta: number) => {
    const item = itens[idx];
    const p = produtos.find((x) => x.id === item?.produtoId);
    if (delta > 0 && (!p || item.qtd + delta > p.estoque)) {
      return Alert.alert(tr('Estoque insuficiente'), tr('Só há {0} unidade(s) de {1} em estoque.', p?.estoque ?? 0, item?.nome));
    }
    setItens((l) => l.map((i, k) => (k === idx ? { ...i, qtd: i.qtd + delta } : i)).filter((i) => i.qtd > 0));
  };

  const finalizar = async () => {
    if (!itens.length) return Alert.alert(tr('Venda vazia'), tr('Adicione pelo menos um produto.'));
    const semEstoque = itensSemEstoque(itens, produtos);
    if (semEstoque.length) return Alert.alert(tr('Estoque insuficiente'), tr('Não há estoque suficiente de: {0}.', semEstoque.join(', ')));
    if (!obrigatorios.conferir()) return;
    let v;
    try {
      v = await registrarVenda({
      data: new Date().toISOString(),
      clienteId,
      itens,
      desconto: desc,
      total,
      pagamento,
      parcelas: pagamento === 'parcelado' ? parcelas : 1,
      garantiaDias: garantia,
      observacoes: obs.trim(),
      });
    } catch (e) {
      return Alert.alert(tr('Venda não registrada'), String((e as Error).message));
    }
    router.replace({ pathname: '/venda/[id]', params: { id: v.id, nova: '1' } });
  };

  const listaProdutos = (
    <>
        <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar produto, marca ou SKU')} />
        <View style={{ marginTop: 10, gap: 8 }}>
          {visiveis.map((p) => {
            const noCarrinho = qtdNoCarrinho(p.id);
            return (
              <Pressable key={p.id} onPress={() => adicionar(p.id)} style={({ pressed }) => [st.prod, pressed && { opacity: 0.7 }, p.estoque <= 0 && { opacity: 0.45 }]}>
                <Ionicons name={tipo(p.categoria).icone} size={20} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={2}>
                    {p.nome}
                  </Text>
                  <Text style={{ color: p.estoque <= 0 ? colors.critical : colors.textSec, fontSize: 12 }}>
                    {p.estoque <= 0 ? (pode('produtos.estoque') ? tr('Sem estoque · toque para adicionar') : tr('Sem estoque')) : tr('{0} em estoque', p.estoque)}
                    {p.usado ? tr(' · usado') : tr(' · novo')}
                  </Text>
                </View>
                <Text style={{ color: colors.text, fontWeight: '800' }}>{fmtMoeda(p.preco)}</Text>
                <View style={[st.add, noCarrinho > 0 && { backgroundColor: colors.primary }]}>
                  {noCarrinho > 0 ? (
                    <Text style={{ color: colors.bg, fontWeight: '800' }}>{noCarrinho}</Text>
                  ) : (
                    <Ionicons name="add" size={18} color={colors.primary} />
                  )}
                </View>
              </Pressable>
            );
          })}
          {recolhe && (
            <Botao
              label={verTodos ? tr('Mostrar menos') : tr('Ver todos os produtos ({0})', disponiveis.length)}
              variante="secundario"
              icon={verTodos ? 'chevron-up' : 'chevron-down'}
              onPress={() => setVerTodos(!verTodos)}
            />
          )}
          {disponiveis.length === 0 && (
            <Text style={{ color: colors.textSec }}>
              {tr('Nenhum produto encontrado.')}{' '}
              {pode('produtos.cadastrar') && (
                <Text style={{ color: colors.primary, fontWeight: '700' }} onPress={() => router.push('/produtos/editar')}>
                  {tr('Cadastrar produto')}
                </Text>
              )}
            </Text>
          )}
        </View>
    </>
  );
  const fechamento = (
    <>
        <Titulo>{tr('Carrinho')}</Titulo>
        <Card>
          {itens.length === 0 ? (
            <Text style={{ color: colors.textSec }}>{desktop ? tr('Clique nos produtos ao lado para adicionar.') : duas ? tr('Toque nos produtos ao lado para adicionar.') : tr('Toque nos produtos acima para adicionar.')}</Text>
          ) : (
            itens.map((i, idx) => (
              <View key={i.produtoId} style={st.linha}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{i.nome}</Text>
                  <Text style={{ color: colors.textSec, fontSize: 12 }}>{fmtMoeda(i.precoUnit)}{tr(' cada')}</Text>
                </View>
                <Pressable hitSlop={8} onPress={() => mudarQtd(idx, -1)} style={st.passo}>
                  <Ionicons name="remove" size={16} color={colors.primary} />
                </Pressable>
                <Text style={{ color: colors.text, fontWeight: '800', minWidth: 20, textAlign: 'center' }}>{i.qtd}</Text>
                <Pressable hitSlop={8} onPress={() => mudarQtd(idx, 1)} style={st.passo}>
                  <Ionicons name="add" size={16} color={colors.primary} />
                </Pressable>
                <Text style={{ color: colors.text, fontWeight: '700', minWidth: 90, textAlign: 'right' }}>{fmtMoeda(i.qtd * i.precoUnit)}</Text>
              </View>
            ))
          )}
          <View style={{ marginTop: 12 }}>
            {pode('vendas.desconto') && <Campo label={tr('Desconto (R$)')} value={desconto} onChangeText={setDesconto} keyboardType="decimal-pad" placeholder="0,00" />}
          </View>
          <View style={st.totalRow}>
            <Text style={{ color: colors.textSec }}>{tr('Subtotal ')}{fmtMoeda(subtotal)}{desc ? tr('  ·  Desconto {0}', fmtMoeda(desc)) : ''}</Text>
          </View>
          <View style={st.totalRow}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{tr('Total')}</Text>
            <Text style={{ color: colors.primary, fontSize: 24, fontWeight: '900' }}>{fmtMoeda(total)}</Text>
          </View>
        </Card>

        {separados.length > 0 ? (
          <>
            <Titulo>{tr('Impostos incluídos no total')}</Titulo>
            <Card>
              <ResumoImpostos impostos={separados} total={total} />
            </Card>
          </>
        ) : ehAdmin && impostosDisponiveis && !impostos.length && (
          <Text style={{ color: colors.textSec, marginTop: 10 }}>
            {tr('Nenhum imposto cadastrado.')}{' '}
            <Text style={{ color: colors.primary, fontWeight: '700' }} onPress={() => router.push('/impostos')}>{tr('Cadastrar impostos')}</Text>
          </Text>
        )}

        <Titulo>{tr('Pagamento')}</Titulo>
        <Card>
          <Chips opcoes={(Object.keys(PAGAMENTO) as FormaPagamento[]).map((p) => ({ value: p, label: PAGAMENTO[p] }))} valor={pagamento} onChange={setPagamento} />
          {pagamento === 'parcelado' && (
            <>
              <Rotulo>{tr('Parcelas')}</Rotulo>
              <Chips opcoes={[2, 3, 4, 5, 6, 10, 12].map((n) => ({ value: n, label: `${n}× ${fmtMoeda(total / n)}` }))} valor={parcelas} onChange={setParcelas} />
            </>
          )}
          <Rotulo>{tr('Garantia')}</Rotulo>
          <Chips opcoes={[0, 30, 90, 180, 365].map((d) => ({ value: d, label: d === 0 ? tr('Fabricante') : tr('{0} dias', d) }))} valor={garantia} onChange={setGarantia} />
        </Card>

        <Titulo>{tr('Cliente')} *</Titulo>
        <Card>
          <EscolhaCliente valor={clienteId} onChange={setClienteId} erro={obrigatorios.erro('cliente')} />
          <Campo label={tr('Observações')} value={obs} onChangeText={setObs} multiline placeholder={tr('Nº de série, cor, condições…')} />
        </Card>

        <FaltaPreencher nomes={obrigatorios.nomes} />
        <Botao label={tr('Finalizar venda · {0}', fmtMoeda(total))} icon="checkmark-done" onPress={finalizar} style={{ marginTop: 24 }} />
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: desktop ? tr('Nova venda (F3)') : tr('Nova venda'), ...(desktop && { contentStyle: { backgroundColor: colors.bg } }) }} />
      {duas ? (
        // Desktop, tablet e celular deitado: produtos à esquerda e carrinho/pagamento fixos à direita, como um caixa
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: desktop ? 24 : 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {listaProdutos}
          </ScrollView>
          <ScrollView style={[st.ladoCaixa, desktop ? { width: 440, flexGrow: 0 } : { flex: 1 }]} contentContainerStyle={{ padding: desktop ? 20 : 16, paddingTop: 4, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {fechamento}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {listaProdutos}
          {fechamento}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const st = criarEstilos(() => ({
  ladoCaixa: { backgroundColor: colors.bgAlt, borderLeftWidth: 1, borderLeftColor: colors.border },
  prod: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  add: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  passo: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
}));
