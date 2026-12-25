import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SemAcesso } from '../../components/ComAcesso';
import { AvisoNiveis } from '../../components/Niveis';
import { Botao, Card, Titulo } from '../../components/ui';
import { AREAS, NIVEL_PADRAO, type Nivel, PERMISSOES_PADRAO } from '../../lib/acessos';
import { listarMembros, listarNiveis, useConta } from '../../lib/conta';
import { tr } from '../../lib/idioma';
import { useDados } from '../../lib/store';
import { mensagemErro } from '../../lib/supabase';
import type { Membro } from '../../lib/types';
import { colors } from '../../theme';

/** Níveis de acesso da empresa aberta. Só o administrador vê. */
export default function Niveis() {
  const { ehAdmin, dono } = useConta();
  const { loja } = useDados();
  /** niveis null = script do banco não rodado */
  const [dados, setDados] = useState<{ niveis: Nivel[] | null; membros: Membro[] } | null>(null);
  const [erro, setErro] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!dono || !ehAdmin) return;
      Promise.all([listarNiveis(), listarMembros(dono)])
        .then(([niveis, membros]) => {
          setDados({ niveis: niveis && niveis.filter((n) => n.empresa === dono), membros });
          setErro('');
        })
        .catch((e) => setErro(mensagemErro(e)));
    }, [dono, ehAdmin]),
  );

  if (!ehAdmin) return <SemAcesso texto={tr('Somente o administrador pode alterar os níveis de acesso.')} />;

  const areas = AREAS.filter((a) => a.id !== 'ordens' || loja.usaOrdens !== false);
  const resumo = (permissoes: readonly string[]) => {
    const abertas = areas.filter((a) => permissoes.includes(a.acoes[0].id)).map((a) => tr(a.nome));
    return abertas.length ? abertas.join(', ') : tr('Nenhuma função liberada');
  };
  const pessoas = (nivel: string | null) => {
    const n = dados?.membros.filter((m) => !m.admin && m.nivel === nivel).length ?? 0;
    return n === 1 ? tr('1 usuário') : tr('{0} usuários', n);
  };
  const abrir = (id?: string) => router.push({ pathname: '/acessos/nivel', params: id ? { id } : {} });

  const padrao = dados?.niveis?.find((n) => n.id === NIVEL_PADRAO);
  const outros = dados?.niveis?.filter((n) => n.id !== NIVEL_PADRAO) ?? [];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Text style={{ color: colors.textSec, lineHeight: 20, marginBottom: 12 }}>
        {tr('Cada nível diz o que a pessoa pode ou não fazer em {0}. Escolha o nível de cada um em Usuários.', loja.nome || tr('sua empresa'))}
      </Text>
      {!!erro && <Card style={{ borderColor: colors.warning }}><Text style={{ color: colors.warning, lineHeight: 20 }}>{erro}</Text></Card>}
      {!erro && !dados && <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />}
      {dados && !dados.niveis && <AvisoNiveis />}
      {!!dados?.niveis && (
        <>
          <Botao label={tr('Novo nível')} icon="add" onPress={() => abrir()} />
          <Titulo>{tr('Níveis de acesso')}</Titulo>
          <Card style={{ paddingVertical: 4 }}>
            <Item icone="shield-checkmark" nome={tr('Administrador')} desc={tr('Faz tudo na empresa, inclusive usuários, níveis e impostos')} />
            <Item icone="person" nome={tr('Usuário (padrão)')} desc={resumo(padrao?.permissoes ?? PERMISSOES_PADRAO)} qtd={pessoas(null)} onPress={() => abrir(NIVEL_PADRAO)} />
            {outros.map((n) => (
              <Item key={n.id} icone="key" nome={n.nome} desc={resumo(n.permissoes)} qtd={pessoas(n.id)} onPress={() => abrir(n.id)} />
            ))}
          </Card>
          <Botao label={tr('Ver usuários')} variante="secundario" icon="people-outline" onPress={() => router.push('/usuarios')} style={{ marginTop: 12 }} />
        </>
      )}
    </ScrollView>
  );
}

function Item({ icone, nome, desc, qtd, onPress }: { icone: keyof typeof Ionicons.glyphMap; nome: string; desc: string; qtd?: string; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
        !!onPress && { borderTopWidth: 1, borderTopColor: colors.border },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icone} size={20} color={colors.primary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{nome}</Text>
        <Text style={{ color: colors.textSec, fontSize: 12, lineHeight: 17 }}>{desc}</Text>
      </View>
      {!!qtd && <Text style={{ color: colors.textSec, fontSize: 12 }}>{qtd}</Text>}
      {!!onPress && <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />}
    </Pressable>
  );
}
