import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { tr } from '../lib/idioma';
import { useDados } from '../lib/store';
import { nomeComparavel } from '../lib/tipos';
import { colors } from '../theme';
import { Chips, Rotulo, s as ui } from './ui';

/** Com mais fornecedores do que isto, aparece um campo de busca. */
const SEM_BUSCA = 6;

/** Fornecedor do produto (opcional). O fornecedor cadastrado a partir daqui já volta escolhido. */
export function EscolhaFornecedor({ valor, onChange }: { valor: string | null; onChange: (id: string | null) => void }) {
  const { fornecedores } = useDados();
  const [busca, setBusca] = useState('');
  /** ids que existiam quando a pessoa abriu o cadastro de fornecedor; null = não abriu */
  const antes = useRef<Set<string> | null>(null);

  useEffect(() => {
    const novo = antes.current && fornecedores.find((f) => !antes.current!.has(f.id));
    if (!novo) return;
    antes.current = null;
    onChange(novo.id);
  }, [fornecedores, onChange]);

  const cadastrar = () => {
    antes.current = new Set(fornecedores.map((f) => f.id));
    router.push('/fornecedor/editar');
  };

  const q = nomeComparavel(busca);
  const lista = fornecedores
    .filter((f) => f.id === valor || !q || nomeComparavel(f.nome).includes(q))
    .sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Rotulo>{tr('Fornecedor (opcional)')}</Rotulo>
        <Text onPress={cadastrar} accessibilityRole="link" style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
          {tr('+ Cadastrar fornecedor')}
        </Text>
      </View>
      {fornecedores.length > SEM_BUSCA && (
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder={tr('Buscar fornecedor…')}
          placeholderTextColor={colors.textMuted}
          style={[ui.input, { marginBottom: 10 }]}
        />
      )}
      {/* muitos fornecedores: a lista rola dentro de uma altura fixa, sem empurrar o resto do formulário */}
      <ScrollView style={{ maxHeight: 180, flexGrow: 0 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        <Chips
          opcoes={[{ value: '', label: tr('Sem fornecedor') }, ...lista.map((f) => ({ value: f.id, label: f.nome }))]}
          valor={valor ?? ''}
          onChange={(v) => {
            antes.current = null;
            onChange(v || null);
          }}
        />
      </ScrollView>
    </>
  );
}
