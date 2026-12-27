import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Badge, Botao, Card, Titulo } from '../../components/ui';
import { listarMembros, listarNiveis, useConta } from '../../lib/conta';
import type { Nivel } from '../../lib/acessos';
import { mensagemErro } from '../../lib/supabase';
import type { Membro } from '../../lib/types';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

// Usuários de uma empresa (sem parâmetro, a aberta).
export default function Usuarios() {
  const { ehAdmin, ehAdminGeral, dono, email, empresa: nomeMinhaEmpresa } = useConta();
  const params = useLocalSearchParams<{ empresa?: string; nome?: string }>();
  const empresa = params.empresa || dono;
  const nomeEmpresa = empresa === dono ? nomeMinhaEmpresa : params.nome ?? '';
  const [lista, setLista] = useState<Membro[] | null>(null);
  const [niveis, setNiveis] = useState<Nivel[]>([]);
  const [erro, setErro] = useState('');

  const carregar = useCallback(() => {
    if (!empresa) return;
    Promise.all([listarMembros(empresa), listarNiveis()])
      .then(([l, n]) => {
        setLista(l);
        setNiveis(n?.filter((x) => x.empresa === empresa) ?? []);
        setErro('');
      })
      .catch((e) => setErro(mensagemErro(e)));
  }, [empresa]);

  useFocusEffect(carregar);

  // o administrador geral entra em todas as empresas sem ter cadastro nelas: a lista mostra a pessoa mesmo assim
  const geralSemCadastro = ehAdminGeral && !!lista && !lista.some((m) => m.email === email);

  if (!ehAdmin) {
    return (
      <View style={st.centro}>
        <Ionicons name="lock-closed" size={40} color={colors.textSec} />
        <Text style={st.restrito}>{tr('Somente o administrador pode gerenciar usuários.')}</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: nomeEmpresa ? tr('Usuários · {0}', nomeEmpresa) : tr('Usuários') }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Botao
          label={tr('Adicionar usuário')}
          icon="person-add"
          onPress={() => router.push({ pathname: '/usuarios/novo', params: { empresa: empresa ?? '', admin: lista?.length === 0 ? '1' : '' } })}
        />

        {empresa === dono && <Botao label={tr('Níveis de acesso')} variante="secundario" icon="key-outline" onPress={() => router.push('/acessos')} style={{ marginTop: 10 }} />}

        <Titulo>{tr('Usuários da empresa')}</Titulo>
        {!!erro && (
          <Card style={{ borderColor: colors.warning }}>
            <Text style={{ color: colors.warning, lineHeight: 20 }}>{erro}</Text>
          </Card>
        )}
        {!erro && lista === null && <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />}
        {!erro && lista?.length === 0 && (
          <Card>
            <Text style={{ color: colors.textSec }}>{tr('Nenhum usuário cadastrado. Toque em “Adicionar usuário”.')}</Text>
          </Card>
        )}
        {geralSemCadastro && (
          <Card style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={st.avatar}>
                <Ionicons name="shield-checkmark" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>{email}{tr(' (você)')}</Text>
                <Badge label={tr('Administrador geral')} color={colors.primary} />
                <Text style={{ color: colors.textSec, fontSize: 12, lineHeight: 17 }}>{tr('Entra em todas as empresas, sem precisar de cadastro em cada uma.')}</Text>
              </View>
            </View>
          </Card>
        )}
        {lista && lista.length > 0 && (
          <Card style={{ paddingVertical: 4 }}>
            {lista.map((m, k) => (
              <Pressable key={m.id} onPress={() => router.push({ pathname: '/usuarios/editar', params: { email: m.email, empresa: empresa ?? '' } })}
                accessibilityRole="button"
                style={({ pressed }) => [k > 0 && st.borda, pressed && { opacity: 0.7 }]}>
                <Linha m={m} nivel={niveis.find((n) => n.id === m.nivel)?.nome ?? tr('Usuário')} voce={m.email === email} />
              </Pressable>
            ))}
          </Card>
        )}
        <Text style={st.nota}>
          {tr('Toque em um usuário para escolher as empresas e o nível de acesso dele, gerar nova senha ou remover o acesso. Administradores fazem tudo no app; os outros, o que o nível deles permite.')}
        </Text>
      </ScrollView>
    </>
  );
}

function Linha({ m, nivel, voce }: { m: Membro; nivel: string; voce: boolean }) {
  const { nome, email, admin, ativo, trocarSenha } = m;
  return (
    <View style={st.linha}>
      <View style={st.avatar}>
        <Ionicons name={admin ? 'shield-checkmark' : 'person'} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>
          {nome || email}
          {voce ? tr(' (você)') : ''}
        </Text>
        {!!nome && <Text style={{ color: colors.textSec, fontSize: 12 }} numberOfLines={1}>{email}</Text>}
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Badge label={admin ? tr('Administrador') : nivel} color={admin ? colors.primary : colors.textSec} />
          {m.dono && <Badge label={tr('Dono da empresa')} color={colors.good} icon="star-outline" />}
          {!ativo && <Badge label={tr('Desativado')} color={colors.critical} icon="close-circle-outline" />}
          {ativo && trocarSenha && <Badge label={tr('Senha provisória')} color={colors.warning} icon="key-outline" />}
        </View>
      </View>
    </View>
  );
}

const st = criarEstilos(() => ({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  restrito: { color: colors.textSec, textAlign: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  borda: { borderTopWidth: 1, borderTopColor: colors.border },
  avatar: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center' },
  nota: { color: colors.textMuted, fontSize: 12, marginTop: 12, lineHeight: 18 },
}));
