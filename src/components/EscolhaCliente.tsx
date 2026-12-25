import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { tr } from '../lib/idioma';
import { useDados } from '../lib/store';
import { nomeComparavel } from '../lib/tipos';
import { colors, radius } from '../theme';
import { Botao, Busca, ErroCampo, toque } from './ui';

/** Quantos clientes aparecem por vez; para os demais, usa-se a busca. */
const VISIVEIS = 6;

/** Escolha de um cliente do cadastro. O cliente cadastrado a partir daqui já volta escolhido. */
export function EscolhaCliente({ valor, onChange, erro }: { valor: string | null; onChange: (id: string | null) => void; erro?: string }) {
  const { clientes, cliente, pode } = useDados();
  const [busca, setBusca] = useState('');
  /** ids que existiam quando a pessoa abriu o cadastro de cliente; null = não abriu */
  const antes = useRef<Set<string> | null>(null);

  useEffect(() => {
    const novo = antes.current && clientes.find((c) => !antes.current!.has(c.id));
    if (!novo) return;
    antes.current = null;
    onChange(novo.id);
  }, [clientes, onChange]);

  const escolhido = cliente(valor);
  if (escolhido) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <Ionicons name="person-circle-outline" size={32} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{escolhido.nome}</Text>
          <Text style={{ color: colors.textSec, fontSize: 12 }}>{escolhido.telefone || escolhido.email || tr('Sem contato')}</Text>
        </View>
        <Text onPress={() => onChange(null)} accessibilityRole="button" style={{ color: colors.primary, fontWeight: '700', padding: 6 }}>{tr('Trocar')}</Text>
      </View>
    );
  }

  const q = nomeComparavel(busca);
  const achados = clientes
    .filter((c) => !q || nomeComparavel(`${c.nome} ${c.telefone} ${c.email} ${c.documento ?? ''}`).includes(q))
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const cadastrar = () => {
    antes.current = new Set(clientes.map((c) => c.id));
    router.push('/cliente/novo');
  };

  return (
    <View style={{ marginBottom: 14, gap: 8 }}>
      {clientes.length > 0 && <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar por nome, telefone ou CPF')} />}
      {achados.slice(0, VISIVEIS).map((c) => (
        <Pressable
          key={c.id}
          onPress={() => {
            toque();
            antes.current = null;
            onChange(c.id);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: erro ? colors.critical : colors.border },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons name="person-outline" size={18} color={colors.primary} />
          <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>{c.nome}</Text>
          <Text style={{ color: colors.textSec, fontSize: 12 }}>{c.telefone}</Text>
        </Pressable>
      ))}
      {achados.length > VISIVEIS && (
        <Text style={{ color: colors.textSec, fontSize: 12 }}>{tr('Mais {0} cliente(s). Use a busca para encontrar.', achados.length - VISIVEIS)}</Text>
      )}
      {!achados.length && <Text style={{ color: colors.textSec }}>{clientes.length ? tr('Nenhum cliente encontrado.') : tr('Nenhum cliente cadastrado ainda.')}</Text>}
      <ErroCampo msg={erro} />
      {pode('clientes.editar') ? (
        <Botao label={tr('Cadastrar novo cliente')} variante="secundario" icon="person-add-outline" onPress={cadastrar} />
      ) : (
        !clientes.length && <Text style={{ color: colors.warning }}>{tr('Peça ao administrador para cadastrar o cliente.')}</Text>
      )}
    </View>
  );
}
