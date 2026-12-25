import { Ionicons } from '@expo/vector-icons';
import { ScrollView, Switch, Text, View } from 'react-native';
import { SemAcesso } from '../components/ComAcesso';
import { Card } from '../components/ui';
import { FUNCIONALIDADES } from '../lib/acessos';
import { useDados } from '../lib/store';
import { colors } from '../theme';
import { tr } from '../lib/idioma';

/** Controle de acessos: o que os usuários comuns da empresa aberta podem usar. Só o administrador vê. */
export default function Acessos() {
  const { ehAdmin, loja, salvarBloqueios } = useDados();
  if (!ehAdmin) return <SemAcesso texto={tr('Somente o administrador pode alterar o controle de acessos.')} />;

  const disponivel = loja.bloqueios !== undefined;
  const bloqueios = loja.bloqueios ?? [];
  const itens = FUNCIONALIDADES.filter((f) => f.id !== 'ordens' || loja.usaOrdens !== false);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}>
      <Text style={{ color: colors.textSec, lineHeight: 20 }}>
        {tr('Escolha o que os usuários comuns de {0} podem usar. Administradores sempre têm acesso a tudo.', loja.nome || tr('sua empresa'))}
      </Text>
      {!disponivel && (
        <Card>
          <Text style={{ color: colors.warning, lineHeight: 20 }}>
            {tr('O controle de acessos ainda não está ativo na base de dados. Rode no Supabase o script 20261228_controle_de_acessos.sql e abra o app de novo.')}
          </Text>
        </Card>
      )}
      <Card style={{ paddingVertical: 4 }}>
        {itens.map((f, i) => {
          const liberado = !bloqueios.includes(f.id);
          return (
            <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <Ionicons name={f.icone} size={20} color={liberado ? colors.primary : colors.textMuted} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{tr(f.nome)}</Text>
                <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr(f.desc)}</Text>
              </View>
              <Switch
                value={liberado}
                disabled={!disponivel}
                onValueChange={(v) => salvarBloqueios(v ? bloqueios.filter((b) => b !== f.id) : [...bloqueios, f.id])}
                accessibilityLabel={tr(f.nome)}
                trackColor={{ true: colors.primaryDim, false: colors.border }}
                thumbColor={liberado ? colors.primary : colors.textMuted}
              />
            </View>
          );
        })}
      </Card>
      <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 18 }}>
        {tr('A mudança é salva na hora. Quem já está com o app aberto passa a ver a mudança quando abrir o app de novo.')}
      </Text>
    </ScrollView>
  );
}
