import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { Fragment, useEffect, useMemo } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { AlertaWebHost } from '../components/AlertaWeb';
import Login from '../components/Login';
import { MenuLateral } from '../components/MenuLateral';
import { useDesktop } from '../lib/desktop';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComAcesso } from '../components/ComAcesso';
import { EstadoConta } from '../components/EstadoConta';
import { TrocarSenha } from '../components/TrocarSenha';
import { TravaBiometria } from '../components/TravaBiometria';
import { AuthProvider, useAuth } from '../lib/auth';
import { ContaProvider, useConta } from '../lib/conta';
import { prepararNotificacoes } from '../lib/notifications';
import { abrirAviso, consumirDestino } from '../lib/empresaAtiva';
import { PreferenciasProvider, usePreferencias } from '../lib/preferencias';
import { DataProvider, useDados } from '../lib/store';
import { tituloErro } from '../lib/supabase';
import { colors } from '../theme';
import { tr } from '../lib/idioma';

const temaNavegacao = (claro: boolean) => {
  const base = claro ? DefaultTheme : DarkTheme;
  return {
    ...base,
    colors: { ...base.colors, background: colors.bg, card: colors.bg, primary: colors.primary, text: colors.text, border: colors.border },
  };
};

export default function RootLayout() {
  useEffect(() => {
    prepararNotificacoes();
    if (Platform.OS === 'web') return;
    // Ao tocar num aviso, abre a tela correspondente.
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const data = resp.notification.request.content.data as Record<string, string> | undefined;
      if (data?.ordemId) abrirAviso(data.empresaId, { pathname: '/ordem/[id]', params: { id: data.ordemId } });
      else if (data?.agendamentoId) abrirAviso(data.empresaId, { pathname: '/agendamento/novo', params: { id: data.agendamentoId } });
    });
    return () => sub.remove();
  }, []);

  return (
    <AuthProvider>
      <PreferenciasProvider>
        <Aparencia />
      </PreferenciasProvider>
    </AuthProvider>
  );
}

// Tudo daqui para baixo é desenhado com as cores e o idioma do usuário
function Aparencia() {
  const { tema } = usePreferencias();
  // as cores são trocadas antes de o tema mudar aqui (ver lib/preferencias)
  const navegacao = useMemo(() => temaNavegacao(tema === 'claro'), [tema]);
  return (
    <ThemeProvider value={navegacao}>
      <StatusBar style={tema === 'claro' ? 'dark' : 'light'} />
      <Portao />
      <AlertaWebHost />
    </ThemeProvider>
  );
}

function Centro({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
      {children}
    </View>
  );
}

// Sem login: tela de entrar. Com login: descobre a loja do usuário e se ele é admin, depois carrega os dados.
function Portao() {
  const { pronto, user } = useAuth();
  const { pronto: prefsProntas, versao } = usePreferencias();
  if (!pronto || !prefsProntas) return <Centro><ActivityIndicator color={colors.primary} size="large" /></Centro>;
  if (!user) return <Login key={versao} />;
  return (
    <TravaBiometria key={user.id}>
      <ContaProvider key={user.id}>
        <PortaoConta />
      </ContaProvider>
    </TravaBiometria>
  );
}

function PortaoConta() {
  const conta = useConta();
  const { versao } = usePreferencias();
  if (!conta.pronta) return <Centro><ActivityIndicator color={colors.primary} size="large" /></Centro>;
  if (conta.erro || conta.situacao !== 'ok' || !conta.dono) return <EstadoConta key={versao} />;
  if (conta.trocarSenha) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><TrocarSenha key={versao} primeiroAcesso /></SafeAreaView>;
  return (
    <DataProvider key={conta.dono}>
      <Carregamento />
    </DataProvider>
  );
}

