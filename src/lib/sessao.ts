import type { SupabaseClient } from '@supabase/supabase-js';

type Auth = Pick<SupabaseClient['auth'], 'getSession' | 'refreshSession'>;

/** Intervalo mínimo entre renovações forçadas, para não insistir se o servidor continuar recusando. */
const ESPERA_MS = 60_000;

/**
 * fetch do Supabase que renova o login vencido e repete a consulta uma vez.
 * O supabase-js decide quando renovar pelo relógio do aparelho: com o relógio atrasado ele acha que o
 * login ainda vale e o banco responde 401 (JWT expired). Aqui quem decide é a resposta do servidor.
 */
export function fetchComRenovacao(auth: () => Auth): typeof fetch {
  let renovando: Promise<string | null> | null = null;
  let ultima = -Infinity;

  const renovar = () => {
    renovando ??= (async () => {
      // performance.now() não muda se o relógio do aparelho for acertado
      if (performance.now() - ultima < ESPERA_MS) return null;
      ultima = performance.now();
      const { data } = await auth().refreshSession();
      return data.session?.access_token ?? null;
    })().finally(() => {
      renovando = null;
    });
    return renovando;
  };

  return async (entrada, init) => {
    const resp = await fetch(entrada, init);
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if (resp.status !== 401 || !url.includes('/rest/v1/')) return resp;
    // PGRST301 / PGRST303 = login vencido ou inválido (outros 401 são falta de permissão)
    const corpo = (await resp.clone().json().catch(() => null)) as { code?: string } | null;
    if (!corpo?.code?.startsWith('PGRST30')) return resp;

    const headers = new Headers(init?.headers);
    try {
      // outra consulta pode já ter renovado enquanto esta esperava
      const atual = (await auth().getSession()).data.session?.access_token;
      if (!atual) return resp;
      const token = headers.get('Authorization') !== `Bearer ${atual}` ? atual : await renovar();
      if (!token) return resp;
      headers.set('Authorization', `Bearer ${token}`);
    } catch {
      return resp;
    }
    return fetch(entrada, { ...init, headers });
  };
}

/** true se o login foi emitido "no futuro": o relógio do aparelho está atrasado (tolerância de 5 min). */
export function relogioAtrasado(token: string | undefined): boolean {
  try {
    const parte = (token ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { iat } = JSON.parse(atob(parte)) as { iat?: number };
    return !!iat && iat * 1000 - Date.now() > 5 * 60_000;
  } catch {
    return false;
  }
}
