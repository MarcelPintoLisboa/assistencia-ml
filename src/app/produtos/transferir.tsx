import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Botao, Busca, Card, Chips, Rotulo, toque, Vazio } from '../../components/ui';
import { useConta } from '../../lib/conta';
import { useGrade } from '../../lib/desktop';
import { fmtMoeda } from '../../lib/format';
import { tr } from '../../lib/idioma';
import { useDados } from '../../lib/store';
import { mensagemErro } from '../../lib/supabase';
import { acharTipo } from '../../lib/tipos';
import { carregarTransferencia, transferirProdutos } from '../../lib/transferencia';
import { colors, criarEstilos, radius } from '../../theme';

type Dados = Awaited<ReturnType<typeof carregarTransferencia>> & { chave: string };

/** Exporta produtos da empresa aberta para outra, ou importa de outra para ela. Só empresas a que a pessoa tem acesso. */
export default function TransferirProdutos() {
  const g = useGrade();
  const { bottom } = useSafeAreaInsets();
  const { empresas, dono, ehAdminGeral } = useConta();
  const { recarregar } = useDados();
  const outras = empresas.filter((e) => e.id !== dono);
  const aberta = empresas.find((e) => e.id === dono);

  const [sentido, setSentido] = useState<'exportar' | 'importar'>('exportar');
  const [escolhida, setEscolhida] = useState('');
  const outra = outras.find((e) => e.id === escolhida) ?? (outras.length === 1 ? outras[0] : undefined);
  const origem = sentido === 'exportar' ? aberta : outra;
  const destino = sentido === 'exportar' ? outra : aberta;
  // tirar o produto da origem é excluir: só o administrador dela
  const adminOrigem = ehAdminGeral || !!origem?.admin;

  const [acao, setAcao] = useState<'copiar' | 'mover'>('copiar');
  const mover = acao === 'mover' && adminOrigem;
  const [estoque, setEstoque] = useState<'zerado' | 'levar'>('zerado');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [dados, setDados] = useState<Dados | null>(null);
  const [falha, setFalha] = useState<{ chave: string; texto: string } | null>(null);
  const [vez, setVez] = useState(0);
  const [feitos, setFeitos] = useState<number | null>(null);

  const idOrigem = origem?.id;
  const idDestino = destino?.id;
  const chave = idOrigem && idDestino ? `${idOrigem}>${idDestino}/${vez}` : '';
  useEffect(() => {
    if (!idOrigem || !idDestino) return;
    let vale = true;
    carregarTransferencia(idOrigem, idDestino).then(
      (d) => vale && setDados({ ...d, chave }),
      (e) => vale && setFalha({ chave, texto: mensagemErro(e) }),
    );
    return () => {
      vale = false;
    };
  }, [idOrigem, idDestino, chave]);
  const atual = dados?.chave === chave ? dados : null;
  const erro = falha?.chave === chave ? falha.texto : '';

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (atual?.produtos ?? []).filter(
      (p) => (filtro === 'todos' || p.categoria === filtro) && (!q || `${p.nome} ${p.marca} ${p.sku}`.toLowerCase().includes(q)),
    );
  }, [atual, busca, filtro]);
  // "Selecionar todos" pula os que o destino já tem; dá para marcar um a um
  const novosDaLista = lista.filter((p) => !atual?.repetidos.has(p.id));
  const todosMarcados = novosDaLista.length > 0 && novosDaLista.every((p) => marcados.has(p.id));
  const enviando = feitos !== null;

  const recomecar = () => {
    setMarcados(new Set());
    setFiltro('todos');
    setBusca('');
  };
  const alternar = (id: string) => {
    toque();
    setMarcados((m) => {
      const n = new Set(m);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  };
  const alternarTodos = () =>
    setMarcados((m) => {
      const n = new Set(m);
      for (const p of novosDaLista) if (todosMarcados) n.delete(p.id); else n.add(p.id);
      return n;
    });

  const transferir = async () => {
    if (!origem || !destino) return;
    let ok = 0;
    setFeitos(0);
    try {
      await transferirProdutos({
        origem: origem.id, destino: destino.id, ids: [...marcados], mover, levarEstoque: estoque === 'levar', levarCusto: adminOrigem,
        aoAvancar: (n) => {
          ok = n;
          setFeitos(n);
        },
      });
      Alert.alert(
        tr('Pronto'),
        mover ? tr('{0} produto(s) movido(s) para {1}.', ok, destino.nome) : tr('{0} produto(s) copiado(s) para {1}.', ok, destino.nome),
      );
    } catch (e) {
      Alert.alert(tr('Transferência interrompida'), `${mensagemErro(e)}\n\n${tr('{0} de {1} produto(s) foram concluídos. Confira a lista antes de tentar de novo.', ok, marcados.size)}`);
    } finally {
      recomecar();
      setVez((v) => v + 1);
      setFeitos(null);
      if (mover || sentido === 'importar') recarregar(); // a empresa aberta mudou
    }
  };

  const confirmar = () => {
    if (!origem || !destino || !marcados.size) return;
    const repetidos = [...marcados].filter((id) => atual?.repetidos.has(id)).length;
    Alert.alert(
      mover ? tr('Mover produtos') : tr('Copiar produtos'),
      (mover
        ? tr('{0} produto(s) vão sair de {1} e passar para {2}, com o estoque.', marcados.size, origem.nome, destino.nome)
        : tr('{0} produto(s) de {1} serão copiados para {2}.', marcados.size, origem.nome, destino.nome)) +
        (repetidos ? `\n\n${tr('{0} deles já existem em {1} e vão ficar repetidos.', repetidos, destino.nome)}` : ''),
      [
        { text: tr('Cancelar'), style: 'cancel' },
        { text: mover ? tr('Mover') : tr('Copiar'), onPress: transferir },
      ],
    );
  };

  if (!outras.length || !aberta) {
    return <Vazio icon="git-compare-outline" texto={tr('Para transferir produtos é preciso ter acesso a pelo menos duas empresas.')} />;
  }

  const topo = (
    <View style={[g.sangria, g.conteudo, { gap: 12, marginBottom: 12 }]} pointerEvents={enviando ? 'none' : 'auto'}>
      <Card>
        <Rotulo>{tr('O que você quer fazer?')}</Rotulo>
        <Chips<'exportar' | 'importar'>
          opcoes={[{ value: 'exportar', label: tr('Exportar para outra empresa') }, { value: 'importar', label: tr('Importar de outra empresa') }]}
          valor={sentido}
          onChange={(v) => {
            setSentido(v);
            recomecar();
          }}
        />
        <Rotulo>{sentido === 'exportar' ? tr('Para qual empresa?') : tr('De qual empresa?')}</Rotulo>
        <Chips
          opcoes={outras.map((e) => ({ value: e.id, label: e.nome || tr('Empresa sem nome') }))}
          valor={outra?.id ?? ''}
          onChange={(v) => {
            setEscolhida(v);
            recomecar();
          }}
        />
        {!!origem && !!destino && (
          <>
            <View style={st.rota}>
              <Text style={st.empresa} numberOfLines={2}>{origem.nome}</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.primary} />
              <Text style={[st.empresa, { textAlign: 'right' }]} numberOfLines={2}>{destino.nome}</Text>
            </View>
            {adminOrigem && (
              <>
                <Rotulo>{tr('Copiar ou mover?')}</Rotulo>
                <Chips<'copiar' | 'mover'>
                  opcoes={[{ value: 'copiar', label: tr('Copiar (fica nas duas)') }, { value: 'mover', label: tr('Mover (sai da origem)') }]}
                  valor={acao}
                  onChange={setAcao}
                />
              </>
            )}
            {!mover && (
              <>
                <Rotulo>{tr('Estoque na empresa de destino')}</Rotulo>
                <Chips<'zerado' | 'levar'>
                  opcoes={[{ value: 'zerado', label: tr('Começar zerado') }, { value: 'levar', label: tr('Mesma quantidade') }]}
                  valor={estoque}
                  onChange={setEstoque}
                />
              </>
            )}
            <Text style={st.nota}>
              {mover
                ? tr('Vão junto: foto, preços, estoque e ficha de entrada. As vendas já feitas continuam na empresa de origem.')
                : tr('Vão junto: foto, tipo e preço. A ficha de entrada não é copiada, porque tem dados pessoais do antigo dono.')}
              {!adminOrigem && ` ${tr('O custo não vai junto, pois só o administrador da origem pode vê-lo.')}`}
            </Text>
          </>
        )}
      </Card>

      {!origem || !destino ? (
        <Text style={st.nota}>{tr('Escolha a empresa para ver os produtos.')}</Text>
      ) : erro ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.critical, fontWeight: '600' }}>{erro}</Text>
          <Botao label={tr('Tentar de novo')} variante="secundario" icon="refresh" onPress={() => setVez((v) => v + 1)} />
        </View>
      ) : !atual ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: 24 }} />
      ) : (
        <>
          <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar produto, marca ou SKU')} />
          <Chips
            opcoes={[{ value: 'todos', label: tr('Todos') }, ...atual.tipos.filter((t) => atual.produtos.some((p) => p.categoria === t.id)).map((t) => ({ value: t.id, label: t.nome }))]}
            valor={filtro}
            onChange={setFiltro}
          />
          <View style={st.barra}>
            <Text style={{ color: colors.textSec, flex: 1 }}>{tr('{0} produto(s)', lista.length)}</Text>
            {novosDaLista.length > 0 && (
              <Pressable onPress={alternarTodos} hitSlop={8} accessibilityRole="button">
                <Text style={st.link}>{todosMarcados ? tr('Desmarcar todos') : tr('Selecionar todos ({0})', novosDaLista.length)}</Text>
              </Pressable>
            )}
          </View>
        </>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        {...g.lista}
        data={lista}
        extraData={marcados}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(p) => p.id}
        ListHeaderComponent={topo}
        contentContainerStyle={[{ paddingTop: 16, paddingBottom: 24 }, g.conteudo]}
        ListEmptyComponent={atual ? <Vazio icon="cube-outline" texto={tr('Nenhum produto encontrado.')} /> : undefined}
        renderItem={({ item: p }) => {
          const on = marcados.has(p.id);
          return (
            <View style={g.celula}>
              <Pressable
                disabled={enviando}
                onPress={() => alternar(p.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={p.nome}
                style={({ pressed }) => [st.item, on && { borderColor: colors.primary, backgroundColor: colors.primary + '1A' }, pressed && { opacity: 0.75 }]}
              >
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? colors.primary : colors.textMuted} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={2}>{p.nome}</Text>
                  <Text style={{ color: colors.textSec, fontSize: 12 }} numberOfLines={2}>
                    {tr(acharTipo(atual?.tipos ?? [], p.categoria).nome)} · {p.usado ? tr('Usado') : tr('Novo')} · {tr('{0} un.', p.estoque)} · {fmtMoeda(p.preco)}
                  </Text>
                  {atual?.repetidos.has(p.id) && (
                    <View style={{ flexDirection: 'row' }}>
                      <Badge label={tr('Já existe no destino')} color={colors.warning} icon="alert-circle" />
                    </View>
                  )}
                </View>
              </Pressable>
            </View>
          );
        }}
      />
      {(marcados.size > 0 || enviando) && (
        <View style={[st.rodape, { paddingBottom: 12 + bottom }]}>
          {enviando ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 12 }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={{ color: colors.text, fontWeight: '600' }}>{tr('Transferindo… {0} de {1}', feitos, marcados.size)}</Text>
            </View>
          ) : (
            <Botao label={mover ? tr('Mover {0} produto(s)', marcados.size) : tr('Copiar {0} produto(s)', marcados.size)} icon="arrow-forward" onPress={confirmar} />
          )}
        </View>
      )}
    </View>
  );
}

const st = criarEstilos(() => ({
  rota: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgAlt },
  empresa: { color: colors.text, fontWeight: '700', flex: 1 },
  nota: { color: colors.textSec, fontSize: 12, lineHeight: 18 },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  link: { color: colors.primary, fontWeight: '700' },
  item: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10, backgroundColor: colors.card,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
  rodape: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bgAlt },
}));
