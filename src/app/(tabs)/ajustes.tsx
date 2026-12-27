import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useEffect, useRef } from 'react';
import { AparenciaIdioma } from '../../components/AparenciaIdioma';
import { ArteGamer } from '../../components/ArteGamer';
import * as Linking from 'expo-linking';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { celularFormatado, CONTATO, LINKS } from '../../lib/contato';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { estaAtrasada } from '../../components/Itens';
import { LogoEmpresa } from '../../components/LogoEmpresa';
import { OpcaoBiometria } from '../../components/OpcaoBiometria';
import { Botao, Card, Titulo } from '../../components/ui';
import { prepararNotificacoes } from '../../lib/notifications';
import { useConta } from '../../lib/conta';
import { useDesktop } from '../../lib/desktop';
import { useDados } from '../../lib/store';
import { useAuth } from '../../lib/auth';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

function confirmar(titulo: string, msg: string, acao: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${titulo}\n\n${msg}`)) acao();
    return;
  }
  Alert.alert(titulo, msg, [
    { text: tr('Cancelar'), style: 'cancel' },
    { text: tr('Confirmar'), style: 'destructive', onPress: acao },
  ]);
}

export default function Ajustes() {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const m = desktop ? 28 : 16;
  const { clientes, produtos, tipos, fornecedores, impostos, ordens, vendas, agendamentos, loja, ehAdmin, usaOrdens, pode, nomeNivel } = useDados();
  const { user, sair } = useAuth();
  const { equipeDisponivel, ehAdminGeral, empresa, empresas } = useConta();
  const abertas = ordens.filter((o) => !['entregue', 'cancelado'].includes(o.status)).length;
  const contarOs = (n: number) => (n === 1 ? tr('1 ordem') : tr('{0} ordens', n));

  const menuVendas: ItemDoMenu[] = [
    ...(pode('vendas.registrar') ? [{ icon: 'cart-outline', titulo: tr('Nova venda'), desc: tr('Vender produtos do estoque'), href: '/venda/nova' } satisfies ItemDoMenu] : []),
    ...(pode('vendas.ver') ? [{ icon: 'receipt-outline', titulo: tr('Vendas realizadas'), desc: pode('vendas.cancelar') ? tr('Consultar, imprimir e cancelar') : tr('Consultar e imprimir'), href: '/vendas' } satisfies ItemDoMenu] : []),
    ...(pode('vendas.indicadores') ? [{ icon: 'stats-chart-outline', titulo: tr('Indicadores de vendas'), desc: tr('Faturamento, lucro e mais vendidos'), href: '/admin' } satisfies ItemDoMenu] : []),
    ...(pode('produtos.indicadores') ? [{ icon: 'bar-chart-outline', titulo: tr('Indicadores de produtos'), desc: tr('Estoque, vendas e filtros por tipo, condição, marca…'), href: '/produtos/indicadores' } satisfies ItemDoMenu] : []),
  ];
  const cadastrados = (n: number) => tr('{0} cadastrados', n);
  const menuCadastros: ItemDoMenu[] = [
    ...(pode('produtos.ver') ? [{ icon: 'cube-outline', titulo: tr('Produtos'), desc: cadastrados(produtos.filter((p) => !p.excluido).length), href: '/produtos' } satisfies ItemDoMenu] : []),
    ...(pode('clientes.ver') ? [{ icon: 'people-outline', titulo: tr('Clientes'), desc: cadastrados(clientes.length), href: '/clientes' } satisfies ItemDoMenu] : []),
    ...(pode('fornecedores.ver') ? [{ icon: 'business-outline', titulo: tr('Fornecedores'), desc: cadastrados(fornecedores.length), href: '/fornecedores' } satisfies ItemDoMenu] : []),
    ...(pode('tipos.editar') ? [{ icon: 'pricetag-outline', titulo: tr('Tipos de produto'), desc: cadastrados(tipos.length), href: '/produtos/tipos' } satisfies ItemDoMenu] : []),
    ...(ehAdmin ? [{ icon: 'calculator-outline', titulo: tr('Impostos'), desc: cadastrados(impostos.length), href: '/impostos' } satisfies ItemDoMenu] : []),
  ];

  // botão de contatos do Painel: abre esta tela já rolada até eles (contatos muda a cada toque)
  const { contatos } = useLocalSearchParams<{ contatos?: string }>();
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const yContatos = useRef<number | null>(null);
  const atendido = useRef<string | undefined>(undefined);
  const irAosContatos = () => {
    if (!contatos || atendido.current === contatos || yContatos.current === null) return;
    atendido.current = contatos;
    rolagem.current?.scrollTo({ y: yContatos.current, animated: false });
  };
  useEffect(irAosContatos);

  return (
    <ScrollView ref={rolagem} contentContainerStyle={{ paddingTop: desktop ? 24 : insets.top + 12, paddingHorizontal: m, paddingBottom: 40, ...(desktop && { maxWidth: 900 }) }}>
      <Text style={st.h1}>{desktop ? tr('Configurações') : tr('Menu')}</Text>

      <View style={st.banner}>
        <ArteGamer />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <LogoEmpresa tamanho={64} raio={14} />
          <View style={{ flex: 1 }}>
            <Text style={st.bannerTitulo} numberOfLines={2}>{loja.nome || 'Assistência ML'}</Text>
            {!!loja.slogan && <Text style={st.bannerSub} numberOfLines={2}>{loja.slogan}</Text>}
          </View>
        </View>
      </View>

      {desktop && <AparenciaIdioma />}

      {empresas.length > 1 && (
        <Card style={{ paddingVertical: 4, marginTop: 12 }}>
          <ItemMenu
            icon="swap-horizontal"
            titulo={tr('Trocar de empresa')}
            desc={tr('Aberta: {0} · {1} empresas', loja.nome || empresa, empresas.length)}
            onPress={() => router.push('/trocar-empresa')}
          />
        </Card>
      )}

      {/* no computador estes atalhos ficam no menu lateral */}
      {!desktop && (
        <>
          <CartaoMenu titulo={tr('Vendas')} itens={menuVendas} />

          {usaOrdens && (
            <>
              <Titulo>{tr('Ordens de serviço')}</Titulo>
              <Card style={{ paddingVertical: 4 }}>
                {pode('ordens.editar') && <ItemMenu icon="add-circle-outline" titulo={tr('Nova OS')} desc={tr('Registrar a entrada de um equipamento')} onPress={() => router.push('/ordem/nova')} />}
                <ItemMenu icon="folder-open-outline" titulo={tr('Em aberto')} desc={contarOs(abertas)} onPress={() => router.push({ pathname: '/ordens', params: { filtro: 'abertas' } })} borda={pode('ordens.editar')} />
                <ItemMenu icon="alert-circle-outline" titulo={tr('Atrasadas')} desc={contarOs(ordens.filter(estaAtrasada).length)} onPress={() => router.push({ pathname: '/ordens', params: { filtro: 'atrasadas' } })} borda />
                <ItemMenu icon="checkmark-done-outline" titulo={tr('Prontas para retirada')} desc={contarOs(ordens.filter((o) => o.status === 'pronto').length)} onPress={() => router.push({ pathname: '/ordens', params: { filtro: 'pronto' } })} borda />
                {pode('ordens.etiquetas') && (
                  <ItemMenu icon="pricetags-outline" titulo={tr('Modelos de etiqueta')} desc={tr('Imagem de fundo, cores e tamanho')} onPress={() => router.push('/etiquetas')} borda />
                )}
              </Card>
            </>
          )}

          <CartaoMenu titulo={tr('Cadastros')} itens={menuCadastros} />

          {ehAdmin && (
            <>
              <Titulo>{tr('Administração')}</Titulo>
              <Card style={{ paddingVertical: 4 }}>
                <ItemMenu icon="storefront-outline" titulo={tr('Minha empresa')} desc={tr('Nome, logo, documentos e ordens de serviço')} onPress={() => router.push('/loja')} />
              </Card>

              <Titulo>{tr('Cadastro admin')}</Titulo>
              <Card style={{ paddingVertical: 4 }}>
                <ItemMenu
                  icon="person-add-outline"
                  titulo={tr('Usuários')}
                  desc={equipeDisponivel ? ehAdminGeral ? tr('Cadastrar usuários em qualquer empresa') : tr('Cadastrar usuários da sua empresa') : tr('Requer o script de equipe no Supabase')}
                  onPress={() => router.push('/usuarios')}
                />
                {ehAdminGeral && (
                  <ItemMenu
                    icon="business-outline"
                    titulo={tr('Empresas')}
                    desc={tr('Criar, editar, excluir e ver os usuários de cada uma')}
                    onPress={() => router.push('/empresas')}
                    borda
                  />
                )}
              </Card>
            </>
          )}
        </>
      )}

      {/* também no computador: só o administrador vê */}
      {ehAdmin && (
        <>
          <Titulo>{tr('Níveis de acesso')}</Titulo>
          <Card style={{ paddingVertical: 4 }}>
            <ItemMenu icon="key-outline" titulo={tr('Níveis de acesso')} desc={tr('O que cada nível de usuário pode ou não fazer')} onPress={() => router.push('/acessos')} />
            <ItemMenu icon="list-outline" titulo={tr('Registro de ações')} desc={tr('Quem fez o quê e quando')} onPress={() => router.push('/registro')} borda />
          </Card>
        </>
      )}

      {!desktop && <AparenciaIdioma />}

      <View onLayout={(e) => { yContatos.current = e.nativeEvent.layout.y; irAosContatos(); }}>
        <Titulo>{tr('Contatos')}</Titulo>
        <Card style={{ paddingVertical: 4 }}>
          <View style={st.perfil}>
            <Image
              source={require('../../../assets/perfil.png')}
              style={st.foto}
              contentFit="cover"
              contentPosition={{ top: '20%' }}
              accessibilityLabel={tr('Foto de Marcel Lisboa')}
            />
            <View style={{ flex: 1 }}>
              <Text style={st.perfilNome}>Marcel Lisboa</Text>
              <Text style={st.perfilCargo}>{tr('Técnico responsável · Drones & Video Games')}</Text>
            </View>
          </View>
          <ItemContato borda icon="logo-instagram" cor="#E1306C" titulo="Instagram" valor={`@${CONTATO.instagram}`} url={LINKS.instagram} />
          <ItemContato icon="logo-whatsapp" cor="#25D366" titulo="WhatsApp" valor={celularFormatado()} url={LINKS.whatsapp} borda />
          <ItemContato icon="call" cor={colors.primary} titulo={tr('Celular')} valor={celularFormatado()} url={LINKS.telefone} borda />
          <ItemContato icon="mail" cor={colors.info} titulo={tr('E-mail')} valor={CONTATO.email} url={LINKS.email} borda />
        </Card>
      </View>

      <Titulo>{tr('Seus dados')}</Titulo>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {pode('vendas.ver') && <Num n={vendas.length} label={tr('Vendas')} />}
        {usaOrdens && <Num n={ordens.length} label={tr('Ordens')} />}
        {pode('clientes.ver') && <Num n={clientes.length} label={tr('Clientes')} />}
        {pode('agenda.ver') && <Num n={agendamentos.length} label={tr('Agendamentos')} />}
      </Card>

      <Titulo>{tr('Lembretes')}</Titulo>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Ionicons name="notifications-outline" size={20} color={colors.primary} />
          <Text style={{ color: colors.textSec, flex: 1, lineHeight: 20 }}>
            {usaOrdens
              ? tr('O app avisa antes de cada agendamento (no horário que você escolher) e às 8h do dia da previsão de entrega de cada OS.')
              : tr('O app avisa antes de cada agendamento, no horário que você escolher.')}
          </Text>
        </View>
        <Botao
          label={tr('Permitir notificações')}
          variante="secundario"
          icon="notifications"
          onPress={async () => {
            const ok = await prepararNotificacoes();
            Alert.alert(ok ? tr('Tudo certo!') : tr('Notificações bloqueadas'), ok ? tr('Os lembretes estão ativos.') : tr('Ative as notificações do app nas configurações do aparelho.'));
          }}
        />
      </Card>

      <OpcaoBiometria />

      <Titulo>{tr('Conta')}</Titulo>
      <Card style={{ gap: 10 }}>
        <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr('Conectado como')}</Text>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{user?.email}</Text>
        <Text style={{ color: ehAdmin ? colors.primary : colors.textSec, fontWeight: '700' }}>
          {ehAdminGeral ? tr('Administrador geral') : ehAdmin ? tr('Administrador') : nomeNivel || tr('Usuário')}
          {empresa ? ` · ${empresa}` : ''}
        </Text>
        <Botao label={tr('Trocar senha')} variante="secundario" icon="key-outline" onPress={() => router.push('/senha')} />
        <Text style={st.nota}>
          {tr('Seus dados ficam salvos na nuvem. Entre com a mesma conta em outro aparelho para ver os mesmos clientes, ordens e vendas.')}
        </Text>
        <Botao
          label={tr('Sair da conta')}
          variante="perigo"
          icon="log-out-outline"
          onPress={() => confirmar(tr('Sair da conta'), tr('Seus dados continuam salvos na nuvem. Para ver de novo, é só entrar.'), sair)}
        />
      </Card>

      <Text style={[st.nota, { textAlign: 'center', marginTop: 24 }]}>
        {tr('Versão ')}{Constants.expoConfig?.version ?? '1.0.0'}
      </Text>
    </ScrollView>
  );
}

type ItemDoMenu = { icon: keyof typeof Ionicons.glyphMap; titulo: string; desc: string; href: Href };

/** Título e cartão com os itens do assunto; sem nenhum item liberado, não aparece. */
function CartaoMenu({ titulo, itens }: { titulo: string; itens: ItemDoMenu[] }) {
  if (!itens.length) return null;
  return (
    <>
      <Titulo>{titulo}</Titulo>
      <Card style={{ paddingVertical: 4 }}>
        {itens.map((i, n) => (
          <ItemMenu key={i.titulo} icon={i.icon} titulo={i.titulo} desc={i.desc} onPress={() => router.push(i.href)} borda={n > 0} />
        ))}
      </Card>
    </>
  );
}

function ItemMenu({ icon, titulo, desc, onPress, borda }: { icon: keyof typeof Ionicons.glyphMap; titulo: string; desc: string; onPress: () => void; borda?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.contato, borda && st.contatoBorda, pressed && { opacity: 0.7 }]}>
      <View style={[st.contatoIcone, { backgroundColor: colors.primary + '18' }]}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{titulo}</Text>
        <Text style={{ color: colors.textSec, fontSize: 12 }}>{desc}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

function ItemContato({
  icon, cor, titulo, valor, url, borda,
}: {
  icon: keyof typeof Ionicons.glyphMap; cor: string; titulo: string; valor: string; url: string; borda?: boolean;
}) {
  return (
    <Pressable
      onPress={() => Linking.openURL(url)}
      style={({ pressed }) => [st.contato, borda && st.contatoBorda, pressed && { opacity: 0.7 }]}
      accessibilityLabel={`${titulo}: ${valor}`}
    >
      <View style={[st.contatoIcone, { backgroundColor: cor + '22' }]}>
        <Ionicons name={icon} size={20} color={cor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textSec, fontSize: 12 }}>{titulo}</Text>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{valor}</Text>
      </View>
      <Ionicons name="open-outline" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

function Num({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ color: colors.primary, fontSize: 24, fontWeight: '800' }}>{n}</Text>
      <Text style={{ color: colors.textSec, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const st = criarEstilos(() => ({
  h1: { color: colors.text, fontSize: 26, fontWeight: '800', marginBottom: 12 },
  banner: { height: 170, borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'flex-end', padding: 16, borderWidth: 1, borderColor: colors.primary + '55' },
  bannerTitulo: { color: colors.text, fontSize: 22, fontWeight: '800' },
  bannerSub: { color: colors.textSec, fontSize: 13 },
  nota: { color: colors.textMuted, fontSize: 12, marginTop: 8 },
  perfil: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  foto: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: colors.primary },
  perfilNome: { color: colors.text, fontSize: 18, fontWeight: '800' },
  perfilCargo: { color: colors.textSec, fontSize: 13, marginTop: 2 },
  contato: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  contatoBorda: { borderTopWidth: 1, borderTopColor: colors.border },
  contatoIcone: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
}));
