import { mensagemTecnica } from './erros';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configurado = Boolean(url && chave);

export const supabase = createClient(url ?? 'http://localhost', chave ?? 'sem-chave');

/** Traduz as mensagens mais comuns do Supabase Auth. */
/** O app ficou aberto durante uma atualização: os pedaços da versão antiga não existem mais no servidor. */
export function versaoVelha(msg: string) {
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload/i.test(msg);
}
/** Recarrega uma vez para pegar a versão nova (não fica em laço se o problema for outro). */
export function recarregarVersaoNova() {
  try {
    const ultima = Number(sessionStorage.getItem('recarregou-versao') ?? 0);
    if (Date.now() - ultima < 30000) return;
    sessionStorage.setItem('recarregou-versao', String(Date.now()));
  } catch { /* sem sessionStorage: recarrega assim mesmo */ }
  location.reload();
}

import { mensagemSenhaRecusada } from './senha';

export function mensagemDeErro(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);
  if (versaoVelha(msg)) { recarregarVersaoNova(); return 'O app foi atualizado. Abrindo a versão nova… tente de novo em seguida.'; }
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  // não confirma se o e-mail já tem conta (F7)
  if (/User already registered/i.test(msg)) return 'Não foi possível criar a conta com este e-mail. Se você já tem conta, toque em "Entrar" ou em "Esqueci a senha".';
  const senha = mensagemSenhaRecusada(e);
  if (senha) return senha;
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  if (/captcha/i.test(msg)) return 'Confirme que você não é um robô e tente de novo.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/Database error saving new user/i.test(msg))
    return 'Não foi possível criar a conta. Só maiores de 18 anos criam conta.';
  // erro técnico não aparece cru (F12): só no console
  const tecnica = mensagemTecnica(msg);
  if (tecnica) { console.warn('erro técnico:', msg); return tecnica; }
  return msg;
}

/** "Entrar com Google" só aparece quando o Google estiver ligado no Supabase. */
export async function googleAtivo(): Promise<boolean> {
  if (!url || !chave) return false;
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: chave } });
    const j = await r.json();
    return j?.external?.google === true;
  } catch { return false; }
}
export function entrarComGoogle() {
  return supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } });
}

/** Código de convite que veio no link (…/?convite=ABC123): guardado até a pessoa entrar. */
export function guardarConviteDoLink() {
  try {
    const c = new URLSearchParams(location.search).get('convite');
    if (c) localStorage.setItem('craque:convite', c.trim().toUpperCase());
    const t = new URLSearchParams(location.search).get('time');
    if (t) {
      localStorage.setItem('craque:time', t.trim().toUpperCase());
      const cat = new URLSearchParams(location.search).get('cat');
      if (cat) localStorage.setItem('craque:time-cat', cat); else localStorage.removeItem('craque:time-cat');
    }
    const col = location.pathname.match(/^\/colaborar\/([A-Za-z0-9]+)$/);
    if (col) localStorage.setItem('craque:colaborar', col[1]);
    const s = new URLSearchParams(location.search).get('seguir');
    if (s) localStorage.setItem('craque:seguir', s.trim().toUpperCase());
  } catch { /* sem armazenamento */ }
}
export function colabGuardado(): string | null {
  try { return localStorage.getItem('craque:colaborar'); } catch { return null; }
}
export function esquecerColab() {
  try { localStorage.removeItem('craque:colaborar'); } catch { /* */ }
}
export function conviteGuardado(): string | null {
  try { return localStorage.getItem('craque:convite'); } catch { return null; }
}
export function esquecerConvite() {
  try { localStorage.removeItem('craque:convite'); } catch { /* */ }
}

/** Código do link de seguir (…/?seguir=ABC123): guardado até a pessoa entrar. */
export function seguirGuardado(): string | null {
  try { return localStorage.getItem('craque:seguir'); } catch { return null; }
}
export function esquecerSeguir() {
  try { localStorage.removeItem('craque:seguir'); } catch { /* */ }
}

/** Código do time que veio no link do técnico (…/?time=ABC123): guardado até a criança entrar no time. */
export function timeGuardado(): string | null {
  try { return localStorage.getItem('craque:time'); } catch { return null; }
}
export function esquecerTime() {
  try { localStorage.removeItem('craque:time'); localStorage.removeItem('craque:time-cat'); } catch { /* */ }
}
export function categoriaGuardada(): string | null {
  try { return localStorage.getItem('craque:time-cat'); } catch { return null; }
}
/** Link que o técnico manda às famílias (com a categoria, quando escolhida). */
export const linkDoTime = (codigo: string, categoria?: string | null) =>
  `${location.origin}/?time=${encodeURIComponent(codigo)}${categoria ? `&cat=${encodeURIComponent(categoria)}` : ''}`;
