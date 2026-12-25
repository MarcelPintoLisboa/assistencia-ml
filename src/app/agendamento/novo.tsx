import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text } from 'react-native';
import { CampoData } from '../../components/CampoData';
import { FaltaPreencher, useObrigatorios } from '../../components/Obrigatorios';
import { Botao, Campo, Card, Chips, Rotulo, s as ui } from '../../components/ui';
import { LEMBRETES, TIPO_AG } from '../../lib/format';
import { useDados } from '../../lib/store';
import type { TipoAgendamento } from '../../lib/types';
import { colors } from '../../theme';
import { tr } from '../../lib/idioma';

export default function NovoAgendamento() {
  const params = useLocalSearchParams<{ id?: string; data?: string; ordemId?: string }>();
  const { agendamentos, clientes, ordens, salvarAgendamento, removerAgendamento, pode } = useDados();
  const atual = params.id ? agendamentos.find((a) => a.id === params.id) : undefined;
  const ordemInicial = params.ordemId ? ordens.find((o) => o.id === params.ordemId) : undefined;

  const [titulo, setTitulo] = useState(
    atual?.titulo ?? (ordemInicial ? tr('Entrega OS #{0} — {1} {2}', ordemInicial.numero, ordemInicial.marca, ordemInicial.modelo) : ''),
  );
  const [tipo, setTipo] = useState<TipoAgendamento>(atual?.tipo ?? (ordemInicial ? 'entrega' : 'visita'));
  const [data, setData] = useState<string | null>(
    atual?.data ?? params.data ?? (() => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); return d.toISOString(); })(),
  );
  const [lembrete, setLembrete] = useState(atual?.lembreteMin ?? 60);
  const [clienteId, setClienteId] = useState<string | null>(atual?.clienteId ?? ordemInicial?.clienteId ?? null);
  const [ordemId] = useState<string | null>(atual?.ordemId ?? ordemInicial?.id ?? null);
  const [notas, setNotas] = useState(atual?.notas ?? '');

  const obrigatorios = useObrigatorios({
    titulo: !titulo.trim() && { nome: tr('Título') },
    data: !data && { nome: tr('Data e hora') },
  });

  const salvar = async () => {
    if (!obrigatorios.conferir() || !data) return;
    await salvarAgendamento({
      id: atual?.id,
      titulo: titulo.trim(),
      tipo,
      data,
      lembreteMin: lembrete,
      clienteId,
      ordemId,
      notas: notas.trim(),
      concluido: atual?.concluido ?? false,
    });
    router.back();
  };

  const excluir = async () => {
    if (!atual) return;
    await removerAgendamento(atual.id);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: atual ? (pode('agenda.editar') ? tr('Editar agendamento') : tr('Agendamento')) : tr('Novo agendamento') }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card style={pode('agenda.editar') ? undefined : { pointerEvents: 'none' }}>
          <Rotulo>{tr('Tipo')}</Rotulo>
          <Chips
            opcoes={(Object.keys(TIPO_AG) as TipoAgendamento[]).map((t) => ({ value: t, label: TIPO_AG[t].label }))}
            valor={tipo}
            onChange={setTipo}
          />
          <Campo label={tr('Título *')} value={titulo} onChangeText={setTitulo} placeholder={tr('Ex.: Visita técnica — troca de fonte')} erro={obrigatorios.erro('titulo')} />
          <CampoData label={tr('Data e hora *')} valor={data} onChange={setData} erro={obrigatorios.erro('data')} />
          <Rotulo>{tr('Lembrete')}</Rotulo>
          <Chips opcoes={LEMBRETES.map((l) => ({ value: l.min, label: l.label }))} valor={lembrete} onChange={setLembrete} />
          {clientes.length > 0 && (
            <>
              <Rotulo>{tr('Cliente (opcional)')}</Rotulo>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8 }}>
                {clientes.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setClienteId(c.id === clienteId ? null : c.id)}
                    style={[ui.chip, c.id === clienteId && { borderColor: colors.primary, backgroundColor: colors.primary + '26' }]}
                  >
                    <Text style={[ui.chipTxt, c.id === clienteId && { color: colors.text }]}>{c.nome}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}
          {ordemId && (
            <Text style={{ color: colors.textSec, marginBottom: 12 }}>
              {tr('Vinculado à OS #')}{ordens.find((o) => o.id === ordemId)?.numero}
            </Text>
          )}
          <Campo label={tr('Procedimentos / observações')} value={notas} onChangeText={setNotas} multiline placeholder={tr('O que precisa ser feito, o que levar…')} />
        </Card>
        <FaltaPreencher nomes={obrigatorios.nomes} />
        {pode('agenda.editar') && <Botao label={tr('Salvar agendamento')} icon="checkmark" onPress={salvar} style={{ marginTop: 20 }} />}
        {atual && pode('agenda.excluir') && <Botao label={tr('Excluir agendamento')} variante="perigo" icon="trash-outline" onPress={excluir} style={{ marginTop: 12 }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
