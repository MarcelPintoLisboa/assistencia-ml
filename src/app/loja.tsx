import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { CampoDocumento } from '../components/CampoDocumento';
import { FaltaPreencher, useObrigatorios } from '../components/Obrigatorios';
import { erroDocumento } from '../lib/cpfCnpj';
import { OpcaoOrdens } from '../components/OpcaoOrdens';
import { Botao, Campo, Card, Titulo } from '../components/ui';
import { LOJA_PADRAO } from '../lib/documentos';
import { escolherImagem } from '../lib/imagens';
import { useDados } from '../lib/store';
import type { DadosLoja } from '../lib/types';
import { colors, radius } from '../theme';
import { tr } from '../lib/idioma';

export default function Loja() {
  const { loja, salvarLoja, ehAdmin } = useDados();
  const [l, setL] = useState<DadosLoja>(loja);
  const obrigatorios = useObrigatorios({
    nome: !l.nome?.trim() && { nome: tr('Nome da empresa'), msg: tr('Informe o nome da empresa.') },
    documento: !!erroDocumento(l.documento, loja.documento, 'cnpj') && { nome: 'CNPJ', msg: erroDocumento(l.documento, loja.documento, 'cnpj') },
  });
  if (!ehAdmin) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <Ionicons name="lock-closed" size={40} color={colors.textSec} />
        <Text style={{ color: colors.textSec, textAlign: 'center' }}>{tr('Somente o administrador pode alterar os dados da empresa.')}</Text>
      </View>
    );
  }
  const set = <K extends keyof DadosLoja>(k: K, v: DadosLoja[K]) => setL((x) => ({ ...x, [k]: v }));

  const pegarLogo = async () => {
    try {
      const img = await escolherImagem(500, true);
      if (img) set('logo', img);
    } catch {
      Alert.alert(tr('Ops'), tr('Não foi possível abrir a galeria.'));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: tr('Empresa e documentos') }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.textSec, lineHeight: 20 }}>
          {tr('O nome, o slogan e o logo aparecem no topo do menu e do painel para todos os usuários desta empresa. Também aparecem em todos os documentos (orçamento, fichas de entrada, saída e envio, ordem de venda), no relatório de indicadores e nas etiquetas que não têm logo próprio.')}
        </Text>

        <Titulo>{tr('Logo da empresa')}</Titulo>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable
            onPress={pegarLogo}
            style={{ width: 110, height: 70, borderRadius: radius.sm, backgroundColor: '#fff', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
          >
            {l.logo ? (
              <Image source={{ uri: l.logo }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
            ) : (
              <Ionicons name="image-outline" size={28} color={colors.neon} />
            )}
          </Pressable>
          <View style={{ flex: 1, gap: 8 }}>
            <Pressable onPress={pegarLogo} hitSlop={6}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>{l.logo ? tr('Trocar logo') : tr('Escolher logo')}</Text>
            </Pressable>
            {l.logo && (
              <Pressable onPress={() => set('logo', null)} hitSlop={6}>
                <Text style={{ color: colors.critical, fontWeight: '700' }}>{tr('Remover')}</Text>
              </Pressable>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Switch
                value={l.marcaDagua}
                onValueChange={(v) => set('marcaDagua', v)}
                trackColor={{ true: colors.primaryDim, false: colors.border }}
                thumbColor={l.marcaDagua ? colors.primary : colors.textMuted}
              />
              <Text style={{ color: colors.textSec, fontSize: 13, flex: 1 }}>{tr('Marca d’água no fundo')}</Text>
            </View>
          </View>
        </Card>

        <Titulo>{tr('Cabeçalho')}</Titulo>
        <Card>
          <Campo label={`${tr('Nome da empresa')} *`} erro={obrigatorios.erro('nome')} value={l.nome} onChangeText={(t) => set('nome', t)} />
          <Campo label={tr('Slogan ou ramo (aparece embaixo do nome)')} placeholder={tr('Ex.: Drones & Video Games')} maxLength={60} value={l.slogan} onChangeText={(t) => set('slogan', t)} />
          <Campo label={tr('Endereço')} value={l.endereco} onChangeText={(t) => set('endereco', t)} />
          <Campo label={tr('Telefone')} value={l.telefone} onChangeText={(t) => set('telefone', t)} keyboardType="phone-pad" />
          <Campo label={tr('E-mail')} value={l.email} onChangeText={(t) => set('email', t)} autoCapitalize="none" keyboardType="email-address" />
          <Campo label="Instagram" value={l.instagram} onChangeText={(t) => set('instagram', t)} autoCapitalize="none" />
          <CampoDocumento label={tr('CNPJ (opcional)')} tipo="cnpj" valor={l.documento} onChange={(t) => set('documento', t)} erro={obrigatorios.erro('documento')} />
        </Card>

        <Titulo>{tr('Ordens de serviço')}</Titulo>
        <Card>
          <OpcaoOrdens valor={l.usaOrdens} disponivel={l.usaOrdens !== undefined} onChange={(v) => set('usaOrdens', v)} />
        </Card>

        <Titulo>{tr('Textos das fichas')}</Titulo>
        <Card>
          <Campo label={tr('Observações do orçamento (uma por linha)')} value={l.obsOrcamento} onChangeText={(t) => set('obsOrcamento', t)} multiline style={{ minHeight: 110 }} />
          <Campo label={tr('Termo de venda / garantia')} value={l.termoVenda} onChangeText={(t) => set('termoVenda', t)} multiline style={{ minHeight: 220 }} />
          <Pressable
            onPress={() => setL((x) => ({ ...x, obsOrcamento: LOJA_PADRAO.obsOrcamento, termoVenda: LOJA_PADRAO.termoVenda }))}
            hitSlop={6}
          >
            <Text style={{ color: colors.primary, fontWeight: '600' }}>{tr('Restaurar textos padrão')}</Text>
          </Pressable>
        </Card>

        <FaltaPreencher nomes={obrigatorios.nomes} />
        <Botao
          label={tr('Salvar')}
          icon="checkmark"
          onPress={async () => {
            if (!obrigatorios.conferir()) return;
            await salvarLoja(l);
            router.back();
          }}
          style={{ marginTop: 24 }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
