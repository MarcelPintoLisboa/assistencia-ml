import { router } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { type Nivel, permissoesValidas } from './acessos';
import { useAuth } from './auth';
import {
  consumirDestino, consumirEmpresaPedida, definirDestino, definirEmpresaAtiva, definirUsuario, empresaAtiva, esperarPendencias, lerEmpresaSalva, registrarTroca, salvarEmpresaEscolhida,
} from './empresaAtiva';
import { registrarAbertura, registrarAcao } from './registro';
import { supabase } from './supabase';
import type { Empresa, EmpresaDaConta, Membro } from './types';
import { tr } from './idioma';

/** Administrador geral: libera os acessos de todas as empresas. */
export const ADMIN_PRINCIPAL = 'mapl11@hotmail.com';

export type Situacao = 'ok' | 'sem_acesso' | 'desativado';

interface ContaCtx {
  pronta: boolean;
  erro: string;
  situacao: Situacao;
  /** Empresa aberta (owner_id dos dados). null = sem acesso. */
  dono: string | null;
  /** administrador da empresa aberta (campo admin de assistencia_usuarios) */
  ehAdmin: boolean;
  /** administrador geral: vê todas as empresas e libera acesso em qualquer uma */
  ehAdminGeral: boolean;
  /** ainda usa a senha provisória */
  trocarSenha: boolean;
  /** nome da empresa aberta */
  empresa: string;
  /** empresas que a pessoa pode abrir (o administrador geral, todas) */
  empresas: EmpresaDaConta[];
  /** abre outra empresa: todo o app passa a mostrar os dados dela */
  trocarEmpresa: (id: string) => Promise<void>;
  email: string;
  /** false enquanto o script (supabase/migrations) não foi aplicado na base */
  equipeDisponivel: boolean;
  recarregarConta: () => Promise<void>;
  /** troca a senha do login e marca que a provisória já foi trocada */
  definirSenha: (nova: string) => Promise<void>;
}

type Estado = Pick<ContaCtx, 'pronta' | 'erro' | 'situacao' | 'dono' | 'trocarSenha' | 'empresa' | 'empresas' | 'equipeDisponivel'> & {
  admin: boolean;
  adminGeral: boolean;
};

const Ctx = createContext<ContaCtx | null>(null);

const funcaoInexistente = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(e.message ?? ''));

const tabelaInexistente = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|does not exist/i.test(e.message ?? ''));

const AVISO_SCRIPT =
  'Esta função precisa do script supabase/migrations/20261124_equipe_e_permissoes.sql rodado no Supabase (SQL Editor).';

