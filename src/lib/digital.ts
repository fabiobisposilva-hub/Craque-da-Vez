import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { supabase } from './supabase';

const CHAVE = 'craque:digital';
const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

async function chamar(corpo: Record<string, unknown>, comSessao = false) {
  const headers: Record<string, string> = { apikey: anon, 'Content-Type': 'application/json' };
  if (comSessao) {
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  const r = await fetch(`${url}/functions/v1/digital`, { method: 'POST', headers, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro ?? 'Não deu certo agora. Tente de novo.');
  return j;
}

/** O aparelho tem digital/rosto que o navegador consegue usar? */
export async function temDigital(): Promise<boolean> {
  try { return browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable()); } catch { return false; }
}
/** Este aparelho já tem a entrada com digital ligada? */
export function digitalLigada(): boolean {
  try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; }
}
export function marcarDigital(ligada: boolean) {
  try { if (ligada) localStorage.setItem(CHAVE, '1'); else localStorage.removeItem(CHAVE); } catch { /* */ }
}

const cancelou = (e: unknown) => /NotAllowed|AbortError|cancel/i.test(String((e as Error)?.name ?? e) + String((e as Error)?.message ?? ''));

/** Liga a digital neste aparelho (a pessoa precisa estar logada). */
export async function ativarDigital() {
  const { opcoes, desafio_id } = await chamar({ acao: 'registrar-opcoes' }, true);
  let resposta;
  try { resposta = await startRegistration(opcoes); } catch (e) { if (cancelou(e)) throw new Error('Cancelado.'); throw e; }
  await chamar({ acao: 'registrar', desafio_id, resposta, aparelho: navigator.userAgent.slice(0, 120) }, true);
  marcarDigital(true);
}

/** Entra na conta com a digital. */
export async function entrarComDigital() {
  const { opcoes, desafio_id } = await chamar({ acao: 'entrar-opcoes' });
  let resposta;
  try { resposta = await startAuthentication(opcoes); } catch (e) { if (cancelou(e)) throw new Error('Cancelado.'); throw e; }
  const { token_hash } = await chamar({ acao: 'entrar', desafio_id, resposta });
  const { error } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash });
  if (error) throw error;
  marcarDigital(true);
}

/** Desliga: apaga as chaves desta conta e esquece neste aparelho. */
export async function desligarDigital() {
  const { data } = await supabase.auth.getUser();
  if (data.user) await supabase.from('chaves_acesso').delete().eq('usuario_id', data.user.id);
  marcarDigital(false);
}
