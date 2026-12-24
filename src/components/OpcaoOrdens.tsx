import { Switch, Text, View } from 'react-native';
import { tr } from '../lib/idioma';
import { colors } from '../theme';

/** Liga ou desliga as ordens de serviço de uma empresa. disponivel = false: script 20261226 ainda não rodado no banco. */
export function OpcaoOrdens({ valor, disponivel, onChange }: { valor: boolean | undefined; disponivel: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Usar ordens de serviço')}</Text>
        <Text style={{ color: colors.textSec, fontSize: 12, lineHeight: 18 }}>
          {disponivel
            ? tr('Desligado, o app fica só com vendas, produtos, clientes e agenda. As ordens já cadastradas não são apagadas.')
            : tr('Para ligar ou desligar é preciso rodar o script 20261226_ordens_opcionais.sql no Supabase.')}
        </Text>
      </View>
      <Switch
        value={disponivel ? !!valor : true}
        disabled={!disponivel || valor === undefined}
        onValueChange={onChange}
        accessibilityLabel={tr('Usar ordens de serviço')}
        trackColor={{ true: colors.primaryDim, false: colors.border }}
        thumbColor={!disponivel || valor ? colors.primary : colors.textMuted}
      />
    </View>
  );
}