export function ContaProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const email = (user?.email ?? '').toLowerCase();
  const pedido = useRef(0);
  const [estado, setEstado] = useState<Estado>({
    pronta: false, erro: '', situacao: 'ok', dono: null, trocarSenha: false, empresa: '', empresas: [],
    equipeDisponivel: false, admin: false, adminGeral: false,
  });

  const recarregarConta = useCallback(async () => {
    if (!userId) return;
    const vez = ++pedido.current;
    definirUsuario(userId);
    if (!empresaAtiva()) definirEmpresaAtiva(consumirEmpresaPedida() ?? (await lerEmpresaSalva(userId)));
    let { data, error } = await supabase.rpc('assistencia_minha_conta');
    // a empresa salva foi excluída ou o acesso a ela foi removido: abre a primeira da pessoa
    if (vez === pedido.current && !error && empresaAtiva() && data && !(data as { dono?: string | null }).dono) {
      definirEmpresaAtiva(null);
      ({ data, error } = await supabase.rpc('assistencia_minha_conta'));
    }
    // outra carga (ex.: troca de empresa) começou depois desta: vale a mais nova
    if (vez !== pedido.current) return;
    if (funcaoInexistente(error)) {
      // Base ainda sem o script: cada conta usa os próprios dados, como antes
      setEstado({
        pronta: true, erro: '', situacao: 'ok', dono: userId, trocarSenha: false, empresa: '', empresas: [],
        equipeDisponivel: false, admin: true, adminGeral: email === ADMIN_PRINCIPAL,
      });
      return;
    }
    if (error) {
      const texto = error.message;
      setEstado((s) => ({ ...s, pronta: true, erro: texto }));
      return;
    }
    const d = (data ?? {}) as {
      situacao?: Situacao; dono?: string | null; admin?: boolean; admin_geral?: boolean; trocar_senha?: boolean; empresa?: string | null;
      empresas?: EmpresaDaConta[];
    };
    const principal = email === ADMIN_PRINCIPAL;
    // Versão antiga do script (sem "situacao"): deduz pelo dono. O admin geral nunca fica de fora.
    const dono = d.dono ?? (principal ? userId : null);
    const situacao: Situacao = principal ? 'ok' : d.situacao ?? (dono ? 'ok' : 'desativado');
    definirEmpresaAtiva(d.empresas ? dono : null);
    if (dono && situacao === 'ok') registrarAbertura(userId, dono);
    setEstado({
      pronta: true, erro: '', situacao, dono, trocarSenha: !!d.trocar_senha, empresa: d.empresa ?? '', empresas: d.empresas ?? [],
      equipeDisponivel: true, admin: principal || !!d.admin, adminGeral: principal || !!d.admin_geral,
    });
  }, [userId, email]);

  const donoAtual = estado.dono;
  const trocarEmpresa = useCallback(async (id: string) => {
    if (!userId || id === donoAtual) return;
    // termina as gravações da empresa anterior antes de trocar
    await esperarPendencias();
    definirEmpresaAtiva(id);
    salvarEmpresaEscolhida(userId, id);
    const destino = consumirDestino() ?? '/';
    // sai das telas com registros da empresa anterior
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
    setEstado((s) => ({ ...s, pronta: false }));
    definirDestino(destino);
    await recarregarConta();
    if (empresaAtiva() === id) return;
    definirDestino('/');
    Alert.alert(tr('Empresa indisponível'), tr('Você não tem mais acesso a essa empresa.'));
  }, [userId, donoAtual, recarregarConta]);

  useEffect(() => {
    registrarTroca(estado.pronta && !estado.erro ? trocarEmpresa : null);
    return () => registrarTroca(null);
  }, [trocarEmpresa, estado.pronta, estado.erro]);


  useEffect(() => {
    Promise.resolve().then(recarregarConta);
  }, [recarregarConta]);

  const value = useMemo<ContaCtx>(() => {
    const { admin, adminGeral, ...resto } = estado;
    return {
      ...resto,
      email,
      ehAdminGeral: email === ADMIN_PRINCIPAL || adminGeral,
      ehAdmin: email === ADMIN_PRINCIPAL || admin,
      recarregarConta,
      trocarEmpresa,
      definirSenha: async (nova) => {
        const { error } = await supabase.auth.updateUser({ password: nova });
        if (error) {
          if (/different from the old/i.test(error.message)) throw new Error(tr('A nova senha precisa ser diferente da senha atual.'));
          throw error;
        }
        if (resto.equipeDisponivel) {
          const { error: e2 } = await supabase.rpc('assistencia_senha_trocada');
          if (e2) throw e2;
        }
        registrarAcao('trocou_senha');
        setEstado((s) => ({ ...s, trocarSenha: false }));
      },
    };
  }, [estado, email, recarregarConta, trocarEmpresa]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConta() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useConta deve ser usado dentro de ContaProvider');
  return c;
}

// ---------------- Acessos (somente administradores) ----------------

const membroApp = (r: Record<string, unknown>): Membro => ({
  id: r.id as string,
  email: r.email as string,
  nome: (r.nome as string) ?? '',
  admin: !!r.admin,
  nivel: (r.nivel as string) ?? null,
  ativo: r.ativo as boolean,
  dono: !!r.user_id && r.user_id === r.owner_id,
  trocarSenha: !!r.trocar_senha,
  criadoEm: r.criado_em as string,
});

/** Usuários de uma empresa (o banco só devolve os das empresas que a pessoa administra). */
export async function listarMembros(empresa: string): Promise<Membro[]> {
  const { data, error } = await supabase.from('assistencia_usuarios').select('*').eq('owner_id', empresa).order('criado_em');
  if (tabelaInexistente(error)) throw new Error(AVISO_SCRIPT);
  if (error) throw error;
  return (data as Record<string, unknown>[]).map(membroApp);
}

const AVISO_EMPRESAS =
  'O cadastro de empresas precisa do script supabase/migrations/20261225_empresas_e_acessos.sql rodado no Supabase (SQL Editor).';

/** A base ainda está com a regra antiga (só o administrador geral). */
const regraAntiga = (e: { message?: string } | null) => /administrador geral pode ver/i.test(e?.message ?? '');

/** Empresas que a pessoa administra: todas para o administrador geral. */
export async function listarEmpresas(): Promise<Empresa[]> {
  const { data, error } = await supabase.rpc('assistencia_empresas');
  if (funcaoInexistente(error)) throw new Error(AVISO_SCRIPT);
  if (regraAntiga(error)) throw new Error(AVISO_EMPRESAS);
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: r.owner_id as string,
    nome: (r.nome as string) || '',
    donoEmail: (r.dono_email as string) || '',
    usuarios: Number(r.usuarios) || 0,
  }));
}

/** Cria (id null) ou renomeia uma empresa. Devolve o id. */
export async function salvarEmpresa(id: string | null, nome: string): Promise<string> {
  const { data, error } = await supabase.rpc('assistencia_salvar_empresa', { p_id: id, p_nome: nome.trim() });
  if (funcaoInexistente(error)) throw new Error(AVISO_EMPRESAS);
  if (error) throw error;
  return data as string;
}

