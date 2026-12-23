import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import { useDados } from '../lib/store';
import { colors, criarEstilos } from '../theme';
import { tr } from '../lib/idioma';

const iniciais = (nome: string) => {
  const p = nome.trim().split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x));
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
};

/** Logo da empresa aberta (cadastrada em Minha empresa). Sem logo, as iniciais do nome. O ícone ML é só do app. */
export function LogoEmpresa({ tamanho, raio = 10 }: { tamanho: number; raio?: number }) {
  const { loja } = useDados();
  const caixa = { width: tamanho, height: tamanho, borderRadius: raio };
  if (!loja.logo) {
    return (
      <View style={[st.caixa, caixa]} accessibilityLabel={tr('Empresa {0}', loja.nome)}>
        <Text style={{ color: colors.primary, fontWeight: '800', fontSize: tamanho * 0.38 }}>{iniciais(loja.nome || '')}</Text>
      </View>
    );
  }
  // fundo branco como nos documentos: a logo costuma ter fundo transparente e letras escuras
  return (
    <View style={[st.caixa, caixa, { backgroundColor: '#fff', padding: tamanho * 0.05 }]} accessibilityLabel={`Logo ${loja.nome}`}>
      <Image source={{ uri: loja.logo }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
    </View>
  );
}

const st = criarEstilos(() => ({
  caixa: {
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1,
    borderColor: colors.primary + '55', backgroundColor: colors.card,
  },
}));
