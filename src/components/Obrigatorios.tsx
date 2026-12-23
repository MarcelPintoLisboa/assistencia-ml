import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { tr } from '../lib/idioma';
import { colors, criarEstilos, radius } from '../theme';
import { toque } from './ui';

/** nome = como o campo aparece na lista do que falta; msg = aviso embaixo dele. */
type Falta = { nome: string; msg?: string };

/**
 * Campos obrigatórios de um cadastro. Passe o que falta agora (false = preenchido).
 * Nada fica vermelho antes da primeira tentativa de salvar; depois, cada aviso some assim que o campo é preenchido.
 */
export function useObrigatorios<K extends string>(faltas: Record<K, Falta | false>) {
  const [tentou, setTentou] = useState(false);
  const pendentes = (Object.values(faltas) as (Falta | false)[]).filter((f): f is Falta => !!f);
  return {
    /** Aviso do campo, ou undefined se está certo. */
    erro: (k: K): string | undefined => {
      const f = faltas[k];
      return tentou && f ? (f.msg ?? tr('Campo obrigatório')) : undefined;
    },
    /** Chame ao salvar: devolve false (e mostra os avisos) se faltar algo. */
    conferir: () => {
      setTentou(true);
      if (pendentes.length) toque();
      return !pendentes.length;
    },
    /** Depois de salvar ou cancelar, quando o formulário continua na tela. */
    recomecar: () => setTentou(false),
    nomes: tentou ? pendentes.map((f) => f.nome) : [],
  };
}

/** Lista do que falta, para ficar logo acima do botão de salvar. */
export function FaltaPreencher({ nomes }: { nomes: string[] }) {
  if (!nomes.length) return null;
  return (
    <View style={st.caixa} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={20} color={colors.critical} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.titulo}>{tr('Falta preencher ou corrigir:')}</Text>
        {nomes.map((n) => (
          <Text key={n} style={st.item}>• {n}</Text>
        ))}
      </View>
    </View>
  );
}

const st = criarEstilos(() => ({
  caixa: {
    flexDirection: 'row', gap: 10, marginTop: 16, padding: 14, borderRadius: radius.md, borderWidth: 1,
    borderColor: colors.critical, backgroundColor: colors.critical + '14',
  },
  titulo: { color: colors.critical, fontSize: 14, fontWeight: '800' },
  item: { color: colors.text, fontSize: 14, lineHeight: 20 },
}));
