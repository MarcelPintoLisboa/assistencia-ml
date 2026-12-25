import { Text, View } from 'react-native';
import { fmtMoeda } from '../lib/format';
import { tr } from '../lib/idioma';
import { ESFERAS, fmtPercentual, totalImpostos, valorLiquido } from '../lib/impostos';
import type { ImpostoVenda } from '../lib/types';
import { colors } from '../theme';

/** Divisão do total da venda: valor sem impostos + cada imposto = valor bruto. */
export function ResumoImpostos({ impostos, total }: { impostos: ImpostoVenda[]; total: number }) {
  const linha = (rotulo: string, valor: number, forte?: boolean) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 4 }}>
      <Text style={{ color: forte ? colors.text : colors.textSec, fontWeight: forte ? '700' : '400', flex: 1 }}>{rotulo}</Text>
      <Text style={{ color: colors.text, fontWeight: forte ? '800' : '600', fontVariant: ['tabular-nums'] }}>{fmtMoeda(valor)}</Text>
    </View>
  );
  return (
    <View>
      {linha(tr('Valor sem impostos'), valorLiquido(total, impostos))}
      {ESFERAS.map((e) => {
        const lista = impostos.filter((i) => i.esfera === e.value);
        if (!lista.length) return null;
        return (
          <View key={e.value} style={{ borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4, paddingTop: 4 }}>
            {linha(tr(e.plural), totalImpostos(lista), true)}
            {lista.map((i) => (
              <View key={i.nome} style={{ paddingLeft: 12 }}>{linha(`${i.nome} · ${fmtPercentual(i.percentual)}`, i.valor)}</View>
            ))}
          </View>
        );
      })}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4, paddingTop: 4 }}>{linha(tr('Valor bruto (total da venda)'), total, true)}</View>
    </View>
  );
}
