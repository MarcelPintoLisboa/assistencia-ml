import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { AREAS, type Permissao } from '../lib/acessos';
import { tr } from '../lib/idioma';
import { colors } from '../theme';
import { Card } from './ui';

export function AvisoNiveis() {
  return (
    <Card>
      <Text style={{ color: colors.warning, lineHeight: 20 }}>
        {tr('Os níveis de acesso ainda não estão ativos na base de dados. Rode no Supabase o script 20261230_niveis_de_acesso.sql e abra o app de novo.')}
      </Text>
    </Card>
  );
}

/** "Ver o que pode fazer": lista, recolhida, do que um nível pode e não pode. */
export function OQuePode({ permissoes }: { permissoes: readonly Permissao[] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <View style={{ marginBottom: 12 }}>
      <Text onPress={() => setAberto(!aberto)} accessibilityRole="button" style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
        {aberto ? tr('Esconder o que pode fazer') : tr('Ver o que pode fazer')}
      </Text>
      {aberto && AREAS.map((area) => (
        <View key={area.id} style={{ marginTop: 10, gap: 4 }}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{tr(area.nome)}</Text>
          {area.acoes.map((acao) => {
            const pode = permissoes.includes(acao.id);
            return (
              <View key={acao.id} accessible accessibilityLabel={`${tr(acao.nome)}: ${pode ? tr('pode') : tr('não pode')}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name={pode ? 'checkmark-circle' : 'close-circle'} size={15} color={pode ? colors.good : colors.critical} />
                <Text style={{ color: pode ? colors.text : colors.textSec, fontSize: 13, flex: 1 }}>{tr(acao.nome)}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
