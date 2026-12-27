import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { nomeDaPermissao, type Permissao } from './acessos';
import { useAuth } from './auth';
import { useConta } from './conta';
import { acompanhar } from './empresaAtiva';
import type { ArquivoProdutos } from './arquivoProdutos';
import { itensSemEstoque } from './estoque';
import {
  carregarDaNuvem, carregarFotos, type ComFotos, definirDono, enviarDiferencas, enviarTudo, removerModeloDaNuvem, salvarLojaNaNuvem, salvarModeloNaNuvem,
} from './nuvem';
import { separarImpostos, somaPercentuais } from './impostos';
import { mensagemErro } from './supabase';
import { fmtHora, STATUS, TIPO_AG, uid } from './format';
import { agendarAviso, cancelarAviso } from './notifications';
import { LOJA_PADRAO } from './documentos';
import { modeloPadrao } from './etiqueta';
import { acharTipo, nomeComparavel, ordenarTipos } from './tipos';
import type { Agendamento, AppData, Cliente, DadosLoja, Fornecedor, Imposto, ModeloEtiqueta, OrdemServico, Produto, StatusOS, TipoProduto, Venda } from './types';
import { tr } from './idioma';

// Os dados ficam na base de dados (Supabase), separados por empresa. O DataProvider é recriado a cada troca de empresa.
// Estas chaves guardavam os dados só no aparelho (versão sem login): são oferecidos para envio à conta.
const CHAVE = '@assistencia-ml/dados-v1';
const CHAVE_MODELOS = '@assistencia-ml/etiquetas-v1';
const CHAVE_LOJA = '@assistencia-ml/loja-v1';
// Continuam no aparelho: os ids dos avisos agendados neste aparelho (uma lista por empresa).
const CHAVE_AVISOS = '@assistencia-ml/avisos-v1';
const VAZIO: AppData = {
  clientes: [], ordens: [], agendamentos: [], tipos: [], fornecedores: [], impostos: [], produtos: [], vendas: [], proximoNumero: 1, proximaVenda: 1,
};

const LOJA_VAZIA: Partial<DadosLoja> = { slogan: '', endereco: '', telefone: '', email: '', instagram: '', documento: '' };

const STATUS_FECHADOS: StatusOS[] = ['pronto', 'entregue', 'cancelado'];

async function avisoDaOrdem(o: OrdemServico, nomeCliente: string, empresaId: string) {
  await cancelarAviso(o.notificationId);
  if (!o.previsaoEntrega || STATUS_FECHADOS.includes(o.status)) return null;
  const prev = new Date(o.previsaoEntrega);
  let quando = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate(), 8, 0);
  if (quando.getTime() < Date.now() || quando > prev) quando = new Date(prev.getTime() - 60 * 60000);
  return agendarAviso(
    tr('OS #{0} vence hoje', o.numero),
    tr('{0} {1} {2} de {3} — previsão às {4}.', tr(o.tipoEquipamento), o.marca, o.modelo, nomeCliente, fmtHora(o.previsaoEntrega)),
    quando,
    { ordemId: o.id, empresaId },
  );
}

async function avisoDoAgendamento(a: Agendamento, empresaId: string) {
  await cancelarAviso(a.notificationId);
  if (a.concluido) return null;
  const quando = new Date(new Date(a.data).getTime() - a.lembreteMin * 60000);
  return agendarAviso(
    `${tr(TIPO_AG[a.tipo].label)}: ${a.titulo}`,
    tr('Agendado para {0}.{1}', fmtHora(a.data), a.notas ? ' ' + a.notas : ''),
    quando,
    { agendamentoId: a.id, empresaId },
  );
}

type NovaOrdem = Omit<OrdemServico, 'id' | 'numero' | 'historico' | 'notificationId'> & { id?: string };
type NovoAgendamento = Omit<Agendamento, 'id' | 'notificationId'> & { id?: string };

