import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useConta } from '../lib/conta';
import { fmtDataHora } from '../lib/format';
import { relogioAtrasado } from '../lib/sessao';
import { mensagemErro, tituloErro } from '../lib/supabase';
import { colors } from '../theme';
import { Botao } from './ui';

// Telas entre o login e o app: e-mail sem acesso, acesso desativado ou erro ao ler a conta.
export function EstadoConta() {
  const { sair, session } = useAuth();
  const { erro, situacao, email, recarregarConta } = useConta();
  const [ocupado, setOcupado] = useState(false);

  const tentar = async () => {
    setOcupado(true);
    try {
      await recarregarConta();
    } catch (e) {
      Alert.alert('Não foi possível concluir', mensagemErro(e));
    } finally {
      setOcupado(false);
    }
  };

  let texto = mensagemErro(erro);
  let titulo = tituloErro(texto);
  let icone: keyof typeof Ionicons.glyphMap =
    titulo === 'Sem conexão' ? 'cloud-offline' : titulo === 'Sessão expirada' ? 'time-outline' : 'alert-circle-outline';
  if (erro && relogioAtrasado(session?.access_token)) {
    icone = 'time-outline';
    titulo = 'Relógio do aparelho atrasado';
    texto = `Este aparelho está marcando ${fmtDataHora(new Date().toISOString())}. Acerte a data e a hora, de preferência no automático, e toque em Tentar de novo.`;
  }
  if (!erro && situacao === 'desativado') {
    icone = 'lock-closed';
    titulo = 'Acesso desativado';
    texto = 'Seu acesso foi desativado pelo administrador da empresa. Fale com ele para reativar.';
  } else if (!erro) {
    icone = 'person-remove';
    titulo = 'Sem acesso liberado';
    texto =
      `O e-mail ${email} ainda não tem acesso ao Assistência ML. ` +
      'Peça ao administrador para liberar o seu acesso.';
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={st.tela}>
      <View style={st.icone}>
        <Ionicons name={icone} size={40} color={colors.primary} />
      </View>
      <Text style={st.titulo}>{titulo}</Text>
      <Text style={st.texto}>{texto}</Text>
      {ocupado ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <View style={{ width: '100%', maxWidth: 420, gap: 10, marginTop: 24 }}>
          <Botao label="Tentar de novo" icon="refresh" onPress={tentar} />
          <Botao label="Sair da conta" variante="secundario" icon="log-out-outline" onPress={sair} />
        </View>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  tela: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  icone: {
    width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary + '18', marginBottom: 16,
  },
  titulo: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  texto: { color: colors.textSec, textAlign: 'center', marginTop: 8, lineHeight: 21 },
});
