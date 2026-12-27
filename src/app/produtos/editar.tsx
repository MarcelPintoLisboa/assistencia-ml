import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, View } from 'react-native';
import { FichaEntradaForm, limparFicha } from '../../components/FichaEntradaForm';
import { SemAcesso } from '../../components/ComAcesso';
import { EscolhaFornecedor } from '../../components/EscolhaFornecedor';
import { FaltaPreencher, useObrigatorios } from '../../components/Obrigatorios';
import { Botao, Campo, Card, Chips, ChipsMulti, Rotulo } from '../../components/ui';
import { fmtMoeda, parseMoeda } from '../../lib/format';
import { numeroWhatsapp } from '../../lib/contato';
import { escolherImagem } from '../../lib/imagens';
import { fmtPercentual } from '../../lib/impostos';
import { erroDocumento } from '../../lib/cpfCnpj';
import { useDados } from '../../lib/store';
import type { FichaEntrada } from '../../lib/types';
import { colors } from '../../theme';
import { tr } from '../../lib/idioma';

const valorTxt = (n: number | undefined) => (n ? fmtMoeda(n).replace('R$ ', '') : '');

export default function EditarProduto() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { produtos, tipos, salvarProduto, removerProduto, ehAdmin, loja, fornecedor, fornecedoresDisponiveis, impostos, pode } = useDados();
  const p = id ? produtos.find((x) => x.id === id) : undefined;
  // produto novo: quem cadastra preenche tudo; já cadastrado: cada parte tem a sua permissão
  const edita = pode(p ? 'produtos.editar' : 'produtos.cadastrar');
  const ajustaEstoque = pode(p ? 'produtos.estoque' : 'produtos.cadastrar');
  const soVer = edita ? undefined : ({ pointerEvents: 'none', opacity: 0.7 } as const);

  const [nome, setNome] = useState(p?.nome ?? '');
  const [categoria, setCategoria] = useState(p?.categoria ?? (tipos.find((t) => t.id === 'drone') ?? tipos[0])?.id ?? '');
  const [marca, setMarca] = useState(p?.marca ?? '');
  const [sku, setSku] = useState(p?.sku ?? '');
  const [custo, setCusto] = useState(valorTxt(p?.custo));
  const [preco, setPreco] = useState(valorTxt(p?.preco));
  const [estoque, setEstoque] = useState(String(p?.estoque ?? 1));
  const [minimo, setMinimo] = useState(String(p?.estoqueMinimo ?? 1));
  // condição obrigatória: produto novo começa sem nenhuma marcada
  const [condicao, setCondicao] = useState<'novo' | 'usado' | undefined>(p ? (p.usado ? 'usado' : 'novo') : undefined);
  const usado = condicao === 'usado';
  const [ativo, setAtivo] = useState(p?.ativo ?? true);
  const [produto3d, setProduto3d] = useState(p?.produto3d ?? false);
  const [ficha, setFicha] = useState<FichaEntrada>(p?.ficha ?? {});
  const [modelo, setModelo] = useState(p?.modelo ?? '');
  // undefined = não mexeu na foto (a do cadastro pode ainda estar chegando)
  const [fotoNova, setFoto] = useState<string | null | undefined>(undefined);
  const foto = fotoNova === undefined ? (p?.foto ?? null) : fotoNova;
  const [celular, setCelular] = useState(p?.celular ?? '');

  const usaFornecedor = fornecedoresDisponiveis && pode('fornecedores.ver');
  // fornecedor já excluído do cadastro conta como nenhum
  const [fornecedorId, setFornecedorId] = useState<string | null>(fornecedor(p?.fornecedorId)?.id ?? null);

  // null = todos os impostos, inclusive os que forem cadastrados depois
  const [idsImpostos, setIdsImpostos] = useState<string[] | null>(p?.impostos?.filter((i) => impostos.some((x) => x.id === i)) ?? null);

  const pegarFoto = async () => {
    try {
      const img = await escolherImagem(1080);
      if (img) setFoto(img);
    } catch {
      Alert.alert(tr('Ops'), tr('Não foi possível abrir a galeria.'));
    }
  };

  // Quem não vê custo informa o do produto que está cadastrando; depois ele não aparece mais.
  const podeVerCusto = pode('produtos.custo') || !p;
  const nPreco = parseMoeda(preco);
  const nCusto = parseMoeda(custo);

  const obrigatorios = useObrigatorios({
    condicao: !condicao && { nome: tr('Condição (novo ou usado)'), msg: tr('Obrigatório: escolha se o produto é novo ou usado.') },
    nome: !nome.trim() && { nome: tr('Nome do produto') },
    documento: !!erroDocumento(ficha.documento, p?.ficha?.documento) && { nome: tr('CPF / CNPJ na ficha técnica de entrada'), msg: erroDocumento(ficha.documento, p?.ficha?.documento) },
    celular: !!celular.trim() && !numeroWhatsapp(celular) && { nome: tr('Celular para contato'), msg: tr('Celular inválido. Use DDD + número, ex.: (81) 98888-7777.') },
  });

  /** Grava o produto; devolve o id (ou null se faltou algo). */
  const gravar = async () => {
    if (!obrigatorios.conferir()) return null;
    // ficha vazia: não envia nada (ou limpa, se o produto já tinha uma)
    const fichaFinal = limparFicha(ficha) ?? (p?.ficha ? null : undefined);
    // modelo: só envia quando há valor ou quando está sendo apagado
    const modeloFinal = modelo.trim() || (p?.modelo ? '' : undefined);
    const celularFinal = celular.trim() || (p?.celular ? '' : undefined);
    const salvo = await salvarProduto({
      ...(fichaFinal !== undefined ? { ficha: fichaFinal } : {}),
      ...(fotoNova !== undefined ? { foto: fotoNova } : {}),
      ...(modeloFinal !== undefined ? { modelo: modeloFinal } : {}),
      ...(celularFinal !== undefined ? { celular: celularFinal } : {}),
      id: p?.id,
      nome: nome.trim(),
      categoria,
      marca: marca.trim(),
      sku: sku.trim(),
      custo: podeVerCusto ? nCusto : p?.custo ?? 0,
      preco: nPreco,
      estoque: Math.max(0, parseInt(estoque, 10) || 0),
      estoqueMinimo: Math.max(0, parseInt(minimo, 10) || 0),
      usado,
      ativo,
      // só envia quando marcado ou quando já existia (coluna nova)
      ...(produto3d || p?.produto3d !== undefined ? { produto3d } : {}),
      ...(ehAdmin && impostos.length ? { impostos: idsImpostos } : {}),
      ...(usaFornecedor ? { fornecedorId } : {}),
    });
    return salvo.id;
  };

  const salvar = async () => {
    if (await gravar()) router.back();
  };

  // salva antes, para a arte já sair com a foto e os dados que acabaram de ser editados
  const abrirStory = async () => {
    const pid = p && !edita && !ajustaEstoque ? p.id : await gravar();
    if (pid) router.push({ pathname: '/produtos/story', params: { id: pid } });
  };

  const excluir = () => {
    const fazer = async () => {
      try {
        await removerProduto(p!.id);
        router.back();
      } catch (err) {
        Alert.alert(tr('Não foi possível excluir'), String((err as Error).message));
      }
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(tr('Excluir este produto?'))) fazer();
    } else {
      Alert.alert(tr('Excluir produto'), tr('O produto sai das listas e não pode mais ser vendido. O histórico de vendas é mantido.'), [
        { text: tr('Cancelar'), style: 'cancel' },
        { text: tr('Excluir'), style: 'destructive', onPress: fazer },
      ]);
    }
  };

  const toggle = (rot: string, v: boolean, on: (b: boolean) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
      <Text style={{ color: colors.text, flex: 1 }}>{rot}</Text>
      <Switch value={v} onValueChange={on} trackColor={{ true: colors.primaryDim, false: colors.border }} thumbColor={v ? colors.primary : colors.textMuted} />
    </View>
  );

  if (!p && !edita) return <SemAcesso texto={tr('O administrador da empresa não liberou esta função para o seu usuário.')} />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: p ? (edita ? tr('Editar produto') : tr('Produto')) : tr('Novo produto') }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {!edita && (
          <Text style={{ color: colors.textSec, marginBottom: 12 }}>
            {ajustaEstoque ? tr('Seu nível de acesso permite só ajustar o estoque deste produto.') : tr('Seu nível de acesso permite só consultar este produto.')}
          </Text>
        )}
        <Card>
          <View style={soVer}>
          <Rotulo>{tr('Foto do produto (opcional)')}</Rotulo>
          {foto ? (
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 14 }}>
              <Image source={{ uri: foto }} style={{ width: 96, height: 96, borderRadius: 12, backgroundColor: '#fff' }} contentFit="contain" />
              <View style={{ flex: 1, gap: 8 }}>
                <Botao label={tr('Trocar foto')} variante="secundario" icon="image-outline" onPress={pegarFoto} />
                <Botao label={tr('Remover')} variante="perigo" icon="trash-outline" onPress={() => setFoto(null)} />
              </View>
            </View>
          ) : (
            <Botao label={tr('Adicionar foto')} variante="secundario" icon="camera-outline" onPress={pegarFoto} style={{ marginBottom: 14 }} />
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Rotulo>{tr('Tipo')}</Rotulo>
            {pode('tipos.editar') && <Text onPress={() => router.push('/produtos/tipos')} accessibilityRole="link" style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
              {tr('+ Cadastrar tipo')}
            </Text>}
          </View>
          <Chips
            opcoes={tipos.map((t) => ({ value: t.id, label: t.nome }))}
            valor={categoria}
            onChange={setCategoria}
          />
          <Rotulo erro={!!obrigatorios.erro('condicao')}>{tr('Condição *')}</Rotulo>
          <Chips<'novo' | 'usado' | ''>
            opcoes={[
              { value: 'novo', label: tr('Novo'), color: colors.good },
              { value: 'usado', label: tr('Usado / seminovo'), color: colors.seriesOut },
            ]}
            valor={condicao ?? ''}
            onChange={(v) => setCondicao(v || undefined)}
            erro={obrigatorios.erro('condicao')}
          />
          {!!condicao && (
            <Text style={{ color: colors.textSec, fontSize: 12, marginTop: -4, marginBottom: 12 }}>
              {usado ? tr('Garantia de 90 dias na venda.') : tr('Produto novo, na garantia padrão.')}
            </Text>
          )}
          <Campo label={tr('Nome *')} value={nome} onChangeText={setNome} placeholder={tr('Ex.: DJI Mini 4 Pro Fly More')} erro={obrigatorios.erro('nome')} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Marca')} value={marca} onChangeText={setMarca} />
            </View>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Modelo')} value={modelo} onChangeText={setModelo} placeholder={tr('Ex.: PS5 Slim')} />
            </View>
          </View>
          <Campo label={tr('SKU / código')} value={sku} onChangeText={setSku} autoCapitalize="characters" />
          {usaFornecedor && <EscolhaFornecedor valor={fornecedorId} onChange={setFornecedorId} />}
          <Campo
            label={tr('Celular para contato (WhatsApp)')}
            value={celular}
            onChangeText={setCelular}
            erro={obrigatorios.erro('celular')}
            keyboardType="phone-pad"
            placeholder={loja.telefone ? tr('Vazio = {0} (da loja)', loja.telefone) : '(00) 00000-0000'}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {podeVerCusto && (
              <View style={{ flex: 1 }}>
                <Campo label={tr('Custo (R$)')} value={custo} onChangeText={setCusto} keyboardType="decimal-pad" />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Campo label={tr('Preço de venda (R$)')} value={preco} onChangeText={setPreco} keyboardType="decimal-pad" />
            </View>
          </View>
          {podeVerCusto && nPreco > 0 && (
            <Text style={{ color: colors.textSec, marginBottom: 12 }}>
              {tr('Margem: ')}{fmtMoeda(nPreco - nCusto)} ({Math.round(((nPreco - nCusto) / nPreco) * 100)}%)
            </Text>
          )}
          {ehAdmin && impostos.length > 0 && (
            <>
              <Rotulo>{tr('Impostos deste produto')}</Rotulo>
              <ChipsMulti
                opcoes={impostos.map((i) => ({ value: i.id, label: `${i.nome} ${fmtPercentual(i.percentual)}` }))}
                valores={idsImpostos ?? impostos.map((i) => i.id)}
                onChange={(l) => setIdsImpostos(l.length === impostos.length ? null : l)}
              />
            </>
          )}
          </View>
          <View style={[{ flexDirection: 'row', gap: 10 }, !ajustaEstoque && { pointerEvents: 'none', opacity: 0.7 }]}>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Estoque atual')} value={estoque} onChangeText={setEstoque} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Campo label={tr('Avisar abaixo de')} value={minimo} onChangeText={setMinimo} keyboardType="number-pad" />
            </View>
          </View>
          <View style={soVer}>
            {toggle(tr('Produto 3D (impressão 3D)'), produto3d, setProduto3d)}
            {toggle(tr('Disponível para venda'), ativo, setAtivo)}
          </View>
        </Card>
        <View style={soVer}>
          <FichaEntradaForm ficha={ficha} onChange={setFicha} abertaInicial={!!p?.ficha} erroDocumento={obrigatorios.erro('documento')} />
        </View>
        <FaltaPreencher nomes={obrigatorios.nomes} />
        {(edita || ajustaEstoque) && <Botao label={tr('Salvar produto')} icon="checkmark" onPress={salvar} style={{ marginTop: 20 }} />}
        <Botao label={tr('Publicar no story do Instagram')} variante="secundario" icon="logo-instagram" onPress={abrirStory} style={{ marginTop: 10 }} />
        {p && pode('produtos.excluir') && <Botao label={tr('Excluir produto')} variante="perigo" icon="trash-outline" onPress={excluir} style={{ marginTop: 10 }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