interface Ctx extends AppData {
  carregado: boolean;
  erroCarga: string;
  recarregar: () => Promise<void>;
  /** false enquanto as fotos de produtos e fornecedores ainda estão chegando (vêm depois dos outros dados) */
  fotosProntas: boolean;
  /** Espera todas as fotos chegarem e devolve os dados completos. Rejeita se não der para carregar. */
  esperarFotos: () => Promise<AppData>;
  salvarCliente: (c: Omit<Cliente, 'id' | 'criadoEm'> & { id?: string }) => Promise<Cliente>;
  removerCliente: (id: string) => Promise<void>;
  salvarOrdem: (o: NovaOrdem) => Promise<OrdemServico>;
  alterarStatus: (id: string, status: StatusOS, nota?: string) => Promise<void>;
  alternarProcedimento: (ordemId: string, procId: string) => Promise<void>;
  removerOrdem: (id: string) => Promise<void>;
  salvarAgendamento: (a: NovoAgendamento) => Promise<Agendamento>;
  alternarAgendamento: (id: string) => Promise<void>;
  removerAgendamento: (id: string) => Promise<void>;
  cliente: (id: string | null | undefined) => Cliente | undefined;
  // Tipos de produto
  /** false = tabela de tipos ainda não criada na base (só os tipos padrão, sem cadastro) */
  tiposDisponiveis: boolean;
  tipo: (id: string | undefined) => TipoProduto;
  salvarTipo: (t: Omit<TipoProduto, 'id'> & { id?: string }) => Promise<TipoProduto>;
  removerTipo: (id: string) => Promise<void>;
  // Fornecedores
  /** false = tabela de fornecedores ainda não criada na base (sem cadastro e sem escolha no produto) */
  fornecedoresDisponiveis: boolean;
  fornecedor: (id: string | null | undefined) => Fornecedor | undefined;
  salvarFornecedor: (f: Omit<Fornecedor, 'id' | 'criadoEm'> & { id?: string }) => Promise<Fornecedor>;
  removerFornecedor: (id: string) => Promise<void>;
  // Impostos (só o administrador cadastra)
  /** false = tabela de impostos ainda não criada na base */
  impostosDisponiveis: boolean;
  salvarImposto: (i: Omit<Imposto, 'id' | 'criadoEm'> & { id?: string }) => Promise<Imposto>;
  removerImposto: (id: string) => Promise<void>;
  // Vendas / estoque
  salvarProduto: (p: Omit<Produto, 'id' | 'criadoEm'> & { id?: string }) => Promise<Produto>;
  removerProduto: (id: string) => Promise<void>;
  /** Exclui vários de uma vez. Rejeita se não gravar. */
  removerProdutos: (ids: string[]) => Promise<void>;
  /** Adiciona os produtos de um arquivo, com os tipos e fornecedores que faltarem. Rejeita se não gravar. */
  importarProdutos: (a: Pick<ArquivoProdutos, 'tipos' | 'fornecedores' | 'produtos'>) => Promise<void>;
  /** Exige cliente do cadastro e estoque; separa os impostos do total na hora da venda. */
  registrarVenda: (v: Omit<Venda, 'id' | 'numero' | 'status' | 'impostos'>) => Promise<Venda>;
  cancelarVenda: (id: string) => Promise<void>;
  // Etiquetas
  modelos: ModeloEtiqueta[];
  salvarModelo: (m: ModeloEtiqueta) => Promise<void>;
  removerModelo: (id: string) => Promise<void>;
  // Loja (cabeçalho das fichas)
  loja: DadosLoja;
  salvarLoja: (l: DadosLoja) => Promise<void>;
  /** A empresa usa ordens de serviço (o administrador liga em "Minha empresa"). false = as telas de OS não aparecem (também quando o nível da pessoa não permite) */
  usaOrdens: boolean;
  /** Usuário logado é administrador (vem do cadastro da equipe) */
  ehAdmin: boolean;
  /** A pessoa pode fazer isto? Administrador pode tudo; os demais, o que o nível de acesso deles permite */
  pode: (p: Permissao) => boolean;
  /** Nome do nível de acesso da pessoa (vazio = padrão) */
  nomeNivel: string;
}

