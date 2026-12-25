import { useState } from 'react';
import { Text, View } from 'react-native';
import { type Nivel, NIVEL_PADRAO, PERMISSOES_PADRAO } from '../lib/acessos';
import type { Papel } from '../lib/conta';
import type { Empresa } from '../lib/types';
import { colors, criarEstilos } from '../theme';
import { OQuePode } from './Niveis';
import { Busca, Chips } from './ui';
import { tr } from '../lib/idioma';

/** Escolha em uma empresa: 'nenhum', 'admin', 'usuario' (nível padrão) ou 'nivel:<id>' */
export type Escolha = Papel | `nivel:${string}`;

export const escolhaDe = (a: { admin: boolean; nivel: string | null } | undefined): Escolha =>
  !a ? 'nenhum' : a.admin ? 'admin' : a.nivel ? `nivel:${a.nivel}` : 'usuario';

/** Formato que o banco recebe */
export const acessoDe = (empresa: string, e: Escolha): { empresa: string; papel: Papel; nivel: string | null } =>
  e.startsWith('nivel:') ? { empresa, papel: 'usuario', nivel: e.slice(6) } : { empresa, papel: e as Papel, nivel: null };

/** Em quais empresas a pessoa entra e com qual nível de acesso. travadas: empresas em que ela é a dona. */
export function EscolhaEmpresas({
  empresas, niveis, papeis, onChange, travadas = [],
}: {
  empresas: Empresa[];
  /** níveis de todas as empresas */
  niveis: Nivel[];
  papeis: Record<string, Escolha>;
  onChange: (p: Record<string, Escolha>) => void;
  travadas?: string[];
}) {
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLowerCase();
  const permissoesDa = (empresa: string) => {
    const escolha = papeis[empresa] ?? 'nenhum';
    if (escolha === 'nenhum' || escolha === 'admin') return null;
    const id = acessoDe(empresa, escolha).nivel ?? NIVEL_PADRAO;
    return niveis.find((n) => n.empresa === empresa && n.id === id)?.permissoes ?? PERMISSOES_PADRAO;
  };
  return (
    <>
      {empresas.length > 5 && <Busca value={busca} onChangeText={setBusca} placeholder={tr('Buscar empresa')} />}
      {empresas
        .filter((e) => !termo || e.nome.toLowerCase().includes(termo))
        .map((e, k) => {
          const permissoes = permissoesDa(e.id);
          return (
          <View key={e.id} style={[st.linha, k > 0 && st.borda]}>
            <Text style={st.nome} numberOfLines={2}>{e.nome || e.donoEmail || tr('Empresa sem nome')}</Text>
            {travadas.includes(e.id) ? (
              <Text style={{ color: colors.textSec, marginBottom: 12 }}>{tr('Dono da empresa (administrador)')}</Text>
            ) : (
              <>
                <Chips<Escolha>
                  opcoes={[
                    { value: 'nenhum', label: tr('Sem acesso') },
                    { value: 'usuario', label: tr('Usuário') },
                    ...niveis.filter((n) => n.empresa === e.id && n.id !== NIVEL_PADRAO).map((n) => ({ value: `nivel:${n.id}` as const, label: n.nome })),
                    { value: 'admin', label: tr('Administrador') },
                  ]}
                  valor={papeis[e.id] ?? 'nenhum'}
                  onChange={(v) => onChange({ ...papeis, [e.id]: v })}
                />
                {permissoes && <OQuePode permissoes={permissoes} />}
              </>
            )}
          </View>
          );
        })}
      <Text style={st.ajuda}>
        {tr('Administrador: faz tudo naquela empresa, inclusive usuários, níveis e impostos. Os outros níveis fazem só o que foi liberado em Níveis de acesso.')}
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
