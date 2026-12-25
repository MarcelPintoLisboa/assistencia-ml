// Aparência (escuro/claro) e idioma (português/inglês) do usuário logado.
// Ficam no próprio login (user_metadata do Supabase), então valem em qualquer aparelho; uma cópia no
// aparelho evita piscar ao abrir e guarda a escolha feita sem internet até conseguir enviar.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Appearance, Platform } from 'react-native';
import { aplicarTema, colors, type Tema } from '../theme';
import { useAuth } from './auth';
import { definirIdioma, type Idioma } from './idioma';
import { supabase } from './supabase';

type Preferencias = { tema: Tema; idioma: Idioma };
type Copia = Preferencias & { userId?: string; pendente?: boolean };

const CHAVE = '@assistencia-ml/preferencias-v1';
const CAMPO = 'assistencia_preferencias';
const PADRAO: Preferencias = { tema: 'claro', idioma: 'pt' };

// Até a 1.16 o app abria no escuro e gravava isso mesmo sem a pessoa escolher. Só vale o escuro gravado com esta versão.
const VERSAO = 2;

const validar = (v: unknown): Preferencias => {
  const p = (v ?? {}) as Partial<Preferencias> & { versao?: number };
  return { tema: p.tema === 'escuro' && p.versao === VERSAO ? 'escuro' : PADRAO.tema, idioma: p.idioma === 'en' ? 'en' : PADRAO.idioma };
};
const iguais = (a: Preferencias, b: Preferencias) => a.tema === b.tema && a.idioma === b.idioma;

/** Troca as cores e os textos usados no próximo desenho, e avisa o sistema (teclado, janelas nativas, barra de rolagem). */
function aplicar(p: Preferencias) {
  aplicarTema(p.tema);
  definirIdioma(p.idioma);
  if (Platform.OS === 'web') {
    const html = globalThis.document?.documentElement;
    if (html) {
      html.style.colorScheme = p.tema === 'claro' ? 'light' : 'dark';
      html.lang = p.idioma === 'en' ? 'en' : 'pt-BR';
    }
  } else {
    Appearance.setColorScheme(p.tema === 'claro' ? 'light' : 'dark');
  }
  SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});
}

interface PreferenciasCtx extends Preferencias {
  pronto: boolean;
  /** muda quando o tema ou o idioma mudam: use como key para redesenhar */
  versao: string;
  alterar: (p: Partial<Preferencias>) => void;
}

const Ctx = createContext<PreferenciasCtx | null>(null);

export function PreferenciasProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<Preferencias>(PADRAO);
  const [pronto, setPronto] = useState(false);
  const copia = useRef<Copia>(PADRAO);
  const enviando = useRef(false);

  const usar = useCallback((c: Copia) => {
    copia.current = c;
    aplicar(c);
    setPrefs((p) => (iguais(p, c) ? p : { tema: c.tema, idioma: c.idioma }));
    AsyncStorage.setItem(CHAVE, JSON.stringify({ ...c, versao: VERSAO })).catch(() => {});
  }, []);

  // manda a escolha para o login; se falhar (sem internet), tenta de novo na próxima vez que abrir
  const enviar = useCallback(async () => {
    if (enviando.current) return;
    enviando.current = true;
    try {
      while (copia.current.pendente) {
        const c = copia.current;
        const { error } = await supabase.auth.updateUser({ data: { [CAMPO]: { tema: c.tema, idioma: c.idioma, versao: VERSAO } } });
        if (error) break;
        if (copia.current === c) usar({ ...c, pendente: false });
      }
    } catch {
      // fica pendente
    } finally {
      enviando.current = false;
    }
  }, [usar]);

  useEffect(() => {
    AsyncStorage.getItem(CHAVE)
      .then((t) => {
        const c: Copia = t ? JSON.parse(t) : PADRAO;
        usar({ ...validar(c), userId: c.userId, pendente: c.pendente });
      })
      .catch(() => {})
      .finally(() => setPronto(true));
  }, [usar]);

  // cada usuário tem a sua escolha
  useEffect(() => {
    if (!pronto || !user) return;
    Promise.resolve().then(() => {
      const c = copia.current;
      if (c.userId === user.id && c.pendente) return enviar();
      usar({ ...validar(user.user_metadata?.[CAMPO]), userId: user.id });
    });
  }, [pronto, user, usar, enviar]);

  const value = useMemo<PreferenciasCtx>(
    () => ({
      ...prefs,
      pronto,
      versao: `${prefs.tema}-${prefs.idioma}`,
      alterar: (p) => {
        usar({ ...copia.current, ...p, userId: user?.id, pendente: true });
        enviar();
      },
    }),
    [prefs, pronto, user?.id, usar, enviar],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePreferencias() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePreferencias deve ser usado dentro de PreferenciasProvider');
  return ctx;
}
