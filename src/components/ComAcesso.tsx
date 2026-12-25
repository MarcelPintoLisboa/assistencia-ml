import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { funcionalidadeDaRota } from '../lib/acessos';
import { tr } from '../lib/idioma';
import { useDados } from '../lib/store';
import { colors } from '../theme';

/** Mostra a tela só se a pessoa pode usar a funcionalidade dela, seja qual for o caminho (menu, link, aviso ou atalho). */
export function ComAcesso({ rota, children }: { rota: string; children: ReactNode }) {
  const { pode } = useDados();
  const f = funcionalidadeDaRota(rota);
  return !f || pode(f) ? <>{children}</> : <SemAcesso texto={tr('O administrador da empresa não liberou esta função para o seu usuário.')} />;
}

export function SemAcesso({ texto }: { texto: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
      <Ionicons name="lock-closed" size={40} color={colors.textSec} />
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{tr('Área restrita')}</Text>
      <Text style={{ color: colors.textSec, textAlign: 'center', lineHeight: 20 }}>{texto}</Text>
    </View>
  );
}
