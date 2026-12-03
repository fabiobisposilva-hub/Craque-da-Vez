// Craque da Vez: entrar com digital (WebAuthn / passkey).
// Ações: registrar-opcoes, registrar (pessoa logada) · entrar-opcoes, entrar (sem login).
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from 'npm:@simplewebauthn/server@10.0.1';
import { isoBase64URL } from 'npm:@simplewebauthn/server@10.0.1/helpers';

const RP_ID = 'craquedavez.vercel.app';
const ORIGEM = 'https://craquedavez.vercel.app';
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const cors = { 'Access-Control-Allow-Origin': ORIGEM, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const erro = (m: string, s = 400) => json({ erro: m }, s);

async function usuarioDaSessao(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ?? null;
}
async function novoDesafio(desafio: string, usuario: string | null) {
  await admin.from('desafios_acesso').delete().lt('criado_em', new Date(Date.now() - 5 * 60000).toISOString());
  const { data, error } = await admin.from('desafios_acesso').insert({ desafio, usuario_id: usuario }).select('id').single();
  if (error) throw error;
  return data.id as string;
}
async function usarDesafio(id: string) {
  const { data } = await admin.from('desafios_acesso').delete().eq('id', id).gte('criado_em', new Date(Date.now() - 5 * 60000).toISOString()).select('desafio, usuario_id').maybeSingle();
  return data as { desafio: string; usuario_id: string | null } | null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const corpo = await req.json().catch(() => ({}));
    const acao = corpo.acao as string;

    if (acao === 'registrar-opcoes' || acao === 'registrar') {
      const u = await usuarioDaSessao(req);
      if (!u) return erro('Entre na sua conta primeiro.', 401);
      if (acao === 'registrar-opcoes') {
        const { data: minhas } = await admin.from('chaves_acesso').select('id, transportes').eq('usuario_id', u.id);
        const opcoes = await generateRegistrationOptions({
          rpName: 'Craque da Vez', rpID: RP_ID, userName: u.email ?? u.id, userDisplayName: u.email ?? 'Craque da Vez',
          userID: new TextEncoder().encode(u.id), attestationType: 'none',
          excludeCredentials: (minhas ?? []).map((c) => ({ id: c.id, transports: c.transportes ?? undefined })),
          authenticatorSelection: { residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' },
        });
        return json({ opcoes, desafio_id: await novoDesafio(opcoes.challenge, u.id) });
      }
      const d = await usarDesafio(corpo.desafio_id);
      if (!d || d.usuario_id !== u.id) return erro('O pedido expirou. Tente de novo.');
      const v = await verifyRegistrationResponse({ response: corpo.resposta, expectedChallenge: d.desafio, expectedOrigin: ORIGEM, expectedRPID: RP_ID, requireUserVerification: true });
      if (!v.verified || !v.registrationInfo) return erro('Não consegui confirmar a digital.');
      const info = v.registrationInfo;
      const { error } = await admin.from('chaves_acesso').insert({
        id: info.credentialID, usuario_id: u.id, chave_publica: isoBase64URL.fromBuffer(info.credentialPublicKey),
        contador: info.counter, transportes: corpo.resposta?.response?.transports ?? null, aparelho: String(corpo.aparelho ?? '').slice(0, 120),
      });
      if (error) throw error;
      return json({ ok: true });
    }

    if (acao === 'entrar-opcoes') {
      const opcoes = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: 'required' });
      return json({ opcoes, desafio_id: await novoDesafio(opcoes.challenge, null) });
    }

    if (acao === 'entrar') {
      const d = await usarDesafio(corpo.desafio_id);
      if (!d) return erro('O pedido expirou. Tente de novo.');
      const { data: chave } = await admin.from('chaves_acesso').select('*').eq('id', corpo.resposta?.id ?? '').maybeSingle();
      if (!chave) return erro('Esta digital não está ligada a nenhuma conta. Entre com e-mail e senha e ative de novo.');
      const v = await verifyAuthenticationResponse({
        response: corpo.resposta, expectedChallenge: d.desafio, expectedOrigin: ORIGEM, expectedRPID: RP_ID, requireUserVerification: true,
        authenticator: { credentialID: chave.id, credentialPublicKey: isoBase64URL.toBuffer(chave.chave_publica), counter: Number(chave.contador), transports: chave.transportes ?? undefined },
      });
      if (!v.verified) return erro('Digital não confirmada.');
      await admin.from('chaves_acesso').update({ contador: v.authenticationInfo.newCounter, usado_em: new Date().toISOString() }).eq('id', chave.id);
      const { data: usr } = await admin.auth.admin.getUserById(chave.usuario_id);
      if (!usr.user?.email) return erro('Conta não encontrada.');
      const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: usr.user.email });
      if (error) throw error;
      return json({ token_hash: link.properties.hashed_token });
    }
    return erro('Ação desconhecida.');
  } catch (e) {
    console.error(e);
    return json({ erro: 'Não deu certo agora. Tente de novo ou entre com e-mail e senha.', detalhe: String((e as Error)?.message ?? e).slice(0, 200) }, 500);
  }
});
