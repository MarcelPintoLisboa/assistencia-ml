import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { EscolhaEmpresas } from '../../components/EscolhaEmpresas';
import { Botao, Campo, Card, Rotulo } from '../../components/ui';
import { definirAcessos, gerarSenhaProvisoria, listarEmpresas, type Papel, useConta } from '../../lib/conta';
import { mensagemErro } from '../../lib/supabase';
import type { Empresa } from '../../lib/types';
import { colors } from '../../theme';
import { tr } from '../../lib/idioma';

// Cadastra uma pessoa (e-mail + senha provisória) e diz em quais empresas ela entra.
// empresa = já vem marcada; admin=1 marca como administrador.
export default function NovoAcesso() {
  const { ehAdmin, dono } = useConta();
  const params = useLocalSearchParams<{ empresa?: string; admin?: string }>();
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null);
  const [papeis, setPapeis] = useState<Record<string, Papel>>(
    params.empresa ? { [params.empresa]: params.admin === '1' ? 'admin' : 'usuario' } : {},
  );
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState(gerarSenhaProvisoria);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const primeira = params.empresa ?? dono;
    listarEmpresas()
      .then((l) => {
        setEmpresas([...l.filter((e) => e.id === primeira), ...l.filter((e) => e.id !== primeira)]);
        if (l.length === 1) setPapeis((p) => (p[l[0].id] ? p : { [l[0].id]: 'usuario' }));
      })
      .catch((e) => setErro(mensagemErro(e)));
  }, [params.empresa, dono]);

  if (!ehAdmin) {
    return <Text style={{ color: colors.textSec, padding: 24, textAlign: 'center' }}>{tr('Somente administradores podem cadastrar usuários.')}</Text>;
  }

  const salvar = async () => {
    setErro('');
    const acessos = Object.entries(papeis).filter(([, p]) => p !== 'nenhum').map(([empresa, papel]) => ({ empresa, papel }));
    if (!nome.trim()) return setErro(tr('Informe o nome da pessoa.'));
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErro(tr('Informe um e-mail válido.'));
    if (senha.length < 6) return setErro(tr('A senha provisória precisa ter pelo menos 6 caracteres.'));
    if (!acessos.length) return setErro(tr('Escolha pelo menos uma empresa.'));
    setEnviando(true);
    try {
      const r = await definirAcessos({ nome, email, senha, acessos });
      const quem = email.trim().toLowerCase();
      const msg = r.jaTinhaConta
        ? tr('{0} já tinha login na ML Softwares. O acesso foi liberado e a pessoa entra com a senha que já usa.', quem)
        : tr('Passe para a pessoa:\n\nE-mail: {0}\nSenha provisória: {1}\n\nNo primeiro acesso ela cria a própria senha.', quem, senha);
      Alert.alert(tr('Acesso liberado'), msg);
      router.back();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Campo label={tr('Nome da pessoa *')} value={nome} onChangeText={setNome} placeholder={tr('Nome do usuário')} />
          <Campo label={tr('E-mail (login) *')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <Campo label={tr('Senha provisória *')} value={senha} onChangeText={setSenha} autoCapitalize="none" autoCorrect={false} placeholder={tr('Mínimo de 6 caracteres')} />
          <Botao label={tr('Gerar outra senha')} variante="secundario" icon="refresh" onPress={() => setSenha(gerarSenhaProvisoria())} />
        </Card>

        <Card style={{ marginTop: 12 }}>
          <Rotulo>{tr('Empresas com acesso *')}</Rotulo>
          {empresas ? (
            <EscolhaEmpresas empresas={empresas} papeis={papeis} onChange={setPapeis} />
          ) : (
            !erro && <ActivityIndicator color={colors.primary} style={{ alignSelf: 'flex-start', marginVertical: 12 }} />
          )}
        </Card>
        {!!erro && <Text style={{ color: colors.critical, fontWeight: '600', marginTop: 14 }}>{erro}</Text>}
        {enviando ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : (
          <Botao label={tr('Liberar acesso')} icon="person-add" onPress={salvar} style={{ marginTop: 20 }} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