/** Exclusão lógica: os acessos são removidos e a empresa some das listas; os dados continuam no banco. */
export async function excluirEmpresa(id: string) {
  const { error } = await supabase.rpc('assistencia_excluir_empresa', { p_id: id });
  if (funcaoInexistente(error)) throw new Error(AVISO_EMPRESAS);
  if (error) throw error;
}

// ---------------- Níveis de acesso ----------------

/** Níveis cadastrados nas empresas que a pessoa administra. null = script 20261230_niveis_de_acesso.sql não rodado. */
export async function listarNiveis(): Promise<Nivel[] | null> {
  const { data, error } = await supabase.from('assistencia_niveis').select('*').order('nome');
  if (error && ['PGRST205', '42P01'].includes(error.code)) return null;
  if (error) throw error;
  return (data as { owner_id: string; id: string; nome: string; permissoes: string[] }[]).map((r) => ({
    id: r.id, empresa: r.owner_id, nome: r.nome, permissoes: permissoesValidas(r.permissoes),
  }));
}

export async function salvarNivel(n: Nivel) {
  const { error } = await supabase.from('assistencia_niveis')
    .upsert({ owner_id: n.empresa, id: n.id, nome: n.nome, permissoes: n.permissoes }, { onConflict: 'owner_id,id' });
  if (error?.code === '23505') throw new Error(tr('Já existe um nível "{0}".', n.nome));
  if (error) throw error;
}

export async function excluirNivel(empresa: string, id: string) {
  const { error } = await supabase.from('assistencia_niveis').delete().eq('owner_id', empresa).eq('id', id);
  if (error?.code === '23503') throw new Error(tr('Há usuários com este nível. Escolha outro nível para eles antes de excluir.'));
  if (error) throw error;
}

/** Permissão de uma pessoa em uma empresa */
export type Papel = 'admin' | 'usuario' | 'nenhum';

/** Acessos de uma pessoa nas empresas que o administrador logado enxerga. */
export async function listarAcessosDe(email: string): Promise<(Membro & { empresa: string })[]> {
  const { data, error } = await supabase.from('assistencia_usuarios').select('*').eq('email', email).order('criado_em');
  if (error) throw error;
  return (data as Record<string, unknown>[]).map((r) => ({ ...membroApp(r), empresa: r.owner_id as string }));
}

/**
 * Define em quais empresas a pessoa entra. Com senha: cadastra (se o e-mail já tinha login, só libera o
 * acesso e a senha dele não muda). senha null: altera quem já está cadastrado; empresas fora da lista não mudam.
 * nivel: só vale para o papel "usuario"; null = nível padrão.
 */
export async function definirAcessos(m: { nome: string; email: string; senha: string | null; acessos: { empresa: string; papel: Papel; nivel: string | null }[] }) {
  const campos = { p_email: m.email.trim().toLowerCase(), p_senha: m.senha, p_nome: m.nome.trim(), p_acessos: m.acessos };
  let { data, error } = await supabase.rpc('assistencia_definir_acessos_e_niveis', campos);
  // base ainda sem os níveis: só o papel
  if (funcaoInexistente(error) && m.acessos.every((a) => !a.nivel)) ({ data, error } = await supabase.rpc('assistencia_definir_acessos', campos));
  if (funcaoInexistente(error)) throw new Error(AVISO_EMPRESAS);
  if (error) throw error;
  return { jaTinhaConta: !!(data as { ja_tinha_conta: boolean }).ja_tinha_conta };
}

export async function alterarMembro(id: string, campos: Partial<Pick<Membro, 'nome' | 'ativo'>>) {
  const { error } = await supabase.from('assistencia_usuarios').update(campos).eq('id', id);
  if (error) throw error;
}

/** Nova senha provisória. O administrador de empresa só consegue para quem não usa outra empresa ou outro app. */
export async function redefinirSenha(id: string, senha: string, email: string) {
  const { error } = await supabase.rpc('assistencia_redefinir_senha', { p_id: id, p_senha: senha });
  if (funcaoInexistente(error)) throw new Error(AVISO_SCRIPT);
  if (error) throw error;
  registrarAcao('nova_senha', email); // só o e-mail: a senha nunca vai para o registro
}

/** Senha provisória simples de ditar: 3 letras + 4 números. */
export function gerarSenhaProvisoria() {
  const letras = 'abcdefghjkmnpqrstuvwxyz';
  let s = '';
  for (let i = 0; i < 3; i++) s += letras[Math.floor(Math.random() * letras.length)];
  for (let i = 0; i < 4; i++) s += Math.floor(Math.random() * 10);
  return s;
}
