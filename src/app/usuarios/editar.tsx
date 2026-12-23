import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text } from 'react-native';
import { EscolhaEmpresas } from '../../components/EscolhaEmpresas';
import { Botao, Card, Titulo } from '../../components/ui';
import {
  ADMIN_PRINCIPAL, alterarMembro, definirAcessos, gerarSenhaProvisoria, listarAcessosDe, listarEmpresas, type Papel,
  redefinirSenha, useConta,
} from '../../lib/conta';
import { mensagemErro } from '../../lib/supabase';
import type { Empresa, Membro } from '../../lib/types';
import { colors } from '../../theme';
import { tr } from '../../lib/idioma';

type Acesso = Membro & { empresa: string };

const papelDe = (a: Acesso | undefined): Papel => (!a ? 'nenhum' : a.admin ? 'admin' : 'usuario');

// Usuário já cadastrado: empresas em que entra, permissão em cada uma, senha provisória e desativação.
export default function EditarUsuario() {
  const { ehAdmin, email: meuEmail } = useConta();
  const { email = '', empresa = '' } = useLocalSearchParams<{ email: string; empresa: string }>();
  const [dados, setDados] = useState<{ empresas: Empresa[]; acessos: Acesso[] } | null>(null);
  const [papeis, setPapeis] = useState<Record<string, Papel>>({});
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [l, acessos] = await Promise.all([listarEmpresas(), listarAcessosDe(email)]);
      const minhas = new Set(l.map((e) => e.id));
      setDados({ empresas: [...l.filter((e) => e.id === empresa), ...l.filter((e) => e.id !== empresa)], acessos: acessos.filter((a) => minhas.has(a.empresa)) });
      setPapeis(Object.fromEntries(acessos.map((a) => [a.empresa, papelDe(a)])));
      setErro('');
    } catch (e) {
      setErro(mensagemErro(e));
    }
  }, [email, empresa]);

  useEffect(() => {
    Promise.resolve().then(carregar);
  }, [carregar]);

  if (!ehAdmin) {
    return <Text style={{ color: colors.textSec, padding: 24, textAlign: 'center' }}>{tr('Somente administradores podem alterar usuários.')}</Text>;
  }
  if (!dados) {
    return erro ? (
      <Text style={{ color: colors.warning, padding: 24, textAlign: 'center' }}>{erro}</Text>
    ) : (
      <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
    );
  }

  const { empresas, acessos } = dados;
  const daEmpresa = acessos.find((a) => a.empresa === empresa);
  const nomeEmpresa = empresas.find((e) => e.id === empresa)?.nome ?? '';
  const voce = email === meuEmail;
  const fixo = voce ? tr('Você não pode alterar o próprio acesso.') : email === ADMIN_PRINCIPAL ? tr('O administrador geral entra em todas as empresas e não pode ser alterado.') : '';

  const fazer = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert(tr('Não foi possível alterar'), mensagemErro(e));
    } finally {
      setOcupado(false);
    }
  };

  const salvar = () => {
    const mudou = empresas
      .map((e) => ({ empresa: e.id, papel: papeis[e.id] ?? 'nenhum', antes: papelDe(acessos.find((a) => a.empresa === e.id)), nome: e.nome }))
      .filter((x) => x.papel !== x.antes);
    if (!mudou.length) return router.back();
    const gravar = () =>
      fazer(async () => {
        await definirAcessos({ nome: acessos[0]?.nome ?? '', email, senha: null, acessos: mudou.map(({ empresa: id, papel }) => ({ empresa: id, papel })) });
        router.back();
      });
    const perde = mudou.filter((x) => x.papel === 'nenhum').map((x) => x.nome);
    if (!perde.length) return gravar();
    Alert.alert(tr('Remover acesso'), tr('{0} deixará de acessar: {1}.', email, perde.join(', ')), [
      { text: tr('Cancelar'), style: 'cancel' },
      { text: tr('Remover'), style: 'destructive', onPress: gravar },
    ]);
  };

  const novaSenha = () => {
    const alvo = daEmpresa ?? acessos[0];
    if (!alvo) return;
    const senha = gerarSenhaProvisoria();
    Alert.alert(tr('Nova senha provisória'), tr('Gerar a senha provisória "{0}" para {1}? A senha atual deixa de funcionar.', senha, email), [
      { text: tr('Cancelar'), style: 'cancel' },
      {
        text: tr('Gerar'),
        onPress: () =>
          fazer(async () => {
            await redefinirSenha(alvo.id, senha);
            Alert.alert(tr('Senha redefinida'), tr('Passe para {0}:\n\nSenha provisória: {1}\n\nNo próximo acesso a pessoa cria a própria senha.', email, senha));
          }),
      },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Card>
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 17 }}>{acessos[0]?.nome || email}</Text>
        <Text style={{ color: colors.textSec, marginTop: 2 }}>{email}</Text>
        {daEmpresa && !daEmpresa.ativo && <Text style={{ color: colors.critical, marginTop: 6 }}>{tr('Acesso desativado em ')}{nomeEmpresa}</Text>}
        {!!fixo && <Text style={{ color: colors.textSec, marginTop: 10, lineHeight: 20 }}>{fixo}</Text>}
      </Card>

      {!fixo && (
        <>
          <Titulo>{tr('Empresas com acesso')}</Titulo>
          <Card>
            <EscolhaEmpresas empresas={empresas} papeis={papeis} onChange={setPapeis} travadas={acessos.filter((a) => a.dono).map((a) => a.empresa)} />
          </Card>
          {ocupado ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
          ) : (
            <>
              <Botao label={tr('Salvar acessos')} icon="checkmark" onPress={salvar} style={{ marginTop: 16 }} />
              <Botao label={tr('Gerar nova senha provisória')} variante="secundario" icon="key-outline" onPress={novaSenha} style={{ marginTop: 10 }} />
              {daEmpresa && !daEmpresa.dono && (
                <Botao
                  label={daEmpresa.ativo ? tr('Desativar acesso em {0}', nomeEmpresa) : tr('Reativar acesso em {0}', nomeEmpresa)}
                  variante="secundario"
                  icon={daEmpresa.ativo ? 'pause-circle-outline' : 'play-circle-outline'}
                  onPress={() => fazer(async () => {
                    await alterarMembro(daEmpresa.id, { ativo: !daEmpresa.ativo });
                    await carregar();
                  })}
                  style={{ marginTop: 10 }}
                />
              )}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}
