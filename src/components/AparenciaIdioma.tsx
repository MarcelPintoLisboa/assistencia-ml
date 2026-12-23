import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { type Idioma, tr } from '../lib/idioma';
import { usePreferencias } from '../lib/preferencias';
import { colors, criarEstilos, radius, type Tema } from '../theme';
import { Card, Rotulo, Titulo } from './ui';

const TEMAS: { value: Tema; label: string; icone: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'escuro', label: 'Escuro', icone: 'moon' },
  { value: 'claro', label: 'Claro', icone: 'sunny' },
];
// cada idioma aparece no próprio idioma, para quem precisa achar o seu
const IDIOMAS: { value: Idioma; label: string }[] = [
  { value: 'pt', label: 'Português' },
  { value: 'en', label: 'English' },
];

/** Configurações > Aparência e idioma: escolha de cada usuário (administrador ou não). */
export function AparenciaIdioma() {
  const { tema, idioma, alterar } = usePreferencias();
  return (
    <>
      <Titulo>{tr('Aparência e idioma')}</Titulo>
      <Card>
        <Rotulo>{tr('Tema')}</Rotulo>
        <View style={st.linha} accessibilityRole="radiogroup">
          {TEMAS.map((t) => (
            <Opcao key={t.value} label={tr(t.label)} icone={t.icone} ativa={tema === t.value} onPress={() => alterar({ tema: t.value })} />
          ))}
        </View>
        <Rotulo>{tr('Idioma')}</Rotulo>
        <View style={st.linha} accessibilityRole="radiogroup">
          {IDIOMAS.map((i) => (
            <Opcao key={i.value} label={i.label} icone="language" ativa={idioma === i.value} onPress={() => alterar({ idioma: i.value })} />
          ))}
        </View>
        <Text style={st.nota}>
          {tr('Vale para o seu usuário em qualquer aparelho em que você entrar. Documentos, etiquetas e mensagens para o cliente continuam em português.')}
        </Text>
      </Card>
    </>
  );
}

function Opcao({ label, icone, ativa, onPress }: { label: string; icone: keyof typeof Ionicons.glyphMap; ativa: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={ativa}
      style={({ pressed }) => [st.opcao, ativa && st.opcaoAtiva, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icone} size={18} color={ativa ? colors.primary : colors.textSec} />
      <Text style={[st.opcaoTxt, ativa && { color: colors.text }]}>{label}</Text>
      {ativa && <Ionicons name="checkmark-circle" size={16} color={colors.primary} />}
    </Pressable>
  );
}

const st = criarEstilos(() => ({
  linha: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  opcao: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, paddingHorizontal: 8,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgAlt,
  },
  opcaoAtiva: { borderColor: colors.primary, backgroundColor: colors.primary + '18' },
  opcaoTxt: { color: colors.textSec, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  nota: { color: colors.textSec, fontSize: 12, lineHeight: 18 },
}));
