import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useDesktop } from '../lib/desktop';
import { diasEntre, fmtData, fmtDataHora, fmtHora, fmtMoeda, PAGAMENTO, PRIORIDADE, STATUS, TIPO_AG } from '../lib/format';
import { useDados } from '../lib/store';
import type { Agendamento, Cliente, OrdemServico, Venda } from '../lib/types';
import { colors, criarEstilos, radius } from '../theme';
import { Badge, toque } from './ui';
import { tr } from '../lib/idioma';

export function estaAtrasada(o: OrdemServico) {
  return (
    !!o.previsaoEntrega &&
    !['pronto', 'entregue', 'cancelado'].includes(o.status) &&
    new Date(o.previsaoEntrega).getTime() < Date.now()
  );
}

export function OrdemItem({ o, cliente }: { o: OrdemServico; cliente?: Cliente }) {
  const st = STATUS[o.status];
  const atrasada = estaAtrasada(o);
  const feitos = o.procedimentos.filter((p) => p.feito).length;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/ordem/[id]', params: { id: o.id } })}
      style={({ pressed }) => [s.item, pressed && { opacity: 0.75 }]}
    >
      <View style={[s.faixa, { backgroundColor: st.color }]} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={s.topo}>
          <Text style={s.numero}>{tr('OS #')}{String(o.numero).padStart(4, '0')}</Text>
          <Badge label={tr(st.label)} color={st.color} icon={st.icon} />
        </View>
        <Text style={s.titulo} numberOfLines={1}>
          {tr(o.tipoEquipamento)} · {o.marca} {o.modelo}
        </Text>
        <Text style={s.sub} numberOfLines={1}>
          {cliente?.nome ?? tr('Cliente removido')} — {o.defeito}
        </Text>
        <View style={s.rodape}>
          <Meta icon="log-in-outline" txt={fmtData(o.dataEntrada)} />
          {o.previsaoEntrega && (
            <Meta
              icon={atrasada ? 'alert-circle' : 'time-outline'}
              txt={atrasada ? tr('Atrasada {0}d', diasEntre(new Date(o.previsaoEntrega), new Date())) : fmtData(o.previsaoEntrega)}
              cor={atrasada ? colors.critical : undefined}
            />
          )}
          {o.procedimentos.length > 0 && (
            <Meta icon="list-outline" txt={`${feitos}/${o.procedimentos.length}`} />
          )}
          {(o.prioridade === 'alta' || o.prioridade === 'urgente') && (
            <Meta icon="flag" txt={tr(PRIORIDADE[o.prioridade].label)} cor={PRIORIDADE[o.prioridade].color} />
          )}
        </View>
      </View>
    </Pressable>
  );
}

function Meta({ icon, txt, cor }: { icon: keyof typeof Ionicons.glyphMap; txt: string; cor?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={13} color={cor ?? colors.textMuted} />
      <Text style={{ color: cor ?? colors.textMuted, fontSize: 12, fontWeight: cor ? '700' : '500' }}>{txt}</Text>
    </View>
  );
}

export function AgendamentoItem({
  a,
  cliente,
  onToggle,
  mostrarData = false,
}: {
  a: Agendamento;
  cliente?: Cliente;
  /** sem isto a pessoa só vê se está concluído */
  onToggle?: () => void;
  mostrarData?: boolean;
}) {
  const tipo = TIPO_AG[a.tipo];
  const [agora] = useState(() => Date.now());
  const passou = !a.concluido && new Date(a.data).getTime() < agora;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/agendamento/novo', params: { id: a.id } })}
      style={({ pressed }) => [s.item, { alignItems: 'center' }, pressed && { opacity: 0.75 }, a.concluido && { opacity: 0.55 }]}
    >
      <View style={s.hora}>
        <Text style={s.horaTxt}>{fmtHora(a.data)}</Text>
        {mostrarData && <Text style={s.horaData}>{fmtData(a.data).slice(0, 5)}</Text>}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name={tipo.icon} size={14} color={colors.primary} />
          <Text style={s.tipo}>{tr(tipo.label)}</Text>
          {passou && <Badge label={tr('Pendente')} color={colors.critical} icon="alert-circle" />}
        </View>
        <Text style={[s.titulo, a.concluido && { textDecorationLine: 'line-through' }]} numberOfLines={1}>
          {a.titulo}
        </Text>
        {cliente && <Text style={s.sub}>{cliente.nome}</Text>}
      </View>
      <Pressable
        hitSlop={12}
        disabled={!onToggle}
        onPress={() => {
          toque();
          onToggle?.();
        }}
        accessibilityLabel={a.concluido ? tr('Marcar como pendente') : tr('Marcar como concluído')}
      >
        <Ionicons
          name={a.concluido ? 'checkmark-circle' : 'ellipse-outline'}
          size={28}
          color={a.concluido ? colors.good : colors.textMuted}
        />
      </Pressable>
    </Pressable>
  );
}

const s = criarEstilos(() => ({
  item: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 10,
    overflow: 'hidden',
  },
  faixa: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  topo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  numero: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  titulo: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.textSec, fontSize: 13 },
  rodape: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 2 },
  hora: {
    width: 58,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.primary + '15',
    alignItems: 'center',
  },
  horaTxt: { color: colors.primary, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  horaData: { color: colors.textSec, fontSize: 11, marginTop: 2 },
  tipo: { color: colors.textSec, fontSize: 12, fontWeight: '600' },
}));

export function VendaItem({ v, cliente }: { v: Venda; cliente?: Cliente }) {
  const desktop = useDesktop();
  const { tipo } = useDados();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/venda/[id]', params: { id: v.id } })}
      style={({ pressed }) => [sv.item, pressed && { opacity: 0.75 }, v.status === 'cancelada' && { opacity: 0.5 }]}
    >
      <View style={sv.icone}>
        <Ionicons name={tipo(v.itens[0]?.categoria ?? 'acessorio').icone} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={sv.num}>{tr('VENDA #')}{String(v.numero).padStart(4, '0')}</Text>
          {v.status === 'cancelada' && <Badge label={tr('Cancelada')} color={colors.critical} icon="close-circle-outline" />}
        </View>
        <Text style={sv.titulo} numberOfLines={desktop ? 1 : 2}>
          {v.itens.map((i) => (i.qtd > 1 ? `${i.qtd}× ${i.nome}` : i.nome)).join(', ')}
        </Text>
        <Text style={sv.sub}>
          {cliente?.nome ?? tr('Consumidor')} · {tr(PAGAMENTO[v.pagamento])} · {fmtDataHora(v.data)}
        </Text>
        {!desktop && <Text style={sv.total}>{fmtMoeda(v.total)}</Text>}
      </View>
      {desktop && <Text style={sv.total}>{fmtMoeda(v.total)}</Text>}
    </Pressable>
  );
}

const sv = criarEstilos(() => ({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 10,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icone: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center' },
  num: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  titulo: { color: colors.text, fontWeight: '700', fontSize: 14 },
  sub: { color: colors.textSec, fontSize: 12 },
  total: { color: colors.text, fontWeight: '800', fontSize: 15 },
}));
