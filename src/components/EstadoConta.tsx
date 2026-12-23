import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { useConta } from '../lib/conta';
import { fmtDataHora } from '../lib/format';
import { relogioAtrasado } from '../lib/sessao';
import { mensagemErro, tituloErro } from '../lib/supabase';
import { colors, criarEstilos } from '../theme';
import { Botao } from './ui';
import { tr } from '../lib/idioma';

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
      Alert.alert(tr('Não foi possível concluir'), mensagemErro(e));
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
    titulo = tr('Relógio do aparelho atrasado');
    texto = tr('Este aparelho está marcando {0}. Acerte a data e a hora, de preferência no automático, e toque em Tentar de novo.', fmtDataHora(new Date().toISOString()));
  }
  if (!erro && situacao === 'desativado') {
    icone = 'lock-closed';
    titulo = tr('Acesso desativado');
    texto = tr('Seu acesso foi desativado pelo administrador da empresa. Fale com ele para reativar.');
  } else if (!erro) {
    icone = 'person-remove';
    titulo = tr('Sem acesso liberado');
    texto =
      tr('O e-mail {0} ainda não tem acesso ao Assistência ML. ', email) +
      tr('Peça ao administrador para liberar o seu acesso.');
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={st.tela}>
      <View style={st.icone}>
        <Ionicons name={icone} size={40} color={colors.primary} />
      </View>
      <Text style={st.titulo}>{tr(titulo)}</Text>
      <Text style={st.texto}>{texto}</Text>
      {ocupado ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <View style={{ width: '100%', maxWidth: 420, gap: 10, marginTop: 24 }}>
          <Botao label={tr('Tentar de novo')} icon="refresh" onPress={tentar} />
          <Botao label={tr('Sair da conta')} variante="secundario" icon="log-out-outline" onPress={sair} />
        </View>
      )}
    </ScrollView>
  );
}

const st = criarEstilos(() => ({
  tela: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  icone: {
    width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary + '18', marginBottom: 16,
  },
  titulo: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  texto: { color: colors.textSec, textAlign: 'center', marginTop: 8, lineHeight: 21 },
}));
