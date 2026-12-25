import { Text, View } from 'react-native';
import { fmtDataHora, fmtMoeda, PAGAMENTO } from '../lib/format';
import { tr } from '../lib/idioma';
import type { Cliente, DadosLoja, Venda } from '../lib/types';
import { colors, criarEstilos } from '../theme';
import { ResumoImpostos } from './ResumoImpostos';
import { Card } from './ui';

/** Venda no formato de uma nota simplificada: empresa, cliente, bruto, impostos e líquido de cada produto e do total. */
export function NotaVenda({ v, cliente, loja }: { v: Venda; cliente?: Cliente; loja: DadosLoja }) {
  const contatoCliente = [cliente?.documento, cliente?.telefone].filter(Boolean).join(' · ');
  const comImpostos = v.impostos !== undefined;
  return (
    <Card>
      <View style={st.topo}>
        <View style={{ flex: 1 }}>
          <Text style={st.empresa}>{loja.nome}</Text>
          {!!loja.documento && <Text style={st.sub}>CNPJ: {loja.documento}</Text>}
          {!!loja.endereco && <Text style={st.sub}>{loja.endereco}</Text>}
          {!!loja.telefone && <Text style={st.sub}>{loja.telefone}</Text>}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={st.numero}>Nº {String(v.numero).padStart(4, '0')}</Text>
          <Text style={st.sub}>{fmtDataHora(v.data)}</Text>
        </View>
      </View>

      <View style={st.bloco}>
        <Text style={st.rotulo}>{tr('Cliente')}</Text>
        <Text style={st.nome}>{cliente?.nome ?? tr('Consumidor')}</Text>
        {!!contatoCliente && <Text style={st.sub}>{contatoCliente}</Text>}
        {!!cliente?.endereco && <Text style={st.sub}>{cliente.endereco}</Text>}
      </View>

      <View style={st.bloco}>
        <Text style={st.rotulo}>{tr('Produtos')}</Text>
        {v.itens.map((i) => {
          const cheio = i.qtd * i.precoUnit;
          const final = i.valorFinal ?? cheio;
          return (
            <View key={i.produtoId} style={{ paddingVertical: 6 }}>
              <View style={st.linha}>
                <Text style={[st.nome, { flex: 1 }]}>{i.nome}</Text>
                <Text style={st.valor}>{fmtMoeda(cheio)}</Text>
              </View>
              <Text style={st.sub}>{i.qtd} × {fmtMoeda(i.precoUnit)}</Text>
              {i.valorFinal !== undefined && final !== cheio && <Text style={st.sub}>{tr('Com desconto: {0}', fmtMoeda(final))}</Text>}
              {comImpostos && i.valorImpostos !== undefined && (
                <Text style={st.sub}>
                  {tr('Bruto {0} · Impostos {1} · Líquido {2}', fmtMoeda(final), fmtMoeda(i.valorImpostos), fmtMoeda(Math.round((final - i.valorImpostos) * 100) / 100))}
                </Text>
              )}
            </View>
          );
        })}
      </View>

      <View style={st.bloco}>
        {v.desconto > 0 && (
          <>
            <Total rotulo={tr('Subtotal')} valor={fmtMoeda(v.total + v.desconto)} />
            <Total rotulo={tr('Desconto')} valor={`− ${fmtMoeda(v.desconto)}`} />
          </>
        )}
        {comImpostos ? <ResumoImpostos impostos={v.impostos!} total={v.total} /> : null}
        <View style={[st.linha, { alignItems: 'center', marginTop: 8 }]}>
          <Text style={[st.nome, { flex: 1 }]}>{tr('Total pago')}</Text>
          <Text style={st.total}>{fmtMoeda(v.total)}</Text>
        </View>
        <Text style={[st.sub, { textAlign: 'right' }]}>
          {tr(PAGAMENTO[v.pagamento])}{v.pagamento === 'parcelado' ? tr(' em {0}×', v.parcelas) : ''}
        </Text>
      </View>
      <Text style={st.aviso}>{tr('Documento sem valor fiscal. Não substitui a nota fiscal.')}</Text>
    </Card>
  );
}

function Total({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={[st.linha, { paddingVertical: 4 }]}>
      <Text style={{ color: colors.textSec, flex: 1 }}>{rotulo}</Text>
      <Text style={{ color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{valor}</Text>
    </View>
  );
}

const st = criarEstilos(() => ({
  topo: { flexDirection: 'row', gap: 12 },
  empresa: { color: colors.text, fontSize: 16, fontWeight: '800' },
  numero: { color: colors.primary, fontSize: 16, fontWeight: '800' },
  sub: { color: colors.textSec, fontSize: 12, marginTop: 2 },
  bloco: { borderTopWidth: 1, borderTopColor: colors.border, borderStyle: 'dashed', marginTop: 12, paddingTop: 10 },
  rotulo: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 },
  nome: { color: colors.text, fontWeight: '700' },
  linha: { flexDirection: 'row', gap: 10 },
  valor: { color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
  total: { color: colors.primary, fontSize: 26, fontWeight: '900' },
  aviso: { color: colors.textMuted, fontSize: 11, textAlign: 'center', marginTop: 12 },
}));