function Carregamento() {
  const { carregado, erroCarga, recarregar } = useDados();
  const { sair } = useAuth();
  const desktop = useDesktop();
  const insets = useSafeAreaInsets();
  const caminho = usePathname();
  const { versao } = usePreferencias();
  const pronto = carregado && !erroCarga;

  // depois de trocar de empresa (ou tocar em um aviso), vai para a tela pedida já com os dados novos
  useEffect(() => {
    if (!pronto) return;
    const destino = consumirDestino();
    if (destino === '/') {
      if (caminho !== '/') router.replace('/');
    } else if (destino) router.push(destino);
  }, [pronto, caminho]);

  if (!carregado) {
    return (
      <Centro>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={{ marginTop: 12, color: colors.textSec }}>{tr('Carregando seus dados…')}</Text>
      </Centro>
    );
  }
  if (erroCarga) {
    return (
      <Centro>
        <Ionicons name={tituloErro(erroCarga) === 'Sem conexão' ? 'cloud-offline' : 'alert-circle-outline'} size={48} color={colors.textSec} />
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 12 }}>{tr(tituloErro(erroCarga))}</Text>
        <Text style={{ color: colors.textSec, textAlign: 'center', marginTop: 6 }}>{erroCarga}</Text>
        <Pressable
          onPress={recarregar}
          style={{ backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 28, marginTop: 20 }}
        >
          <Text style={{ color: colors.bg, fontWeight: '800' }}>{tr('Tentar de novo')}</Text>
        </Pressable>
        <Pressable onPress={sair} style={{ marginTop: 14 }}>
          <Text style={{ color: colors.primary }}>{tr('Sair da conta')}</Text>
        </Pressable>
      </Centro>
    );
  }
  const pilha = (
        <Stack
          // tema ou idioma mudou: redesenha as telas sem perder o histórico (as abas cuidam das próprias telas)
          screenLayout={({ route, children }) => (route.name === '(tabs)' ? children : <Fragment key={versao}><ComAcesso rota={route.name}>{children}</ComAcesso></Fragment>)}
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.primary,
            headerTitleStyle: { color: colors.text, fontWeight: '700', ...(desktop && { fontSize: 20 }) },
            // desktop: formulários e detalhes centralizados, sem esticar na tela inteira
            contentStyle: desktop
              ? { backgroundColor: colors.bg, width: '100%', maxWidth: 1000, alignSelf: 'center' }
              : // deitado: o conteúdo não fica sob o recorte da câmera (o cabeçalho já se ajusta sozinho)
                { backgroundColor: colors.bg, paddingLeft: insets.left, paddingRight: insets.right },
            headerShadowVisible: desktop,
            animation: desktop ? 'none' : undefined,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
          <Stack.Screen name="ordem/nova" options={{ title: tr('Ordem de serviço'), presentation: 'modal' }} />
          <Stack.Screen name="ordem/[id]" options={{ title: tr('Detalhes da OS') }} />
          <Stack.Screen name="cliente/novo" options={{ title: tr('Cliente'), presentation: 'modal' }} />
          <Stack.Screen name="cliente/[id]" options={{ title: tr('Cliente') }} />
          <Stack.Screen name="agendamento/novo" options={{ title: tr('Agendamento'), presentation: 'modal' }} />
          <Stack.Screen name="clientes" options={{ title: tr('Clientes') }} />
          <Stack.Screen name="fornecedores" options={{ title: tr('Fornecedores') }} />
          <Stack.Screen name="fornecedor/editar" options={{ title: tr('Fornecedor'), presentation: 'modal' }} />
          <Stack.Screen name="impostos" options={{ title: tr('Impostos') }} />
          <Stack.Screen name="venda/nova" options={{ title: tr('Nova venda'), presentation: 'modal' }} />
          <Stack.Screen name="venda/[id]" options={{ title: tr('Venda') }} />
          <Stack.Screen name="produtos/editar" options={{ title: tr('Produto'), presentation: 'modal' }} />
          <Stack.Screen name="produtos/tipos" options={{ title: tr('Tipos de produto') }} />
          <Stack.Screen name="produtos/story" options={{ title: tr('Story do Instagram') }} />
          <Stack.Screen name="produtos/indicadores" options={{ title: tr('Indicadores de produtos') }} />
          <Stack.Screen name="admin" options={{ title: tr('Painel do administrador') }} />
          <Stack.Screen name="etiqueta/[id]" options={{ title: tr('Etiqueta') }} />
          <Stack.Screen name="etiquetas/index" options={{ title: tr('Modelos de etiqueta') }} />
          <Stack.Screen name="etiquetas/editar" options={{ title: tr('Personalizar etiqueta') }} />
          <Stack.Screen name="loja" options={{ title: tr('Empresa e documentos') }} />
          <Stack.Screen name="usuarios/index" options={{ title: tr('Usuários') }} />
          <Stack.Screen name="usuarios/novo" options={{ title: tr('Novo acesso'), presentation: 'modal' }} />
          <Stack.Screen name="usuarios/editar" options={{ title: tr('Usuário') }} />
          <Stack.Screen name="trocar-empresa" options={{ title: tr('Trocar de empresa') }} />
          <Stack.Screen name="empresas" options={{ title: tr('Empresas') }} />
          <Stack.Screen name="acessos/index" options={{ title: tr('Níveis de acesso') }} />
          <Stack.Screen name="acessos/nivel" options={{ title: tr('Nível de acesso') }} />
          <Stack.Screen name="registro" options={{ title: tr('Registro de ações') }} />
          <Stack.Screen name="senha" options={{ title: tr('Trocar senha'), presentation: 'modal' }} />
        </Stack>
  );
  // Desktop: menu lateral fixo + conteúdo. A estrutura é a mesma sem o menu: se mudasse, redimensionar
  // a janela recriaria as telas e apagaria o que estava sendo digitado.
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {desktop && <MenuLateral key={versao} />}
      <View style={{ flex: 1 }}>{pilha}</View>
    </View>
  );
}
