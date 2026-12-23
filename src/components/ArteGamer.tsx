import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import { colors, criarEstilos, degradeGamer } from '../theme';

type Simbolo =
  | { tipo: 'io'; nome: React.ComponentProps<typeof Ionicons>['name'] }
  | { tipo: 'mc'; nome: React.ComponentProps<typeof MaterialCommunityIcons>['name'] };

// posições em % da área; tamanho em px; opacidade; rotação
const SIMBOLOS: { s: Simbolo; x: number; y: number; t: number; o: number; r?: number }[] = [
  { s: { tipo: 'io', nome: 'triangle-outline' }, x: 6, y: 10, t: 22, o: 0.8 },
  { s: { tipo: 'io', nome: 'ellipse-outline' }, x: 88, y: 8, t: 20, o: 0.75 },
  { s: { tipo: 'io', nome: 'close-outline' }, x: 90, y: 40, t: 28, o: 0.7 },
  { s: { tipo: 'io', nome: 'square-outline' }, x: 4, y: 42, t: 18, o: 0.65, r: 12 },
  { s: { tipo: 'mc', nome: 'quadcopter' }, x: 70, y: 16, t: 46, o: 0.55, r: -8 },
  { s: { tipo: 'mc', nome: 'controller-classic-outline' }, x: 16, y: 22, t: 42, o: 0.45, r: -14 },
  { s: { tipo: 'mc', nome: 'drone' }, x: 46, y: 4, t: 26, o: 0.45, r: 6 },
];

const HORIZONTE = 60; // % da altura onde começa a grade
const pc = (n: number) => `${n}%` as DimensionValue;

/**
 * Arte de fundo do app (videogame + drone): degradê escuro, brilhos neon, grade em perspectiva
 * estilo arcade e símbolos flutuando. Desenhada em código — fica nítida em qualquer tela.
 * Ocupa toda a área do pai (use dentro de um View com overflow hidden).
 * `escurecer`: escurece a base para texto por cima ficar legível.
 */
export function ArteGamer({ simbolos = true, grade = true, escurecer = true }: { simbolos?: boolean; grade?: boolean; escurecer?: boolean }) {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <LinearGradient colors={degradeGamer} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* brilhos */}
      <View style={[st.brilho, { width: '90%', right: '-30%', top: '-55%', backgroundColor: colors.primary, opacity: 0.22 }]} />
      <View style={[st.brilho, { width: '60%', left: '-25%', bottom: '-30%', backgroundColor: colors.neon, opacity: 0.1 }]} />

      {grade && (
        <View style={{ position: 'absolute', left: 0, right: 0, top: pc(HORIZONTE), bottom: 0, overflow: 'hidden' }}>
          {/* linha do horizonte */}
          <View style={{ height: 2, backgroundColor: colors.neon, opacity: 0.85 }} />
          {/* linhas horizontais, mais próximas perto do horizonte */}
          {Array.from({ length: 7 }, (_, k) => (
            <View
              key={`h${k}`}
              style={{ position: 'absolute', left: 0, right: 0, top: pc(100 * ((k + 1) / 7) ** 1.8), height: 1, backgroundColor: colors.primary, opacity: 0.35 + k * 0.06 }}
            />
          ))}
          {/* linhas em leque saindo do ponto de fuga */}
          {Array.from({ length: 15 }, (_, k) => (
            <View
              key={`v${k}`}
              style={{
                position: 'absolute',
                left: '50%',
                top: 0,
                width: 1,
                height: '400%',
                backgroundColor: colors.primary,
                opacity: 0.4,
                transformOrigin: 'top',
                transform: [{ rotate: `${(k - 7) * 11}deg` }],
              }}
            />
          ))}
        </View>
      )}

      {simbolos &&
        SIMBOLOS.map((x, i) => {
          const estilo = { position: 'absolute' as const, left: pc(x.x), top: pc((HORIZONTE * x.y) / 100), opacity: x.o, transform: [{ rotate: `${x.r ?? 0}deg` }] };
          return x.s.tipo === 'io' ? (
            <Ionicons key={i} name={x.s.nome} size={x.t} color={colors.neon} style={estilo} />
          ) : (
            <MaterialCommunityIcons key={i} name={x.s.nome} size={x.t} color={colors.primary} style={estilo} />
          );
        })}

      {escurecer && (
        <LinearGradient colors={[colors.bg + '00', colors.sombraArte, colors.bg]} locations={[0.45, 0.8, 1]} style={StyleSheet.absoluteFill} />
      )}
    </View>
  );
}

const st = criarEstilos(() => ({
  brilho: { position: 'absolute', aspectRatio: 1, borderRadius: 9999 },
}));
