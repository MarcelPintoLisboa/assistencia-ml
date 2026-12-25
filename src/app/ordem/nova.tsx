import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CampoData } from '../../components/CampoData';
import { FichaEnvioForm } from '../../components/FichaEnvioForm';
import { CampoDocumento } from '../../components/CampoDocumento';
import { FaltaPreencher, useObrigatorios } from '../../components/Obrigatorios';
import { erroDocumento } from '../../lib/cpfCnpj';
import { Botao, Campo, Card, Chips, ErroCampo, Rotulo, s as ui, Titulo } from '../../components/ui';
import {
  defeitosSugeridos, ehDrone, exemplosEquipamento, fmtMoeda, parseMoeda, PRIORIDADE, procedimentosSugeridos, STATUS, STATUS_ORDEM, TIPOS_EQUIPAMENTO, uid,
} from '../../lib/format';
import { limparObjeto } from '../../lib/fichas';
import { useDados } from '../../lib/store';
import type { FichaEnvio, ItemOrcamento, Prioridade, Procedimento, StatusOS } from '../../lib/types';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

export default function NovaOrdem() {
  const { id, clienteId: clienteParam } = useLocalSearchParams<{ id?: string; clienteId?: string }>();
  const { ordens, clientes, salvarOrdem, salvarCliente, pode } = useDados();
  const atual = id ? ordens.find((o) => o.id === id) : undefined;

  const [clienteId, setClienteId] = useState(atual?.clienteId ?? clienteParam ?? '');
  const [buscaCliente, setBuscaCliente] = useState('');
  const [novoCliente, setNovoCliente] = useState(clientes.length === 0 && pode('clientes.editar'));
  const [nomeNovo, setNomeNovo] = useState('');
  const [telNovo, setTelNovo] = useState('');
  const [endNovo, setEndNovo] = useState('');
  const [docNovo, setDocNovo] = useState('');
  const [fichaEnvio, setFichaEnvio] = useState<FichaEnvio>(atual?.fichaEnvio ?? {});

  const [tipo, setTipo] = useState(atual?.tipoEquipamento ?? 'Drone');
  const ex = exemplosEquipamento(tipo);
  const [marca, setMarca] = useState(atual?.marca ?? '');
  const [modelo, setModelo] = useState(atual?.modelo ?? '');
  const [serie, setSerie] = useState(atual?.numeroSerie ?? '');
  const [acessorios, setAcessorios] = useState(atual?.acessorios ?? '');
  const [defeito, setDefeito] = useState(atual?.defeito ?? '');
  const [defeitos, setDefeitos] = useState<string[]>(atual?.defeitos ?? []);
  const [novoDefeito, setNovoDefeito] = useState('');
  const [cor, setCor] = useState(atual?.cor ?? '');
  const [tecnico, setTecnico] = useState(atual?.tecnico ?? '');
  const [itens, setItens] = useState<ItemOrcamento[]>(atual?.itensOrcamento ?? []);
  const [itemDesc, setItemDesc] = useState('');
  const [itemValor, setItemValor] = useState('');
  const totalItens = itens.reduce((t, i) => t + i.qtd * i.valor, 0);

  const alternarDefeito = (d: string) =>
    setDefeitos((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]));
  const addItem = () => {
    if (!itemDesc.trim()) return;
    setItens((l) => [...l, { id: uid(), descricao: itemDesc.trim(), qtd: 1, valor: parseMoeda(itemValor) }]);
    setItemDesc('');
    setItemValor('');
  };
  const [diagnostico, setDiagnostico] = useState(atual?.diagnostico ?? '');
  const [status, setStatus] = useState<StatusOS>(atual?.status ?? 'recebido');
  const [prioridade, setPrioridade] = useState<Prioridade>(atual?.prioridade ?? 'normal');
  const [orcamento, setOrcamento] = useState(atual?.valorOrcamento ? fmtMoeda(atual.valorOrcamento).replace('R$ ', '') : '');
  const [valorFinal, setValorFinal] = useState(atual?.valorFinal ? fmtMoeda(atual.valorFinal).replace('R$ ', '') : '');
  const [entrada, setEntrada] = useState<string | null>(atual?.dataEntrada ?? new Date().toISOString());
  const [previsao, setPrevisao] = useState<string | null>(
    atual ? atual.previsaoEntrega : (() => { const d = new Date(); d.setDate(d.getDate() + 3); d.setHours(17, 0, 0, 0); return d.toISOString(); })(),
  );
  const [garantia, setGarantia] = useState(atual?.garantiaDias ?? 90);
  const [procs, setProcs] = useState<Procedimento[]>(atual?.procedimentos ?? []);
  const [novoProc, setNovoProc] = useState('');

  const addProc = (txt: string) => {
    const t = txt.trim();
    if (!t) return;
    setProcs((p) => [...p, { id: uid(), descricao: t, feito: false }]);
    setNovoProc('');
  };

  const escolha = tr('Escolha uma opção.');
  const semModelo = !marca.trim() && !modelo.trim();
  const obrigatorios = useObrigatorios({
    nomeNovo: novoCliente && !nomeNovo.trim() && { nome: tr('Nome do cliente') },
    documento: novoCliente && !!erroDocumento(docNovo) && { nome: tr('CPF / CNPJ'), msg: erroDocumento(docNovo) },
    cliente: !novoCliente && !clienteId && { nome: tr('Cliente'), msg: tr('Selecione o cliente.') },
    modelo: semModelo && { nome: tr('Marca ou modelo do equipamento'), msg: tr('Informe a marca ou o modelo.') },
    defeito: !defeito.trim() && !defeitos.length && { nome: tr('Defeito do aparelho'), msg: tr('Marque ou descreva o defeito.') },
    // a ficha de envio é obrigatória nas OS novas (as antigas podem ser editadas sem ela)
    fichaTipo: !atual && !fichaEnvio.tipo && { nome: tr('Tipo da ficha de envio (manutenção ou retorno)'), msg: escolha },
    fichaOrigem: !atual && !fichaEnvio.origem && { nome: tr('De quem é o aparelho'), msg: escolha },
    fichaSituacao: !atual && !fichaEnvio.situacao && { nome: tr('Se o aparelho liga'), msg: escolha },
  });

  const salvar = async () => {
    // valida tudo antes de cadastrar o cliente novo, para não criar cliente sem OS
    if (!obrigatorios.conferir()) return;
    let cid = clienteId;
    if (novoCliente) {
      const c = await salvarCliente({
        nome: nomeNovo.trim(), telefone: telNovo.trim(), email: '', endereco: endNovo.trim(),
        documento: docNovo.trim() || undefined, notas: '',
      });
      cid = c.id;
    }
    const fichaFinal = limparObjeto(fichaEnvio) ?? (atual?.fichaEnvio ? null : undefined);
    const o = await salvarOrdem({
      ...(fichaFinal !== undefined ? { fichaEnvio: fichaFinal } : {}),
      id: atual?.id,
      clienteId: cid,
      tipoEquipamento: tipo,
      marca: marca.trim(),
      modelo: modelo.trim(),
      numeroSerie: serie.trim(),
      acessorios: acessorios.trim(),
      defeito: defeito.trim(),
      defeitos,
      cor: cor.trim(),
      tecnico: tecnico.trim(),
      itensOrcamento: itens,
      diagnostico: diagnostico.trim(),
      status,
      prioridade,
      valorOrcamento: itens.length ? totalItens : parseMoeda(orcamento),
      valorFinal: parseMoeda(valorFinal),
      dataEntrada: entrada ?? new Date().toISOString(),
      previsaoEntrega: previsao,
      dataSaida: atual?.dataSaida ?? null,
      garantiaDias: garantia,
      procedimentos: procs,
    });
    if (atual) router.back();
    else router.replace({ pathname: '/ordem/[id]', params: { id: o.id, nova: '1' } });
  };

  const clientesFiltrados = clientes
    .filter((c) => !buscaCliente || c.nome.toLowerCase().includes(buscaCliente.toLowerCase()) || c.id === clienteId)
    .slice(0, 12);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: atual ? tr('Editar OS #{0}', atual.numero) : tr('Nova ordem de serviço') }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Titulo>{tr('Cliente')} *</Titulo>
        <Card>
          {novoCliente ? (
            <>
              <Campo label={tr('Nome *')} value={nomeNovo} onChangeText={setNomeNovo} placeholder={tr('Nome do cliente')} erro={obrigatorios.erro('nomeNovo')} />
              <Campo label={tr('Telefone / WhatsApp')} value={telNovo} onChangeText={setTelNovo} keyboardType="phone-pad" placeholder="(00) 00000-0000" />
              <Campo label={tr('Endereço')} value={endNovo} onChangeText={setEndNovo} />
              <CampoDocumento label={tr('CPF / CNPJ')} valor={docNovo} onChange={setDocNovo} erro={obrigatorios.erro('documento')} />
              {clientes.length > 0 && (
                <Pressable onPress={() => setNovoCliente(false)}>
                  <Text style={st.link}>{tr('Escolher cliente existente')}</Text>
                </Pressable>
              )}
            </>
          ) : (
            <>
              <TextInput
                value={buscaCliente}
                onChangeText={setBuscaCliente}
                placeholder={tr('Buscar cliente…')}
                placeholderTextColor={colors.textMuted}
                style={[ui.input, { marginBottom: 10 }, !!obrigatorios.erro('cliente') && { borderColor: colors.critical }]}
              />
              <View style={ui.chips}>
                {clientesFiltrados.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setClienteId(c.id)}
                    style={[ui.chip, c.id === clienteId && { borderColor: colors.primary, backgroundColor: colors.primary + '26' }]}
                  >
                    <Text style={[ui.chipTxt, c.id === clienteId && { color: colors.text }]}>{c.nome}</Text>
                  </Pressable>
                ))}
              </View>
              {!!obrigatorios.erro('cliente') && (
                <View style={{ marginTop: -8, marginBottom: 12 }}><ErroCampo msg={obrigatorios.erro('cliente')} /></View>
              )}
              {pode('clientes.editar') && <Pressable onPress={() => setNovoCliente(true)} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <Ionicons name="person-add-outline" size={16} color={colors.primary} />
                <Text style={st.link}>{tr('Cadastrar novo cliente')}</Text>
              </Pressable>}
            </>
          )}
        </Card>

        <Titulo>{tr('Equipamento')}</Titulo>
        <Card>
          <Rotulo>{tr('Tipo')}</Rotulo>
          <Chips opcoes={TIPOS_EQUIPAMENTO.map((t) => ({ value: t, label: t }))} valor={tipo} onChange={setTipo} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Marca *')} value={marca} onChangeText={setMarca} placeholder={ex.marca} erro={obrigatorios.erro('modelo')} />
            </View>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Modelo *')} value={modelo} onChangeText={setModelo} placeholder={ex.modelo} erro={obrigatorios.erro('modelo')} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1.4 }}>
              <Campo label={tr('Nº de série')} value={serie} onChangeText={setSerie} autoCapitalize="characters" />
            </View>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Cor')} value={cor} onChangeText={setCor} placeholder={tr('Branco, preto…')} />
            </View>
          </View>
          <Campo label={tr('Acessórios deixados')} value={acessorios} onChangeText={setAcessorios} placeholder={ex.acessorios} />
          <Rotulo erro={!!obrigatorios.erro('defeito')}>{tr('Defeitos (toque para marcar — saem na etiqueta)')} *</Rotulo>
          <View style={ui.chips}>
            {[...defeitosSugeridos(tipo), ...defeitos.filter((d) => !defeitosSugeridos(tipo).includes(d))].map((d) => {
              const on = defeitos.includes(d);
              return (
                <Pressable key={d} onPress={() => alternarDefeito(d)} style={[ui.chip, !!obrigatorios.erro('defeito') && { borderColor: colors.critical }, on && { borderColor: colors.critical, backgroundColor: colors.critical + '22' }]}>
                  <Text style={[ui.chipTxt, on && { color: colors.text }]}>{on ? '✓ ' : ''}{tr(d)}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <TextInput
              value={novoDefeito}
              onChangeText={setNovoDefeito}
              placeholder={tr('Outro defeito…')}
              placeholderTextColor={colors.textMuted}
              style={[ui.input, { flex: 1 }]}
              onSubmitEditing={() => { if (novoDefeito.trim()) { alternarDefeito(novoDefeito.trim()); setNovoDefeito(''); } }}
            />
            <Pressable style={st.addBtn} onPress={() => { if (novoDefeito.trim()) { alternarDefeito(novoDefeito.trim()); setNovoDefeito(''); } }}>
              <Ionicons name="add" size={22} color={colors.bg} />
            </Pressable>
          </View>
          <Campo label={tr('Relato do cliente / estado do aparelho')} value={defeito} onChangeText={setDefeito} multiline placeholder={tr('O que o cliente relatou, riscos, marcas de uso…')} erro={obrigatorios.erro('defeito')} />
          <Campo label={tr('Diagnóstico técnico')} value={diagnostico} onChangeText={setDiagnostico} multiline placeholder={tr('Preenchido após avaliação')} />
        </Card>

        <Titulo>{tr('Ficha de envio para assistência')}</Titulo>
        <FichaEnvioForm erros={{ tipo: obrigatorios.erro('fichaTipo'), origem: obrigatorios.erro('fichaOrigem'), situacao: obrigatorios.erro('fichaSituacao') }} ficha={fichaEnvio} onChange={setFichaEnvio} drone={ehDrone(tipo)} cor={cor} onCor={setCor} />

        <Titulo>{tr('Andamento')}</Titulo>
        <Card>
          {pode('ordens.status') && (
            <>
              <Rotulo>Status</Rotulo>
              <Chips
                opcoes={STATUS_ORDEM.map((s) => ({ value: s, label: STATUS[s].label, color: STATUS[s].color }))}
                valor={status}
                onChange={setStatus}
              />
            </>
          )}
          <Rotulo>{tr('Prioridade')}</Rotulo>
          <Chips
            opcoes={(Object.keys(PRIORIDADE) as Prioridade[]).map((p) => ({ value: p, label: PRIORIDADE[p].label, color: PRIORIDADE[p].color }))}
            valor={prioridade}
            onChange={setPrioridade}
          />
          <Campo label={tr('Técnico responsável')} value={tecnico} onChangeText={setTecnico} placeholder={tr('Nome do técnico')} />
          <CampoData label={tr('Data de entrada')} valor={entrada} onChange={setEntrada} />
          <CampoData label={tr('Previsão de entrega (gera lembrete)')} valor={previsao} onChange={setPrevisao} opcional />
          <Rotulo>{tr('Garantia')}</Rotulo>
          <Chips
            opcoes={[0, 30, 90, 180, 365].map((d) => ({ value: d, label: d === 0 ? tr('Sem') : tr('{0} dias', d) }))}
            valor={garantia}
            onChange={setGarantia}
          />
        </Card>

        <Titulo>{tr('Orçamento')}</Titulo>
        <Card>
          {itens.map((i) => (
            <View key={i.id} style={st.proc}>
              <Text style={{ color: colors.text, flex: 1 }}>{i.descricao}</Text>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{fmtMoeda(i.valor)}</Text>
              <Pressable hitSlop={10} onPress={() => setItens((l) => l.filter((x) => x.id !== i.id))}>
                <Ionicons name="trash-outline" size={18} color={colors.critical} />
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, marginVertical: 10 }}>
            <TextInput value={itemDesc} onChangeText={setItemDesc} placeholder={tr('Serviço / peça')} placeholderTextColor={colors.textMuted} style={[ui.input, { flex: 2 }]} />
            <TextInput value={itemValor} onChangeText={setItemValor} placeholder="R$" keyboardType="decimal-pad" placeholderTextColor={colors.textMuted} style={[ui.input, { flex: 1 }]} onSubmitEditing={addItem} />
            <Pressable style={st.addBtn} onPress={addItem}>
              <Ionicons name="add" size={22} color={colors.bg} />
            </Pressable>
          </View>
          {itens.length > 0 && (
            <Text style={{ color: colors.textSec, marginBottom: 10 }}>
              {tr('Total dos itens: ')}<Text style={{ color: colors.text, fontWeight: '800' }}>{fmtMoeda(totalItens)}</Text>
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Campo label={itens.length ? tr('Orçamento (soma dos itens)') : tr('Orçamento (R$)')} editable={!itens.length} value={itens.length ? fmtMoeda(totalItens).replace('R$ ', '') : orcamento} onChangeText={setOrcamento} keyboardType="decimal-pad" placeholder="0,00" />
            </View>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Valor final (R$)')} value={valorFinal} onChangeText={setValorFinal} keyboardType="decimal-pad" placeholder="0,00" />
            </View>
          </View>
        </Card>

        <Titulo>{tr('Procedimentos a realizar')}</Titulo>
        <Card>
          {procs.map((p) => (
            <View key={p.id} style={st.proc}>
              <Ionicons name={p.feito ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={p.feito ? colors.good : colors.textMuted} />
              <Text style={{ color: colors.text, flex: 1 }}>{tr(p.descricao)}</Text>
              <Pressable hitSlop={10} onPress={() => setProcs((l) => l.filter((x) => x.id !== p.id))}>
                <Ionicons name="trash-outline" size={18} color={colors.critical} />
              </Pressable>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: procs.length ? 10 : 0 }}>
            <TextInput
              value={novoProc}
              onChangeText={setNovoProc}
              onSubmitEditing={() => addProc(novoProc)}
              placeholder={tr('Adicionar procedimento…')}
              placeholderTextColor={colors.textMuted}
              style={[ui.input, { flex: 1 }]}
              returnKeyType="done"
            />
            <Pressable onPress={() => addProc(novoProc)} style={st.addBtn}>
              <Ionicons name="add" size={22} color={colors.bg} />
            </Pressable>
          </View>
          <View style={[ui.chips, { marginTop: 10, marginBottom: 0 }]}>
            {procedimentosSugeridos(tipo).filter((s) => !procs.some((p) => p.descricao === s)).map((s) => (
              <Pressable key={s} onPress={() => addProc(s)} style={ui.chip}>
                <Text style={ui.chipTxt}>+ {tr(s)}</Text>
              </Pressable>
            ))}
          </View>
        </Card>

        <FaltaPreencher nomes={obrigatorios.nomes} />
        <Botao label={atual ? tr('Salvar alterações') : tr('Abrir ordem de serviço')} icon="checkmark" onPress={salvar} style={{ marginTop: 24 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = criarEstilos(() => ({
  link: { color: colors.primary, fontWeight: '600' },
  proc: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  addBtn: { width: 46, borderRadius: radius.sm, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
}));
