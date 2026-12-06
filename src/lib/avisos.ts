import { supabase } from './supabase';

/** Chave pública dos avisos (pode ficar no código; a privada fica só no servidor). */
const VAPID_PUBLICA = 'BPDxBQlKQqynsSU1pNJfHa4YNK8SmhGI1BVSw3upfOaDQ9tfJVXV-eu55gjETaiI1tH1xDVSjYl7PGCREMGtVH0';

function chaveParaBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function avisosSuportados(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
export function avisosLigados(): boolean {
  return avisosSuportados() && Notification.permission === 'granted' && localStorage.getItem('craque:avisos') === '1';
}

/** Pede permissão e liga os avisos neste aparelho. */
export async function ligarAvisos() {
  if (!avisosSuportados()) throw new Error('Este celular não recebe avisos pelo navegador. No iPhone, instale o app na tela de início primeiro.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Os avisos ficaram bloqueados. Libere nas configurações do celular para este app.');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(VAPID_PUBLICA) }));
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { data } = await supabase.auth.getSession();
  const { error } = await supabase.from('inscricoes_aviso').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, usuario_id: data.session?.user.id });
  if (error) throw error;
  try { localStorage.setItem('craque:avisos', '1'); } catch { /* */ }
}

export async function desligarAvisos() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await supabase.from('inscricoes_aviso').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  } finally { try { localStorage.removeItem('craque:avisos'); } catch { /* */ } }
}