const DataContext = createContext<Ctx | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [dados, setDados] = useState<AppData>(VAZIO);
  const [carregado, setCarregado] = useState(false);
  const ref = useRef(dados);
  const [modelos, setModelos] = useState<ModeloEtiqueta[]>([modeloPadrao()]);
  const modelosRef = useRef(modelos);
  const [loja, setLoja] = useState<DadosLoja>(LOJA_PADRAO);
  const [erroCarga, setErroCarga] = useState('');
  const [tiposDisponiveis, setTiposDisponiveis] = useState(false);
  const [fornecedoresDisponiveis, setFornecedoresDisponiveis] = useState(false);
  const [impostosDisponiveis, setImpostosDisponiveis] = useState(false);
  const [nivel, setNivel] = useState<{ nome: string; permissoes: Permissao[] }>({ nome: '', permissoes: [] });
  const { user } = useAuth();
  const { dono, ehAdmin, empresas, recarregarConta } = useConta();
  const empresasRef = useRef(empresas);
  useEffect(() => {
    empresasRef.current = empresas;
  }, [empresas]);
  const chaveAvisos = `${CHAVE_AVISOS}/${dono}`;
  // gravações vão para a loja do usuário (para a equipe, a conta do dono)
  useEffect(() => definirDono(dono), [dono]);
  // fila: as gravações na base acontecem uma de cada vez, na ordem em que foram feitas
  const fila = useRef<Promise<void>>(Promise.resolve());

  // ids dos avisos (notificações) agendados neste aparelho, por OS / agendamento
  const salvarAvisos = (d: AppData) => {
    const mapa: Record<string, string> = {};
    for (const o of d.ordens) if (o.notificationId) mapa[o.id] = o.notificationId;
    for (const a of d.agendamentos) if (a.notificationId) mapa[a.id] = a.notificationId;
    AsyncStorage.setItem(chaveAvisos, JSON.stringify(mapa)).catch(() => {});
  };

  // Fotos: chegam em segundo plano, depois que o app já abriu
  const [fotosProntas, setFotosProntas] = useState(false);
  const vezFotos = useRef(0);
  const cargaFotos = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => () => {
    vezFotos.current++; // saiu da empresa: para de carregar
  }, []);

  const buscarFotos = useCallback(() => {
    const vez = ++vezFotos.current;
    const atual = () => vez === vezFotos.current;
    const { produtos, fornecedores } = ref.current;
    const antes = { produtos: new Map(produtos.map((p) => [p.id, p.foto])), fornecedores: new Map(fornecedores.map((f) => [f.id, f.foto])) };
    const aoReceber = (chave: ComFotos, fotos: Map<string, string | null>) => {
      // a foto trocada pela pessoa enquanto esta carga acontecia fica como está
      const comFoto = <T extends { id: string; foto?: string | null }>(x: T): T => {
        const foto = fotos.get(x.id);
        return foto === undefined || foto === x.foto || x.foto !== antes[chave].get(x.id) ? x : { ...x, foto };
      };
      const d = ref.current;
      ref.current = chave === 'produtos' ? { ...d, produtos: d.produtos.map(comFoto) } : { ...d, fornecedores: d.fornecedores.map(comFoto) };
      setDados(ref.current);
    };
    const carregar = async () => {
      // os excluídos não aparecem em nenhuma tela
      const ids = { produtos: produtos.filter((p) => !p.excluido).map((p) => p.id), fornecedores: fornecedores.map((f) => f.id) };
      for (let tentativa = 1; ; tentativa++) {
        try {
          await carregarFotos(ids, aoReceber, atual);
          if (atual()) setFotosProntas(true);
          return null;
        } catch (e) {
          if (!atual()) return null;
          if (tentativa === 3) return e;
          await new Promise((r) => setTimeout(r, 2000 * tentativa));
        }
      }
    };
    // termina com o erro (ou null), sem rejeitar: só esperarFotos() precisa saber
    cargaFotos.current = carregar();
  }, []);

  const esperarFotos = useCallback(async () => {
    for (let tentativa = 1; ; tentativa++) {
      let carga: Promise<unknown>;
      let erro: unknown;
      do {
        carga = cargaFotos.current;
        erro = await carga;
      } while (carga !== cargaFotos.current); // os dados foram recarregados enquanto esperava
      if (!erro) return ref.current;
      if (tentativa === 2) throw erro;
      buscarFotos();
    }
  }, [buscarFotos]);

  const recarregar = useCallback(async () => {
    try {
      const [nuvem, txtAvisos] = await Promise.all([
        acompanhar(carregarDaNuvem()),
        // sem lista da empresa: usa a única que existia antes de haver troca de empresa
        AsyncStorage.getItem(chaveAvisos).then((t) => t ?? AsyncStorage.getItem(CHAVE_AVISOS)),
      ]);
      const avisos: Record<string, string> = txtAvisos ? JSON.parse(txtAvisos) : {};
      const d = nuvem.dados;
      d.ordens = d.ordens.map((o) => (avisos[o.id] ? { ...o, notificationId: avisos[o.id] } : o));
      d.agendamentos = d.agendamentos.map((a) => (avisos[a.id] ? { ...a, notificationId: avisos[a.id] } : a));
      // ao recarregar, as fotos que já estavam na tela continuam até as da base chegarem
      const fotos = new Map([...ref.current.produtos, ...ref.current.fornecedores].map((x) => [x.id, x.foto]));
      const manterFoto = <T extends { id: string; foto?: string | null }>(x: T): T => {
        const foto = x.foto === undefined ? fotos.get(x.id) : undefined;
        return foto === undefined ? x : { ...x, foto };
      };
      d.produtos = d.produtos.map(manterFoto);
      d.fornecedores = d.fornecedores.map(manterFoto);
      ref.current = d;
      setDados(d);
      buscarFotos();
      setTiposDisponiveis(nuvem.tiposDisponiveis);
      setFornecedoresDisponiveis(nuvem.fornecedoresDisponiveis);
      setImpostosDisponiveis(nuvem.impostosDisponiveis);
      const m = nuvem.modelos.length ? nuvem.modelos : [modeloPadrao()];
      modelosRef.current = m;
      setModelos(m);
      // empresa sem dados cadastrados: não mostra o nome e os contatos de outra
      setLoja({ ...LOJA_PADRAO, ...(nuvem.loja ?? (empresasRef.current.length ? { ...LOJA_VAZIA, nome: empresasRef.current.find((e) => e.id === dono)?.nome ?? '' } : {})), usaOrdens: nuvem.usaOrdens });
      setNivel({ nome: nuvem.nomeNivel, permissoes: nuvem.permissoes });
      setErroCarga('');
    } catch (e) {
      setErroCarga(mensagemErro(e));
    } finally {
      setCarregado(true);
    }
  }, [chaveAvisos, dono, buscarFotos]);

  // Oferece enviar para a conta os dados que estavam salvos só neste aparelho (versão sem login)
  const oferecerDadosLocais = useCallback(async () => {
    try {
      const [txt, txtModelos, txtLoja] = await Promise.all([
        AsyncStorage.getItem(CHAVE), AsyncStorage.getItem(CHAVE_MODELOS), AsyncStorage.getItem(CHAVE_LOJA),
      ]);
      const local = txt ? ({ ...VAZIO, ...JSON.parse(txt) } as AppData) : null;
      const modelosLocais: ModeloEtiqueta[] = txtModelos ? JSON.parse(txtModelos) : [];
      const lojaLocal: DadosLoja | null = txtLoja ? { ...LOJA_PADRAO, ...JSON.parse(txtLoja) } : null;
      const qtd = local
        ? local.clientes.length + local.ordens.length + local.agendamentos.length + local.produtos.length + local.vendas.length
        : 0;
      if (!qtd && !modelosLocais.length && !lojaLocal) return;
      const limpar = () => AsyncStorage.multiRemove([CHAVE, CHAVE_MODELOS, CHAVE_LOJA]).catch(() => {});
      Alert.alert(
        tr('Dados neste aparelho'),
        tr('Encontramos dados salvos só neste aparelho ({0} clientes, {1} ordens, ', local?.clientes.length ?? 0, local?.ordens.length ?? 0) +
          tr('{0} vendas). Deseja enviá-los para a sua conta?', local?.vendas.length ?? 0),
        [
          { text: tr('Depois'), style: 'cancel' },
          { text: tr('Apagar do aparelho'), style: 'destructive', onPress: limpar },
          {
            text: tr('Enviar'),
            onPress: async () => {
              try {
                if (local) await acompanhar(enviarTudo(local, modelosLocais));
                else if (modelosLocais.length) await acompanhar(enviarTudo(VAZIO, modelosLocais));
                if (lojaLocal && user) await acompanhar(salvarLojaNaNuvem(lojaLocal, user.id));
                await limpar();
                await recarregar();
                Alert.alert(tr('Pronto'), tr('Os dados deste aparelho foram enviados para a sua conta.'));
              } catch (e) {
                Alert.alert(tr('Não foi possível enviar'), mensagemErro(e));
              }
            },
          },
        ],
      );
    } catch {
      // dados locais ilegíveis: ignora
    }
  }, [recarregar, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // carrega os dados do usuário logado
  // (o DataProvider só é montado com alguém logado e começa com carregado = false)
  useEffect(() => {
    if (!user) return;
    // o estado só muda depois da resposta da base (dentro do .then), não durante o effect
    Promise.resolve().then(recarregar).then(oferecerDadosLocais);
  }, [user?.id, dono]); // eslint-disable-line react-hooks/exhaustive-deps

  const falhaAoSalvar = (e: unknown) => {
    Alert.alert(tr('Não foi possível salvar'), mensagemErro(e));
    recarregar(); // volta a mostrar o que está de fato na base
  };

  const enfileirar = (gravacao: () => Promise<void>) => {
    fila.current = acompanhar(fila.current.then(gravacao).catch(falhaAoSalvar));
  };

  const gravarModelos = (lista: ModeloEtiqueta[]) => {
    modelosRef.current = lista;
    setModelos(lista);
  };

  const salvarModelo = async (m: ModeloEtiqueta) => {
    exigir('ordens.etiquetas');
    const l = modelosRef.current;
    gravarModelos(l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m]);
    enfileirar(() => salvarModeloNaNuvem(m));
  };

  const removerModelo = async (id: string) => {
    exigir('ordens.etiquetas');
    const l = modelosRef.current.filter((x) => x.id !== id);
    gravarModelos(l.length ? l : [modeloPadrao()]);
    enfileirar(() => removerModeloDaNuvem(id));
  };

  const salvarLoja = async (l: DadosLoja) => {
    if (!ehAdmin) return; // nome e logo da empresa: somente admin
    setLoja(l);
    if (!user) return;
    try {
      await acompanhar(salvarLojaNaNuvem(l, user.id));
      if (l.nome !== loja.nome) await recarregarConta(); // o nome aparece na lista de empresas
    } catch (e) {
      falhaAoSalvar(e);
    }
  };

  const pode = (p: Permissao) => ehAdmin || nivel.permissoes.includes(p);
  // as telas já escondem o que a pessoa não pode; aqui é a garantia
  const exigir = (...p: Permissao[]) => {
    if (!p.some(pode)) throw new Error(tr('Seu nível de acesso não permite: {0}.', tr(nomeDaPermissao(p[0]))));
  };

  // Aplica a alteração na tela na hora e envia para a base só o que mudou.
  const gravar = useCallback((fn: (d: AppData) => AppData) => {
    const antes = ref.current;
    const novo = fn(antes);
    ref.current = novo;
    setDados(novo);
    salvarAvisos(novo);
    enfileirar(() => enviarDiferencas(antes, novo));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Como gravar(), mas só termina quando a base confirma. Se falhar, recarrega o que ficou gravado e rejeita.
  const gravarEConfirmar = async (fn: (d: AppData) => AppData) => {
    const antes = ref.current;
    const novo = fn(antes);
    ref.current = novo;
    setDados(novo);
    const envio = fila.current.then(() => enviarDiferencas(antes, novo));
    fila.current = acompanhar(envio.catch(() => recarregar()));
    await envio;
  };

  const nomeCliente = (id: string) => ref.current.clientes.find((c) => c.id === id)?.nome ?? 'cliente';

  const salvarCliente: Ctx['salvarCliente'] = async (c) => {
    exigir('clientes.editar');
    const existente = c.id ? ref.current.clientes.find((x) => x.id === c.id) : undefined;
    const final: Cliente = existente
      ? { ...existente, ...c, id: existente.id }
      : { ...c, id: uid(), criadoEm: new Date().toISOString() };
    gravar((d) => ({
      ...d,
      clientes: existente ? d.clientes.map((x) => (x.id === final.id ? final : x)) : [final, ...d.clientes],
    }));
    return final;
  };

  const removerCliente = async (id: string) => {
    exigir('clientes.excluir');
    gravar((d) => ({ ...d, clientes: d.clientes.filter((c) => c.id !== id) }));
  };

  const salvarOrdem: Ctx['salvarOrdem'] = async (dadosOrdem) => {
    exigir('ordens.editar');
    const existente = dadosOrdem.id ? ref.current.ordens.find((x) => x.id === dadosOrdem.id) : undefined;
    // sem a permissão de mudar a situação: a OS nova entra como recebida e a existente fica como está
    const o = pode('ordens.status') ? dadosOrdem : { ...dadosOrdem, status: existente?.status ?? ('recebido' as const) };
    let final: OrdemServico;
    if (existente) {
      final = { ...existente, ...o, id: existente.id };
      if (existente.status !== o.status) {
        final.historico = [...existente.historico, { data: new Date().toISOString(), status: o.status }];
        if (o.status === 'entregue' && !final.dataSaida) final.dataSaida = new Date().toISOString();
      }
    } else {
      final = {
        ...o,
        id: uid(),
        numero: ref.current.proximoNumero,
        historico: [{ data: o.dataEntrada, status: o.status, nota: 'Equipamento recebido' }],
      };
    }
    final.notificationId = await avisoDaOrdem(final, nomeCliente(final.clienteId), dono ?? '');
    gravar((d) => ({
      ...d,
      proximoNumero: existente ? d.proximoNumero : d.proximoNumero + 1,
      ordens: existente ? d.ordens.map((x) => (x.id === final.id ? final : x)) : [final, ...d.ordens],
    }));
    return final;
  };

  const alterarStatus: Ctx['alterarStatus'] = async (id, status, nota) => {
    exigir('ordens.status');
    const o = ref.current.ordens.find((x) => x.id === id);
    if (!o || o.status === status) return;
    const agora = new Date().toISOString();
    const final: OrdemServico = {
      ...o,
      status,
      dataSaida: status === 'entregue' ? agora : status === 'cancelado' ? o.dataSaida : null,
      historico: [...o.historico, { data: agora, status, nota: nota ?? STATUS[status].label }],
    };
    final.notificationId = await avisoDaOrdem(final, nomeCliente(final.clienteId), dono ?? '');
    gravar((d) => ({ ...d, ordens: d.ordens.map((x) => (x.id === id ? final : x)) }));
  };

  const alternarProcedimento: Ctx['alternarProcedimento'] = async (ordemId, procId) => {
    exigir('ordens.status');
    gravar((d) => ({
      ...d,
      ordens: d.ordens.map((o) =>
        o.id !== ordemId
          ? o
          : { ...o, procedimentos: o.procedimentos.map((p) => (p.id === procId ? { ...p, feito: !p.feito } : p)) },
      ),
    }));
  };

  const removerOrdem = async (id: string) => {
    exigir('ordens.excluir');
    const o = ref.current.ordens.find((x) => x.id === id);
    await cancelarAviso(o?.notificationId);
    gravar((d) => ({
      ...d,
      ordens: d.ordens.filter((x) => x.id !== id),
      agendamentos: d.agendamentos.map((a) => (a.ordemId === id ? { ...a, ordemId: null } : a)),
    }));
  };

  const salvarAgendamento: Ctx['salvarAgendamento'] = async (a) => {
    exigir('agenda.editar');
    const existente = a.id ? ref.current.agendamentos.find((x) => x.id === a.id) : undefined;
    const final: Agendamento = existente ? { ...existente, ...a, id: existente.id } : { ...a, id: uid() };
    final.notificationId = await avisoDoAgendamento(final, dono ?? '');
    gravar((d) => ({
      ...d,
      agendamentos: existente
        ? d.agendamentos.map((x) => (x.id === final.id ? final : x))
        : [...d.agendamentos, final],
    }));
    return final;
  };

  const alternarAgendamento = async (id: string) => {
    exigir('agenda.editar');
    const a = ref.current.agendamentos.find((x) => x.id === id);
    if (!a) return;
    const final = { ...a, concluido: !a.concluido };
    final.notificationId = await avisoDoAgendamento(final, dono ?? '');
    gravar((d) => ({ ...d, agendamentos: d.agendamentos.map((x) => (x.id === id ? final : x)) }));
  };

  const removerAgendamento = async (id: string) => {
    exigir('agenda.excluir');
    const a = ref.current.agendamentos.find((x) => x.id === id);
    await cancelarAviso(a?.notificationId);
    gravar((d) => ({ ...d, agendamentos: d.agendamentos.filter((x) => x.id !== id) }));
  };

  const salvarTipo: Ctx['salvarTipo'] = async (t) => {
    exigir('tipos.editar');
    const nome = t.nome.trim();
    if (!nome) throw new Error(tr('Informe o nome do tipo.'));
    if (ref.current.tipos.some((x) => x.id !== t.id && nomeComparavel(x.nome) === nomeComparavel(nome))) {
      throw new Error(tr('Já existe um tipo "{0}".', nome));
    }
    const final: TipoProduto = { id: t.id ?? uid(), nome, icone: t.icone };
    gravar((d) => ({ ...d, tipos: ordenarTipos([...d.tipos.filter((x) => x.id !== final.id), final]) }));
    return final;
  };

  // Só exclui tipo sem uso: produtos (mesmo excluídos) e vendas antigas continuam apontando para ele
  const removerTipo = async (id: string) => {
    exigir('tipos.excluir');
    const { tipos, produtos, vendas } = ref.current;
    if (produtos.some((p) => p.categoria === id) || vendas.some((v) => v.itens.some((i) => i.categoria === id))) {
      throw new Error(tr('Este tipo já foi usado em produtos ou vendas. Você pode mudar o nome dele.'));
    }
    if (tipos.length <= 1) throw new Error(tr('É preciso ter pelo menos um tipo cadastrado.'));
    gravar((d) => ({ ...d, tipos: d.tipos.filter((t) => t.id !== id) }));
  };

  const salvarFornecedor: Ctx['salvarFornecedor'] = async (f) => {
    exigir('fornecedores.editar');
    const { fornecedores } = ref.current;
    if (fornecedores.some((x) => x.id !== f.id && nomeComparavel(x.nome) === nomeComparavel(f.nome))) {
      throw new Error(tr('Já existe um fornecedor "{0}".', f.nome));
    }
    const existente = f.id ? fornecedores.find((x) => x.id === f.id) : undefined;
    const final: Fornecedor = existente
      ? { ...existente, ...f, id: existente.id }
      : { ...f, id: uid(), criadoEm: new Date().toISOString() };
    gravar((d) => ({
      ...d,
      fornecedores: existente ? d.fornecedores.map((x) => (x.id === final.id ? final : x)) : [...d.fornecedores, final],
    }));
    return final;
  };

  // Só exclui fornecedor sem produtos (os produtos já excluídos não contam)
  const removerFornecedor = async (id: string) => {
    exigir('fornecedores.excluir');
    const qtd = ref.current.produtos.filter((p) => !p.excluido && p.fornecedorId === id).length;
    if (qtd) throw new Error(tr('Este fornecedor está em {0} produto(s). Troque o fornecedor deles antes de excluir.', qtd));
    gravar((d) => ({ ...d, fornecedores: d.fornecedores.filter((f) => f.id !== id) }));
  };

  const salvarImposto: Ctx['salvarImposto'] = async (i) => {
    if (!ehAdmin) throw new Error(tr('Somente o administrador pode cadastrar impostos.'));
    const outros = ref.current.impostos.filter((x) => x.id !== i.id);
    if (outros.some((x) => nomeComparavel(x.nome) === nomeComparavel(i.nome))) throw new Error(tr('Já existe um imposto "{0}".', i.nome));
    if (somaPercentuais([...outros, i]) >= 100) throw new Error(tr('A soma dos impostos precisa ficar abaixo de 100%.'));
    const existente = i.id ? ref.current.impostos.find((x) => x.id === i.id) : undefined;
    const final: Imposto = existente ? { ...existente, ...i, id: existente.id } : { ...i, id: uid(), criadoEm: new Date().toISOString() };
    gravar((d) => ({ ...d, impostos: existente ? d.impostos.map((x) => (x.id === final.id ? final : x)) : [...d.impostos, final] }));
    return final;
  };

  // As vendas guardam os próprios valores: excluir um imposto não muda as antigas
  const removerImposto = async (id: string) => {
    if (!ehAdmin) throw new Error(tr('Somente o administrador pode cadastrar impostos.'));
    gravar((d) => ({ ...d, impostos: d.impostos.filter((i) => i.id !== id) }));
  };

  const salvarProduto: Ctx['salvarProduto'] = async (p) => {
    const existente = p.id ? ref.current.produtos.find((x) => x.id === p.id) : undefined;
    if (existente) exigir('produtos.editar', 'produtos.estoque');
    else exigir('produtos.cadastrar');
    // de um produto já cadastrado, grava só a parte que o nível da pessoa permite
    const final: Produto = existente
      ? {
          ...existente,
          ...(pode('produtos.editar') && { ...p, custo: pode('produtos.custo') ? p.custo : existente.custo }),
          ...(pode('produtos.estoque') ? { estoque: p.estoque, estoqueMinimo: p.estoqueMinimo } : { estoque: existente.estoque, estoqueMinimo: existente.estoqueMinimo }),
          id: existente.id,
        }
      : { ...p, id: uid(), criadoEm: new Date().toISOString() };
    gravar((d) => ({
      ...d,
      produtos: existente ? d.produtos.map((x) => (x.id === final.id ? final : x)) : [final, ...d.produtos],
    }));
    return final;
  };

  // Exclusão lógica: o produto some das listas e das vendas, mas continua na base
  const removerProduto = async (id: string) => {
    exigir('produtos.excluir');
    const agora = new Date().toISOString();
    gravar((d) => ({
      ...d,
      produtos: d.produtos.map((p) => (p.id === id ? { ...p, excluido: true, excluidoEm: agora, ativo: false } : p)),
    }));
  };

  const removerProdutos = async (ids: string[]) => {
    exigir('produtos.excluir');
    const agora = new Date().toISOString();
    const alvo = new Set(ids);
    await gravarEConfirmar((d) => ({
      ...d,
      produtos: d.produtos.map((p) => (alvo.has(p.id) ? { ...p, excluido: true, excluidoEm: agora, ativo: false } : p)),
    }));
  };

  const importarProdutos: Ctx['importarProdutos'] = async (a) => {
    exigir('produtos.arquivo');
    await gravarEConfirmar((d) => {
      // tipo com o mesmo nome é aproveitado; o que não existir é cadastrado
      const tiposFinais = [...d.tipos];
      const tipoAqui = (id: string) => {
        const t = a.tipos.find((x) => x.id === id);
        const igual = t ? tiposFinais.find((x) => nomeComparavel(x.nome) === nomeComparavel(t.nome)) : tiposFinais.find((x) => x.id === id);
        if (igual) return igual.id;
        if (!t || !tiposDisponiveis) return tiposFinais[0]?.id ?? 'acessorio';
        const novo = { ...t, id: tiposFinais.some((x) => x.id === id) ? uid() : id };
        tiposFinais.push(novo);
        return novo.id;
      };
      const agora = new Date().toISOString();
      // idem para os fornecedores
      const fornecedoresFinais = [...d.fornecedores];
      const fornecedorAqui = (id: string | null | undefined) => {
        const f = a.fornecedores.find((x) => x.id === id);
        if (!f || !fornecedoresDisponiveis) return undefined;
        const igual = fornecedoresFinais.find((x) => nomeComparavel(x.nome) === nomeComparavel(f.nome));
        if (igual) return igual.id;
        const novo = { ...f, id: uid(), criadoEm: agora };
        fornecedoresFinais.push(novo);
        return novo.id;
      };
      const novos: Produto[] = a.produtos.map((p) => ({
        ...p, id: uid(), criadoEm: agora, categoria: tipoAqui(p.categoria), fornecedorId: fornecedorAqui(p.fornecedorId),
      }));
      return { ...d, fornecedores: fornecedoresFinais.length > d.fornecedores.length ? fornecedoresFinais : d.fornecedores, tipos: tiposFinais.length > d.tipos.length ? ordenarTipos(tiposFinais) : d.tipos, produtos: [...novos, ...d.produtos] };
    });
  };

  const registrarVenda: Ctx['registrarVenda'] = async (v) => {
    exigir('vendas.registrar');
    if (v.desconto > 0) exigir('vendas.desconto');
    if (!ref.current.clientes.some((c) => c.id === v.clienteId)) throw new Error(tr('Escolha um cliente cadastrado.'));
    // nunca vende sem estoque
    const faltam = itensSemEstoque(v.itens, ref.current.produtos);
    if (faltam.length) throw new Error(tr('Não há estoque suficiente de: {0}.', faltam.join(', ')));
    const { produtos, impostos } = ref.current;
    const venda: Venda = {
      ...v, id: uid(), numero: ref.current.proximaVenda, status: 'concluida',
      ...(impostosDisponiveis ? separarImpostos(v.itens, v.total, produtos, impostos) : {}),
    };
    gravar((d) => ({
      ...d,
      proximaVenda: d.proximaVenda + 1,
      vendas: [venda, ...d.vendas],
      // baixa no estoque
      produtos: d.produtos.map((p) => {
        const q = venda.itens.filter((i) => i.produtoId === p.id).reduce((t, i) => t + i.qtd, 0);
        return q ? { ...p, estoque: p.estoque - q } : p;
      }),
    }));
    return venda;
  };

  const cancelarVenda = async (id: string) => {
    exigir('vendas.cancelar');
    const v = ref.current.vendas.find((x) => x.id === id);
    if (!v || v.status === 'cancelada') return;
    gravar((d) => ({
      ...d,
      vendas: d.vendas.map((x) => (x.id === id ? { ...x, status: 'cancelada' } : x)),
      // devolve ao estoque
      produtos: d.produtos.map((p) => {
        const q = v.itens.filter((i) => i.produtoId === p.id).reduce((t, i) => t + i.qtd, 0);
        return q ? { ...p, estoque: p.estoque + q } : p;
      }),
    }));
  };

  const valor = useMemo<Ctx>(
    () => ({
      ...dados,
      carregado,
      erroCarga,
      recarregar,
      fotosProntas,
      esperarFotos,
      salvarCliente,
      removerCliente,
      salvarOrdem,
      alterarStatus,
      alternarProcedimento,
      removerOrdem,
      salvarAgendamento,
      alternarAgendamento,
      removerAgendamento,
      cliente: (id) => (id ? dados.clientes.find((c) => c.id === id) : undefined),
      tiposDisponiveis,
      tipo: (id) => acharTipo(dados.tipos, id),
      salvarTipo,
      removerTipo,
      fornecedoresDisponiveis,
      fornecedor: (id) => (id ? dados.fornecedores.find((f) => f.id === id) : undefined),
      salvarFornecedor,
      removerFornecedor,
      impostosDisponiveis,
      salvarImposto,
      removerImposto,
      salvarProduto,
      removerProduto,
      removerProdutos,
      importarProdutos,
      registrarVenda,
      cancelarVenda,
      modelos,
      salvarModelo,
      removerModelo,
      loja,
      salvarLoja,
      usaOrdens: loja.usaOrdens !== false && pode('ordens.ver'),
      pode,
      nomeNivel: nivel.nome,
      ehAdmin,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dados, carregado, erroCarga, fotosProntas, tiposDisponiveis, fornecedoresDisponiveis, impostosDisponiveis, modelos, ehAdmin, loja, nivel],
  );

  return <DataContext.Provider value={valor}>{children}</DataContext.Provider>;
}

export function useDados() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useDados deve ser usado dentro de DataProvider');
  return ctx;
}
