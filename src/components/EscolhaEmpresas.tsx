import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Papel } from '../lib/conta';
import type { Empresa } from '../lib/types';
import { colors, criarEstilos } from '../theme';
import { Busca, Chips } from './ui';
import { tr } from '../lib/idioma';

const OPCOES: { value: Papel; label: string }[] = [
  { value: 'nenhum', label: 'Sem acesso' },
  { value: 'usuario', label: 'Usuário' },
  { value: 'admin', label: 'Administrador' },
];

/** Em quais empresas a pessoa entra e com qual permissão. travadas: empresas em que ela é a dona. */
export function EscolhaEmpresas({
  empresas, papeis, onChange, travadas = [],
}: {
  empresas: Empresa[];
  papeis: Record<string, Papel>;
  onChange: (p: Record<string, Papel>) => void;
  travadas?: string[];
}) {
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLowerCase();
  return (
    <>
      {empresas.length > 5 && <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar empresa')} />}
      {empresas
        .filter((e) => !termo || e.nome.toLowerCase().includes(termo))
        .map((e, k) => (
          <View key={e.id} style={[st.linha, k > 0 && st.borda]}>
            <Text style={st.nome} numberOfLines={2}>{e.nome || e.donoEmail || tr('Empresa sem nome')}</Text>
            {travadas.includes(e.id) ? (
              <Text style={{ color: colors.textSec, marginBottom: 12 }}>{tr('Dono da empresa (administrador)')}</Text>
            ) : (
              <Chips opcoes={OPCOES} valor={papeis[e.id] ?? 'nenhum'} onChange={(v) => onChange({ ...papeis, [e.id]: v })} />
            )}
          </View>
        ))}
      <Text style={st.ajuda}>
        {tr('Administrador: faz tudo naquela empresa, inclusive indicadores, custos e cadastro de usuários. Usuário: abre OS, faz vendas, agenda e imprime documentos, sem ver custos e indicadores.')}
      </Text>
    </>
  );
}

const st = criarEstilos(() => ({
  linha: { paddingTop: 12 },
  borda: { borderTopWidth: 1, borderTopColor: colors.border },
  nome: { color: colors.text, fontWeight: '700', marginBottom: 8 },
  ajuda: { color: colors.textSec, fontSize: 12, lineHeight: 18 },
}));
