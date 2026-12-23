import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Largura a partir da qual o app usa o layout desktop (menu lateral, grades). */
export const LARGURA_DESKTOP = 900;
export const LARGURA_MENU = 248;

/** Abaixo desta altura não cabe um cabeçalho fixo mais a lista (celular deitado). */
const ALTURA_BAIXA = 500;
/** Largura útil a partir da qual cabem duas colunas lado a lado (celular deitado, tablet). */
const LARGURA_DUAS_COLUNAS = 640;

/** true no desktop/navegador com janela larga. No app do celular e no navegador do celular deitado, false. */
export function useDesktop() {
  const { width, height } = useWindowDimensions();
  return Platform.OS === 'web' && width >= LARGURA_DESKTOP && height >= ALTURA_BAIXA;
}

/** Celular deitado (landscape): muita largura e pouca altura. */
export function useDeitado() {
  const { width, height } = useWindowDimensions();
  return width > height && height < ALTURA_BAIXA;
}

/** Largura da tela sem as áreas do recorte da câmera / barra de navegação lateral. */
function useLarguraUtil() {
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  return width - left - right;
}

/** Cabem duas colunas? Desktop, tablet e a maioria dos celulares deitados. */
export function useDuasColunas() {
  return useLarguraUtil() >= LARGURA_DUAS_COLUNAS;
}

/** Quantas colunas cabem nas listas em grade (1 no celular em pé, 2 deitado ou no tablet). */
export function useColunas(larguraItem = 380) {
  const largura = useLarguraUtil();
  const desktop = useDesktop();
  if (!desktop) return Math.max(1, Math.min(3, Math.floor((largura - 32) / 300)));
  const util = largura - LARGURA_MENU - 56;
  return Math.max(1, Math.min(4, Math.floor(util / larguraItem)));
}

/**
 * Lista em grade (1 coluna no celular em pé). Uso:
 *   const g = useGrade();
 *   <FlatList {...g.lista} contentContainerStyle={[..., g.conteudo]} renderItem={(x) => <View style={g.celula}>…</View>} />
 */
export function useGrade(larguraItem = 380) {
  const cols = useColunas(larguraItem);
  const margem = useMargem();
  const grade = cols > 1;
  return {
    cols,
    lista: { key: `grade-${cols}`, numColumns: cols },
    celula: grade ? ({ width: `${100 / cols}%`, paddingHorizontal: 6 } as const) : undefined,
    conteudo: { paddingHorizontal: grade ? margem - 6 : margem },
    /** anula o recuo da lista para o cabeçalho da tela que rola junto com ela (celular deitado) */
    sangria: { marginHorizontal: -(grade ? margem - 6 : margem) },
  };
}

/** Espaçamento lateral das telas. */
export function useMargem() {
  return useDesktop() ? 28 : 16;
}

/** Mouse em cima do item (só existe no desktop/navegador). Uso: style={(e) => [st.x, emHover(e) && st.hover]} */
export const emHover = (e: object) => !!(e as { hovered?: boolean }).hovered;
