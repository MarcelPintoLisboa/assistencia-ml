import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Botao, Busca, CabecalhoTela, Chips, toque, Vazio } from '../../components/ui';
import { type ArquivoProdutos, chaveProduto, lerArquivo, montarArquivo, nomeDoArquivo } from '../../lib/arquivoProdutos';
import { abrirTexto, salvarJson } from '../../lib/arquivos';
import { useConta } from '../../lib/conta';
import { fmtMoeda } from '../../lib/format';
import { useDeitado, useDesktop, useGrade } from '../../lib/desktop';
import { registrarAcao } from '../../lib/registro';
import { useDados } from '../../lib/store';
import { mensagemErro } from '../../lib/supabase';
import { colors, criarEstilos, radius } from '../../theme';
import { tr } from '../../lib/idioma';

/** 'todos', 'baixo', '3d' ou o id de um tipo de produto */
type Filtro = string;

export default function Produtos() {
  const insets = useSafeAreaInsets();
  const g = useGrade();
  const desktop = useDesktop();
  const deitado = useDeitado();
  const { produtos: todos, tipos, tipo, fornecedores, fornecedor, loja, removerProdutos, importarProdutos, esperarFotos, pode } = useDados();
  const { empresa } = useConta();
  const nomeEmpresa = loja.nome || empresa;
  // produtos excluídos (exclusão lógica) não aparecem
  const produtos = useMemo(() => todos.filter((p) => !p.excluido), [todos]);
  const baixos = produtos.filter((p) => p.ativo && p.estoque <= p.estoqueMinimo).length;
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [condicao, setCondicao] = useState<'todas' | 'novo' | 'usado'>('todas');
  /** 'todos', 'sem' (sem fornecedor) ou o id de um fornecedor */
  const [filtroFornecedor, setFiltroFornecedor] = useState('todos');
  const filtraFornecedor = pode('fornecedores.ver') && fornecedores.length > 0;
  // fornecedor excluído enquanto estava escolhido: volta a mostrar todos
  const fornecedorAtivo = filtraFornecedor && (filtroFornecedor === 'sem' || fornecedor(filtroFornecedor)) ? filtroFornecedor : 'todos';
  const novos = produtos.filter((p) => !p.usado).length;
  /** ids escolhidos para exportar; null = fora do modo de escolha */
  const [marcados, setMarcados] = useState<Set<string> | null>(null);
  const [ocupado, setOcupado] = useState('');

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return produtos
      .filter((p) => (filtro === 'todos' ? true : filtro === 'baixo' ? p.estoque <= p.estoqueMinimo : filtro === '3d' ? !!p.produto3d : p.categoria === filtro))
      .filter((p) => condicao === 'todas' || (condicao === 'usado' ? p.usado : !p.usado))
      .filter((p) => fornecedorAtivo === 'todos' || (fornecedor(p.fornecedorId)?.id ?? 'sem') === fornecedorAtivo)
      .filter((p) => !q || `${p.nome} ${p.marca} ${p.modelo ?? ''} ${p.sku} ${fornecedor(p.fornecedorId)?.nome ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [produtos, busca, filtro, condicao, fornecedor, fornecedorAtivo]);

  const alternar = (id: string) => {
    toque();
    setMarcados((m) => {
      const n = new Set(m);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  };
  const todosMarcados = !!marcados && lista.length > 0 && lista.every((p) => marcados.has(p.id));
  const alternarTodos = () =>
    setMarcados((m) => {
      const n = new Set(m);
      for (const p of lista) if (todosMarcados) n.delete(p.id); else n.add(p.id);
      return n;
    });
  // marcados que ainda existem (algum pode ter sido excluído em outro aparelho)
  const escolhidos = marcados ? produtos.filter((p) => marcados.has(p.id)) : [];

  const remover = async (ids: string[]) => {
    setOcupado(tr('Removendo…'));
    try {
      await removerProdutos(ids);
      Alert.alert(tr('Produtos removidos'), tr('{0} produto(s) removido(s) de {1}.', ids.length, nomeEmpresa));
    } catch (e) {
      Alert.alert(tr('Não foi possível remover'), mensagemErro(e));
    } finally {
      setOcupado('');
    }
  };

  const exportar = async () => {
    if (!escolhidos.length || ocupado) return;
    const ids = escolhidos.map((p) => p.id);
    setOcupado(tr('Exportando…'));
    let salvou = false;
    try {
      // o arquivo leva as fotos: não pode sair antes de elas chegarem
      const completos = await esperarFotos();
      const paraArquivo = completos.produtos.filter((p) => ids.includes(p.id));
      salvou = await salvarJson(nomeDoArquivo(nomeEmpresa), montarArquivo(paraArquivo, tipos, pode('fornecedores.ver') ? completos.fornecedores : [], nomeEmpresa, pode('produtos.custo')));
    } catch (e) {
      Alert.alert(tr('Não foi possível exportar'), mensagemErro(e));
    } finally {
      setOcupado('');
    }
    if (!salvou) return;
    registrarAcao('exportou', escolhidos.length === 1 ? escolhidos[0].nome : `${ids.length} produtos`);
    setMarcados(null);
    if (!pode('produtos.excluir')) return Alert.alert(tr('Arquivo exportado'), tr('{0} produto(s) no arquivo.', ids.length));
    // só pergunta depois de o arquivo existir, para nunca remover algo que não foi salvo
    Alert.alert(
      tr('Remover do app?'),
      tr('{0} produto(s) no arquivo. Deseja também remover esses produtos de {1}? Confira antes se o arquivo foi salvo.', ids.length, nomeEmpresa),
      [
        { text: tr('Manter no app'), style: 'cancel' },
        { text: tr('Remover'), style: 'destructive', onPress: () => remover(ids) },
      ],
    );
  };

  const adicionar = async (a: ArquivoProdutos, itens: ArquivoProdutos['produtos']) => {
    setOcupado(tr('Adicionando…'));
    try {
      await importarProdutos({ tipos: a.tipos, fornecedores: a.fornecedores, produtos: itens });
      Alert.alert(tr('Produtos adicionados'), tr('{0} produto(s) adicionado(s) em {1}.', itens.length, nomeEmpresa));
    } catch (e) {
      Alert.alert(tr('Não foi possível adicionar tudo'), `${mensagemErro(e)}\n\n${tr('Confira a lista antes de importar de novo.')}`);
    } finally {
      setOcupado('');
    }
  };

  const importar = async () => {
    if (ocupado) return;
    let a: ArquivoProdutos;
    try {
      const texto = await abrirTexto();
      if (texto === null) return;
      a = lerArquivo(texto);
    } catch (e) {
      return Alert.alert(tr('Não foi possível importar'), mensagemErro(e));
    }
    const aqui = new Set(produtos.map(chaveProduto));
    const ineditos = a.produtos.filter((p) => !aqui.has(chaveProduto(p)));
    const repetidos = a.produtos.length - ineditos.length;
    const nomes = a.produtos.slice(0, 5).map((p) => `• ${p.nome}`).join('\n') + (a.produtos.length > 5 ? `\n${tr('e mais {0}', a.produtos.length - 5)}` : '');
    Alert.alert(
      tr('Adicionar produtos?'),
      tr('{0} produto(s), {1} unidade(s) em estoque, serão adicionados em {2}:', a.produtos.length, a.produtos.reduce((t, p) => t + p.estoque, 0), nomeEmpresa) +
        `\n\n${nomes}` +
        (repetidos ? `\n\n${tr('{0} já existem nesta empresa.', repetidos)}` : ''),
      [
        { text: tr('Cancelar'), style: 'cancel' },
        ...(repetidos && ineditos.length ? [{ text: tr('Só os novos ({0})', ineditos.length), onPress: () => adicionar(a, ineditos) }] : []),
        { text: repetidos ? tr('Adicionar todos') : tr('Adicionar'), onPress: () => adicionar(a, a.produtos) },
      ],
    );
  };

  const resumo = (
    <Text style={{ color: baixos ? colors.warning : colors.textSec }}>
      {produtos.length}{tr(' produto(s)')}{baixos ? tr(' · {0} com estoque baixo', baixos) : ''}
    </Text>
  );
  const topo = (
    <>
      <View style={g.conteudo}>
        <CabecalhoTela titulo={tr('Produtos')} botao={marcados || !pode('produtos.cadastrar') ? undefined : { label: tr('Novo produto'), icon: 'add', onPress: () => router.push('/produtos/editar') }} />
        <View style={{ marginBottom: 10, gap: 10 }}>
          {!deitado && resumo}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {/* celular deitado: resumo na mesma linha dos botões, para sobrar altura para a lista */}
            {deitado && <View style={{ flex: 1 }}>{resumo}</View>}
            {pode('produtos.arquivo') && <Atalho icone="share-outline" label={tr('Exportar')} justo={deitado} ativo={!!marcados} onPress={() => setMarcados(marcados ? null : new Set())} />}
            {pode('produtos.arquivo') && <Atalho icone="download-outline" label={tr('Importar')} justo={deitado} onPress={importar} />}
            {pode('produtos.indicadores') && <Atalho icone="bar-chart-outline" label={tr('Indicadores')} justo={deitado} onPress={() => router.push('/produtos/indicadores')} />}
          </View>
          {!!marcados && (
            <View style={st.escolha}>
              <Text style={{ color: colors.text, flex: 1, fontWeight: '600' }}>{tr('Toque nos produtos que vão para o arquivo.')}</Text>
              {lista.length > 0 && (
                <Pressable onPress={alternarTodos} hitSlop={8} accessibilityRole="button">
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>{todosMarcados ? tr('Desmarcar todos') : tr('Marcar todos ({0})', lista.length)}</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
        <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar produto, marca, SKU ou fornecedor')} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={[{ paddingTop: 12 }, g.conteudo]}>
        <Chips<Filtro>
          opcoes={[
            { value: 'todos', label: tr('Todos') },
            { value: 'baixo', label: tr('Estoque baixo'), color: colors.warning },
            { value: '3d', label: tr('Produtos 3D'), color: colors.neon },
            ...tipos.map((t) => ({ value: t.id, label: t.nome })),
          ]}
          valor={filtro}
          onChange={setFiltro}
        />
      </ScrollView>
      {filtraFornecedor && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={g.conteudo}>
          <Chips
            opcoes={[
              { value: 'todos', label: tr('Todos os fornecedores') },
              ...[...fornecedores].sort((a, b) => a.nome.localeCompare(b.nome)).map((f) => ({ value: f.id, label: f.nome })),
              { value: 'sem', label: tr('Sem fornecedor') },
            ]}
            valor={fornecedorAtivo}
            onChange={setFiltroFornecedor}
          />
        </ScrollView>
      )}
      <View style={g.conteudo}>
        <Chips<'todas' | 'novo' | 'usado'>
          opcoes={[
            { value: 'todas', label: tr('Novos e usados') },
            { value: 'novo', label: tr('Novos ({0})', novos), color: colors.good },
            { value: 'usado', label: tr('Usados ({0})', produtos.length - novos), color: colors.seriesOut },
          ]}
          valor={condicao}
          onChange={setCondicao}
        />
      </View>
    </>
  );

  return (
    <View style={{ flex: 1, paddingTop: desktop ? 24 : insets.top + 12 }}>
      {/* no celular o topo rola junto com a lista: fixo, ele não deixaria espaço para os produtos em telas pequenas */}
      {desktop && topo}
      <FlatList
        {...g.lista}
        data={lista}
        extraData={marcados}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={desktop ? undefined : <View style={g.sangria}>{topo}</View>}
        keyExtractor={(p) => p.id}
        contentContainerStyle={[{ paddingBottom: 100 }, g.conteudo]}
        renderItem={({ item: p }) => {
          const baixo = p.estoque <= p.estoqueMinimo;
          const marcado = !!marcados?.has(p.id);
          const margem = p.preco ? Math.round(((p.preco - p.custo) / p.preco) * 100) : 0;
          return (
            <View style={g.celula}>
            <Pressable
              onPress={() => (marcados ? alternar(p.id) : router.push({ pathname: '/produtos/editar', params: { id: p.id } }))}
              accessibilityRole={marcados ? 'checkbox' : undefined}
              aria-checked={marcados ? marcado : undefined}
              accessibilityLabel={marcados ? p.nome : undefined}
              style={({ pressed }) => [st.item, marcado && { borderColor: colors.primary, backgroundColor: colors.primary + '1A' }, pressed && { opacity: 0.75 }, !p.ativo && { opacity: 0.5 }]}
            >
              {!!marcados && <Ionicons name={marcado ? 'checkbox' : 'square-outline'} size={24} color={marcado ? colors.primary : colors.textMuted} />}
              <View style={st.icone}>
                {p.foto ? (
                  <Image source={{ uri: p.foto }} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff' }} contentFit="cover" />
                ) : (
                  <Ionicons name={tipo(p.categoria).icone} size={20} color={colors.primary} />
                )}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={st.nome} numberOfLines={desktop ? 1 : 2}>
                  {p.nome}
                </Text>
                {/* no celular o preço vai embaixo do nome, para não espremer o texto */}
                {!desktop && <Text style={st.preco}>{fmtMoeda(p.preco)}</Text>}
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Badge label={p.estoque <= 0 ? tr('Sem estoque') : tr('{0} un.', p.estoque)} color={p.estoque <= 0 ? colors.critical : baixo ? colors.warning : colors.primary} icon={baixo ? 'alert-circle' : 'cube-outline'} />
                  {p.usado ? <Badge label={tr('Usado')} color={colors.seriesOut} icon="refresh-outline" /> : <Badge label={tr('Novo')} color={colors.good} icon="sparkles-outline" />}
                  {p.produto3d && <Badge label="3D" color={colors.neon} icon="cube" />}
                  {pode('produtos.custo') && <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr('Custo ')}{fmtMoeda(p.custo)}{tr(' · margem ')}{margem}%</Text>}
                </View>
              </View>
              {desktop && <Text style={st.preco}>{fmtMoeda(p.preco)}</Text>}
              {!marcados && <Pressable
                hitSlop={10}
                onPress={() => router.push({ pathname: '/produtos/story', params: { id: p.id } })}
                accessibilityLabel={tr('Story do Instagram')}
                style={({ pressed }) => [{ padding: 4 }, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="logo-instagram" size={20} color={colors.primary} />
              </Pressable>}
            </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <Vazio icon="cube-outline" texto={produtos.length ? tr('Nenhum produto encontrado.') : tr('Nenhum produto cadastrado.')}>
            {pode('produtos.cadastrar') && <Botao label={tr('Cadastrar produto')} icon="add" onPress={() => router.push('/produtos/editar')} />}
          </Vazio>
        }
      />
      {(!!marcados || !!ocupado) && (
        <View style={st.rodape}>
          {ocupado ? (
            <View style={st.ocupado}>
              <ActivityIndicator color={colors.primary} />
              <Text style={{ color: colors.text, fontWeight: '600' }}>{ocupado}</Text>
            </View>
          ) : (
            <>
              <Botao label={tr('Cancelar')} variante="secundario" onPress={() => setMarcados(null)} style={{ flex: 1 }} />
              <Botao
                label={escolhidos.length ? tr('Exportar {0}', escolhidos.length) : tr('Escolha os produtos')}
                icon={escolhidos.length ? 'share-outline' : undefined}
                onPress={exportar}
                style={{ flex: 2, opacity: escolhidos.length ? 1 : 0.5 }}
              />
            </>
          )}
        </View>
      )}
    </View>
  );
}

function Atalho({ icone, label, onPress, ativo, justo }: { icone: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; ativo?: boolean; justo?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [st.atalho, justo && { flexGrow: 0, paddingHorizontal: 12 }, ativo && { borderColor: colors.primary, backgroundColor: colors.primary + '26' }, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icone} size={16} color={colors.primary} />
      <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const st = criarEstilos(() => ({
  atalho: {
    flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, paddingHorizontal: 6,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  escolha: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.primary + '14' },
  rodape: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bgAlt },
  ocupado: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 12 },
  h1: { color: colors.text, fontSize: 26, fontWeight: '800', marginBottom: 12 },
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
  icone: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary + '18', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  nome: { color: colors.text, fontWeight: '700', fontSize: 15 },
  preco: { color: colors.text, fontWeight: '800' },
}));
