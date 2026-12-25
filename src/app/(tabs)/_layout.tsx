import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { Fragment } from 'react';
import { Tabs } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComAcesso } from '../../components/ComAcesso';
import { useDeitado, useDesktop } from '../../lib/desktop';
import { usePreferencias } from '../../lib/preferencias';
import { useDados } from '../../lib/store';
import { colors } from '../../theme';
import { tr } from '../../lib/idioma';

type IconName = keyof typeof Ionicons.glyphMap;

const icone = (nome: IconName, ativo: IconName) =>
  function IconeAba({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={focused ? ativo : nome} color={color as string} size={size} />;
  };

export default function TabsLayout() {
  const { agendamentos, usaOrdens, pode } = useDados();
  const { versao } = usePreferencias();
  const desktop = useDesktop();
  const deitado = useDeitado();
  const insets = useSafeAreaInsets();
  const hoje = new Date().toDateString();
  const pendentesHoje = agendamentos.filter((a) => !a.concluido && new Date(a.data).toDateString() === hoje).length;

  return (
    <Tabs
      // tema ou idioma mudou: redesenha as telas sem sair da aba atual
      screenLayout={({ route, children }) => <Fragment key={versao}><ComAcesso rota={route.name}>{children}</ComAcesso></Fragment>}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        // no desktop a navegação fica no menu lateral
        tabBarStyle: desktop
          ? { display: 'none' }
          : { backgroundColor: colors.barra, borderTopColor: colors.primary + '55', borderTopWidth: 1, ...(!deitado && { height: 56 + insets.bottom }) },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        sceneStyle: { backgroundColor: colors.bg, paddingLeft: insets.left, paddingRight: insets.right },
      }}
    >
      <Tabs.Screen name="index" options={{ title: tr('Painel'), tabBarIcon: icone('speedometer-outline', 'speedometer') }} />
      {/* sem href a aba não aparece */}
      <Tabs.Screen name="vendas" options={{ title: tr('Vendas'), tabBarIcon: icone('cart-outline', 'cart'), ...(!pode('vendas.ver') && { href: null }) }} />
      <Tabs.Screen name="produtos" options={{ title: tr('Produtos'), tabBarIcon: icone('cube-outline', 'cube'), ...(!pode('produtos.ver') && { href: null }) }} />
      <Tabs.Screen name="ordens" options={{ title: tr('Ordens'), tabBarIcon: icone('construct-outline', 'construct'), ...(!usaOrdens && { href: null }) }} />
      <Tabs.Screen
        name="agenda"
        options={{
          title: tr('Agenda'),
          tabBarIcon: icone('calendar-outline', 'calendar'),
          ...(!pode('agenda.ver') && { href: null }),
          tabBarBadge: pendentesHoje || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.bg, fontWeight: '800' },
        }}
      />
      <Tabs.Screen name="ajustes" options={{ title: tr('Menu'), tabBarIcon: icone('menu-outline', 'menu') }} />
    </Tabs>
  );
}
