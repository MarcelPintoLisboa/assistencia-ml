import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ListaDocumentos, type Doc } from '../../components/Documentos';
import { AgendamentoItem, estaAtrasada } from '../../components/Itens';
import { resumoFichaEnvio } from '../../lib/fichas';
import { htmlEnvioAssistencia, htmlFichaEntrada, htmlFichaSaidaOS, htmlOrcamento } from '../../lib/documentos';
import { Badge, Botao, Card, Linha, Titulo, toque, Vazio } from '../../components/ui';
import { diasEntre, fmtData, fmtDataHora, fmtMoeda, PRIORIDADE, STATUS, STATUS_ORDEM } from '../../lib/format';
import { useDados } from '../../lib/store';
import type { StatusOS } from '../../lib/types';
import { colors, criarEstilos, radius } from '../../theme';
import { tr, trPartes } from '../../lib/idioma';

const FLUXO: StatusOS[] = ['recebido', 'diagnostico', 'aguardando_aprovacao', 'aguardando_peca', 'em_reparo', 'pronto', 'entregue'];

export default function DetalheOrdem() {
  const { id, nova } = useLocalSearchParams<{ id: string; nova?: string }>();
  const { loja, ordens, agendamentos, cliente, alterarStatus, alternarProcedimento, removerOrdem, alternarAgendamento, pode } = useDados();
  const o = ordens.find((x) => x.id === id);

  if (!o) {
    return <Vazio icon="help-circle-outline" texto={tr('Ordem de serviço não encontrada.')} />;
  }

  const c = cliente(o.clienteId);
  const st = STATUS[o.status];
  const atrasada = estaAtrasada(o);
  const feitos = o.procedimentos.filter((p) => p.feito).length;
  const idx = FLUXO.indexOf(o.status);
  const proximo = idx >= 0 && idx < FLUXO.length - 1 ? FLUXO[idx + 1] : null;
  const ags = agendamentos.filter((a) => a.ordemId === o.id).sort((a, b) => a.data.localeCompare(b.data));
  const fimGarantia = o.dataSaida && o.garantiaDias ? new Date(new Date(o.dataSaida).getTime() + o.garantiaDias * 86400000) : null;

  const entregue = o.status === 'entregue';
  const docs: Doc[] = [
    { titulo: tr('Ficha técnica de entrada'), descricao: tr('Recebimento do aparelho (1ª via arquivo, 2ª loja)'), icon: 'log-in-outline', cor: colors.primary, html: () => htmlFichaEntrada(o, c, loja), destaque: !entregue },
    { titulo: tr('Orçamento do cliente'), descricao: tr('Serviços, valores e assinaturas'), icon: 'pricetag-outline', cor: colors.warning, html: () => htmlOrcamento(o, c, loja) },
    { titulo: tr('Ficha de envio p/ assistência'), descricao: tr('Checklist de defeitos para a bancada'), icon: 'construct-outline', cor: colors.critical, html: () => htmlEnvioAssistencia(o, c, loja) },
    { titulo: tr('Ficha técnica de saída'), descricao: tr('Entrega ao cliente, garantia e termo'), icon: 'log-out-outline', cor: colors.good, html: () => htmlFichaSaidaOS(o, c, loja), destaque: entregue },
  ];

  const mudar = (s: StatusOS) => {
    toque();
    alterarStatus(o.id, s);
  };

  const escolherStatus = () => {
    if (Platform.OS === 'web') return; // no web usa os chips abaixo
    Alert.alert(
      tr('Alterar status'),
      undefined,
      [...STATUS_ORDEM.filter((s) => s !== o.status).map((s) => ({ text: tr(STATUS[s].label), onPress: () => mudar(s) })), { text: tr('Cancelar'), style: 'cancel' as const }],
    );
  };

  const whatsapp = () => {
    if (!c?.telefone) return;
    const num = c.telefone.replace(/\D/g, '');
    const msg = `Olá ${c.nome.split(' ')[0]}! Sobre a OS #${o.numero} (${o.marca} ${o.modelo}): status atual "${st.label}".`;
    Linking.openURL(`https://wa.me/${num.length <= 11 ? '55' + num : num}?text=${encodeURIComponent(msg)}`);
  };

  const excluir = () => {
    const fazer = async () => {
      await removerOrdem(o.id);
      router.back();
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(tr('Excluir esta ordem de serviço?'))) fazer();
      return;
    }
    Alert.alert(tr('Excluir OS'), tr('Esta ação não pode ser desfeita.'), [
      { text: tr('Cancelar'), style: 'cancel' },
      { text: tr('Excluir'), style: 'destructive', onPress: fazer },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: tr('OS #{0}', String(o.numero).padStart(4, '0')),
          headerRight: () => pode('ordens.editar') && (
            <Pressable onPress={() => router.push({ pathname: '/ordem/nova', params: { id: o.id } })} hitSlop={10}>
              <Ionicons name="create-outline" size={24} color={colors.primary} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {nova === '1' && (
          <View style={s.nova}>
            <Ionicons name="checkmark-circle" size={22} color={colors.good} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800' }}>{tr('Entrada registrada!')}</Text>
              <Text style={{ color: colors.textSec, fontSize: 13 }}>{tr('Gere agora a ficha de entrada e a etiqueta do aparelho.')}</Text>
            </View>
          </View>
        )}
        <Card style={{ borderColor: st.color + '80' }}>
          <View style={s.topo}>
            <Pressable onPress={escolherStatus} disabled={!pode('ordens.status')}>
              <Badge label={tr(st.label)} color={st.color} icon={st.icon} />
            </Pressable>
            <Badge label={tr('Prioridade {0}', tr(PRIORIDADE[o.prioridade].label).toLowerCase())} color={PRIORIDADE[o.prioridade].color} icon="flag" />
          </View>
          <Text style={s.equip}>{tr(o.tipoEquipamento)} · {o.marca} {o.modelo}</Text>
          {(o.defeitos ?? []).length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {(o.defeitos ?? []).map((d) => (
                <Badge key={d} label={tr(d)} color={colors.critical} icon="warning-outline" />
              ))}
            </View>
          )}
          {!!o.defeito && <Text style={s.defeito}>{o.defeito}</Text>}
          {atrasada && (
            <View style={s.alerta}>
              <Ionicons name="alert-circle" size={16} color={colors.critical} />
              <Text style={{ color: colors.text, fontSize: 13 }}>
                {tr('Prazo vencido há ')}{diasEntre(new Date(o.previsaoEntrega!), new Date())}{tr(' dia(s)')}
              </Text>
            </View>
          )}

          {/* Linha do tempo do fluxo */}
          {o.status !== 'cancelado' && (
            <View style={s.fluxo}>
              {FLUXO.map((f, i) => (
                <View key={f} style={[s.passo, { backgroundColor: i <= idx ? colors.primary : colors.border }]} />
              ))}
            </View>
          )}

          {proximo && pode('ordens.status') && (
            <Botao label={tr('Avançar para "{0}"', tr(STATUS[proximo].label))} icon="arrow-forward" onPress={() => mudar(proximo)} style={{ marginTop: 14 }} />
          )}
        </Card>

        {Platform.OS === 'web' && pode('ordens.status') && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {STATUS_ORDEM.filter((x) => x !== o.status).map((x) => (
              <Pressable key={x} onPress={() => mudar(x)} style={s.statusChip}>
                <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr(STATUS[x].label)}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <Titulo>{tr('Documentos e etiqueta')}</Titulo>
        <Botao
          label={tr('Imprimir etiqueta do aparelho')}
          icon="pricetags-outline"
          onPress={() => router.push({ pathname: '/etiqueta/[id]', params: { id: o.id } })}
          style={{ marginBottom: 10 }}
        />
        <ListaDocumentos docs={docs} de={`OS #${o.numero}`} />

        <Titulo>{tr('Procedimentos ')}{o.procedimentos.length > 0 && `(${feitos}/${o.procedimentos.length})`}</Titulo>
        <Card style={{ paddingVertical: 6 }}>
          {o.procedimentos.length === 0 ? (
            <Text style={{ color: colors.textSec, paddingVertical: 8 }}>{tr('Nenhum procedimento cadastrado. Toque em editar para adicionar.')}</Text>
          ) : (
            <>
              <View style={s.progresso}>
                <View style={[s.progressoBarra, { width: `${(feitos / o.procedimentos.length) * 100}%` }]} />
              </View>
              {o.procedimentos.map((p) => (
                <Pressable
                  key={p.id}
                  disabled={!pode('ordens.status')}
                  onPress={() => {
                    toque();
                    alternarProcedimento(o.id, p.id);
                  }}
                  style={s.proc}
                >
                  <Ionicons name={p.feito ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={p.feito ? colors.good : colors.textMuted} />
                  <Text style={[{ color: colors.text, flex: 1, fontSize: 15 }, p.feito && { color: colors.textMuted, textDecorationLine: 'line-through' }]}>
                    {tr(p.descricao)}
                  </Text>
                </Pressable>
              ))}
            </>
          )}
        </Card>

        <Titulo>{tr('Cliente')}</Titulo>
        <Card>
          <Pressable disabled={!pode('clientes.ver')} onPress={() => c && router.push({ pathname: '/cliente/[id]', params: { id: c.id } })}>
            <Linha icon="person-outline" label={tr('Nome')} valor={c?.nome ?? tr('Cliente removido')} />
            <Linha icon="call-outline" label={tr('Telefone')} valor={c?.telefone ?? ''} />
          </Pressable>
          {!!c?.telefone && (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <Botao label={tr('Ligar')} variante="secundario" icon="call" onPress={() => Linking.openURL(`tel:${c.telefone.replace(/\D/g, '')}`)} style={{ flex: 1 }} />
              <Botao label="WhatsApp" variante="secundario" icon="logo-whatsapp" onPress={whatsapp} style={{ flex: 1 }} />
            </View>
          )}
        </Card>

        <Titulo>{tr('Detalhes')}</Titulo>
        <Card>
          {resumoFichaEnvio(o.fichaEnvio).map((l) => (
            <Linha key={l.rot} icon="clipboard-outline" label={tr(l.rot)} valor={trPartes(l.val)} />
          ))}
          <Linha icon="barcode-outline" label={tr('Nº série')} valor={o.numeroSerie} />
          <Linha icon="color-palette-outline" label={tr('Cor')} valor={o.cor ?? ''} />
          <Linha icon="person-circle-outline" label={tr('Técnico')} valor={o.tecnico ?? ''} />
          <Linha icon="bag-outline" label={tr('Acessórios')} valor={o.acessorios} />
          <Linha icon="medkit-outline" label={tr('Diagnóstico')} valor={o.diagnostico} />
          <Linha icon="log-in-outline" label={tr('Entrada')} valor={fmtDataHora(o.dataEntrada)} />
          <Linha icon="time-outline" label={tr('Previsão')} valor={fmtDataHora(o.previsaoEntrega)} />
          <Linha icon="log-out-outline" label={tr('Saída')} valor={fmtDataHora(o.dataSaida)} />
          <Linha icon="shield-checkmark-outline" label={tr('Garantia')} valor={o.garantiaDias ? tr('{0} dias{1}', o.garantiaDias, fimGarantia ? tr(' (até {0})', fmtData(fimGarantia.toISOString())) : '') : tr('Sem garantia')} />
          <Linha icon="pricetag-outline" label={tr('Orçamento')} valor={fmtMoeda(o.valorOrcamento)} />
          <Linha icon="cash-outline" label={tr('Valor final')} valor={o.valorFinal ? fmtMoeda(o.valorFinal) : '—'} />
        </Card>

        {pode('agenda.ver') && <Titulo acao={pode('agenda.editar') ? { label: tr('+ Agendar'), onPress: () => router.push({ pathname: '/agendamento/novo', params: { ordemId: o.id } }) } : undefined}>
          {tr('Agendamentos')}
        </Titulo>}
        {!pode('agenda.ver') ? null : ags.length === 0 ? (
          <Card>
            <Text style={{ color: colors.textSec }}>{tr('Agende entrega, retirada ou retorno desta OS para receber lembretes.')}</Text>
          </Card>
        ) : (
          ags.map((a) => <AgendamentoItem key={a.id} a={a} cliente={c} onToggle={pode('agenda.editar') ? () => alternarAgendamento(a.id) : undefined} mostrarData />)
        )}

        <Titulo>{tr('Histórico')}</Titulo>
        <Card>
          {[...o.historico].reverse().map((h, i) => (
            <View key={i} style={s.hist}>
              <View style={[s.histPonto, { backgroundColor: STATUS[h.status].color }]} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{tr(h.nota || STATUS[h.status].label)}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{fmtDataHora(h.data)}</Text>
              </View>
            </View>
          ))}
        </Card>

        {pode('ordens.excluir') && <Botao label={tr('Excluir ordem de serviço')} variante="perigo" icon="trash-outline" onPress={excluir} style={{ marginTop: 28 }} />}
      </ScrollView>
    </>
  );
}

const s = criarEstilos(() => ({
  topo: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  equip: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 12 },
  defeito: { color: colors.textSec, fontSize: 14, marginTop: 4, lineHeight: 20 },
  alerta: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    marginTop: 10,
    padding: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.critical + '18',
  },
  fluxo: { flexDirection: 'row', gap: 4, marginTop: 16 },
  passo: { flex: 1, height: 4, borderRadius: 2 },
  statusChip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  progresso: { height: 6, backgroundColor: colors.bgAlt, borderRadius: 3, overflow: 'hidden', marginVertical: 10 },
  progressoBarra: { height: 6, backgroundColor: colors.good, borderRadius: 3 },
  proc: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  hist: { flexDirection: 'row', gap: 12, paddingVertical: 8 },
  nova: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    padding: 12,
    marginBottom: 12,
    borderRadius: radius.md,
    backgroundColor: colors.good + '18',
    borderWidth: 1,
    borderColor: colors.good + '66',
  },
  histPonto: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
}));
