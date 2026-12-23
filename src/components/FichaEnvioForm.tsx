import { Text } from 'react-native';
import {
  CORES_CONSOLE, MODELOS_CONSOLE, ORIGEM_ENVIO, PROBLEMAS_CONTROLE, SERVICOS_CONSOLE, SITUACAO, TIPO_ENVIO, VERSOES_CONSOLE,
} from '../lib/fichas';
import type { FichaEnvio } from '../lib/types';
import { colors } from '../theme';
import { deSimNao, SIM_NAO, simNao } from './FichaEntradaForm';
import { Campo, Card, ChipsMulti, Escolha, Rotulo } from './ui';
import { tr } from '../lib/idioma';

const opcoes = <K extends string>(r: Record<K, string>) => (Object.keys(r) as K[]).map((k) => ({ value: k, label: r[k] }));

/**
 * Campos da "Ficha envio assistência" que não têm campo próprio na OS.
 * Nome, endereço, RG/CPF, tel. vêm do cliente; nº de série, marca, modelo, garantia e
 * descritivo do defeito ficam nos campos normais da OS. A cor escolhida aqui vai para o campo "Cor".
 */
export function FichaEnvioForm({
  ficha,
  onChange,
  drone,
  cor,
  onCor,
  erros = {},
}: {
  ficha: FichaEnvio;
  onChange: (f: FichaEnvio) => void;
  drone: boolean;
  cor: string;
  onCor: (c: string) => void;
  /** avisos dos campos obrigatórios que faltam */
  erros?: { tipo?: string; origem?: string; situacao?: string };
}) {
  const set = <K extends keyof FichaEnvio>(k: K, v: FichaEnvio[K]) => onChange({ ...ficha, [k]: v });
  const aparelho = drone ? 'Drone' : tr('Console');

  return (
    <Card>
      <Text style={{ color: colors.textSec, fontSize: 12, marginBottom: 12 }}>
        {tr('Campos com * são obrigatórios ao abrir a OS. O que for marcado sai na etiqueta e na ficha impressa.')}
      </Text>
      <Escolha rotulo={tr('Tipo *')} opcoes={opcoes(TIPO_ENVIO)} valor={ficha.tipo} onChange={(v) => set('tipo', v)} erro={erros.tipo} />
      <Escolha rotulo={tr('De quem é o aparelho *')} opcoes={opcoes(ORIGEM_ENVIO)} valor={ficha.origem} onChange={(v) => set('origem', v)} erro={erros.origem} />
      <Escolha
        rotulo={tr('{0} chegou *', aparelho)}
        opcoes={(Object.keys(SITUACAO) as (keyof typeof SITUACAO)[])
          .filter((k) => !drone || k === 'liga' || k === 'nao_liga')
          .map((k) => ({ value: k, label: SITUACAO[k], color: k === 'liga' ? colors.good : colors.critical }))}
        valor={ficha.situacao}
        onChange={(v) => set('situacao', v)}
        erro={erros.situacao}
      />
      <Escolha rotulo={tr('{0} com defeito?', aparelho)} opcoes={SIM_NAO} valor={simNao(ficha.defeito)} onChange={(v) => set('defeito', deSimNao(v))} />

      <Rotulo>{tr('Acompanha')}</Rotulo>
      <ChipsMulti
        opcoes={[
          { value: 'c1', label: tr('1 controle') },
          { value: 'c2', label: tr('2 controles') },
          { value: 'cabos', label: tr('Cabos') },
          { value: 'jogos', label: tr('Jogos') },
          { value: 'ap', label: tr('AP') },
        ]}
        valores={[
          ...(ficha.controles === 1 ? ['c1' as const] : ficha.controles === 2 ? ['c2' as const] : []),
          ...(ficha.cabos ? ['cabos' as const] : []),
          ...(ficha.jogos ? ['jogos' as const] : []),
          ...(ficha.ap ? ['ap' as const] : []),
        ]}
        onChange={(v) => {
          // 1 e 2 controles são exclusivos: vale o último marcado
          const c1 = v.includes('c1') && !(ficha.controles === 1 && v.includes('c2'));
          const c2 = v.includes('c2') && !(ficha.controles === 2 && v.includes('c1'));
          onChange({
            ...ficha,
            controles: c2 ? 2 : c1 ? 1 : undefined,
            cabos: v.includes('cabos') || undefined,
            jogos: v.includes('jogos') || undefined,
            ap: v.includes('ap') || undefined,
          });
        }}
      />

      {!drone && (
        <>
          <Escolha rotulo={tr('Modelo do console')} opcoes={MODELOS_CONSOLE} valor={ficha.modelo} onChange={(v) => set('modelo', v)} />
          <Escolha rotulo={tr('Versão')} opcoes={VERSOES_CONSOLE} valor={ficha.versao} onChange={(v) => set('versao', v)} />
          <Escolha rotulo={tr('Cor')} opcoes={CORES_CONSOLE.map((c) => ({ value: c, label: c }))} valor={CORES_CONSOLE.includes(cor) ? cor : undefined} onChange={(v) => onCor(v ?? '')} />
          <Rotulo>{tr('Controle com problema')}</Rotulo>
          <ChipsMulti opcoes={opcoes(PROBLEMAS_CONTROLE)} valores={ficha.controle ?? []} onChange={(v) => set('controle', v)} />
          <Rotulo>{tr('Serviço a fazer')}</Rotulo>
          <ChipsMulti opcoes={SERVICOS_CONSOLE.map((s) => ({ value: s, label: s }))} valores={ficha.servicos ?? []} onChange={(v) => set('servicos', v)} />
        </>
      )}
      <Campo label={tr('Serviço (detalhes)')} value={ficha.servico ?? ''} onChangeText={(t) => set('servico', t)} multiline placeholder={tr('O que a assistência deve fazer')} />
      <Campo label={tr('Vendedor (VEN)')} value={ficha.vendedor ?? ''} onChangeText={(t) => set('vendedor', t)} />
    </Card>
  );
}
