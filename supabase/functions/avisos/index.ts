// Craque da Vez: avisos no celular (Web Push).
// Chamado pelo próprio banco (agendamento de hora em hora e quando alguém curte/comenta), com um segredo.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import webpush from 'npm:web-push@3.6.7';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
webpush.setVapidDetails('https://craquedavez.vercel.app', Deno.env.get('VAPID_PUBLICA')!, Deno.env.get('VAPID_PRIVADA')!);
const SEGREDO = Deno.env.get('AVISOS_SEGREDO')!;
const FUSO = -3; // Brasília
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });

type Aviso = { titulo: string; texto: string; url: string };

/** Manda uma vez só: se ninguém recebeu (ninguém com avisos ligados), tenta de novo na próxima rodada. */
async function avisarUmaVez(chave: string, usuarios: string[], a: Aviso): Promise<number> {
  const { data: ja } = await admin.from('avisos_enviados').select('chave').eq('chave', chave).maybeSingle();
  if (ja) return 0;
  const n = await enviar(usuarios, a);
  if (n > 0) await admin.from('avisos_enviados').insert({ chave });
  return n;
}
async function enviar(usuarios: string[], a: Aviso) {
  const ids = [...new Set(usuarios)];
  if (!ids.length) return 0;
  const { data: subs } = await admin.from('inscricoes_aviso').select('*').in('usuario_id', ids);
  let n = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(a), { TTL: 3600 * 12 });
      n++;
    } catch (e) {
      const st = (e as { statusCode?: number }).statusCode;
      if (st === 404 || st === 410) await admin.from('inscricoes_aviso').delete().eq('endpoint', s.endpoint);
    }
  }
  return n;
}
const hora = (iso: string) => new Date(new Date(iso).getTime() + FUSO * 3600e3).toISOString().slice(11, 16).replace(':', 'h');
const faseNome = (f: string | null) => (f === 'final' ? ' (Grande final)' : f === 'semifinal' ? ' (Semifinal)' : f === 'terceiro' ? ' (Disputa de 3º e 4º)' : '');

async function familiaDoTime(timeId: string, soQuemLanca: boolean): Promise<string[]> {
  const { data: t } = await admin.from('times').select('tipo, dono_id').eq('id', timeId).single();
  if (soQuemLanca && t?.tipo === 'tecnico') return [t.dono_id];
  const { data: el } = await admin.from('jogador_times').select('jogador_id').eq('time_id', timeId).eq('status', 'ativo');
  const jids = (el ?? []).map((x) => x.jogador_id);
  if (!jids.length) return t?.dono_id ? [t.dono_id] : [];
  let q = admin.from('jogador_responsaveis').select('usuario_id').in('jogador_id', jids).eq('status', 'ativo');
  if (soQuemLanca) q = q.in('papel', ['titular', 'responsavel']);
  const { data: r } = await q;
  return [...(r ?? []).map((x) => x.usuario_id), ...(t?.tipo === 'tecnico' && t.dono_id ? [t.dono_id] : [])];
}

async function rodada() {
  const agora = Date.now();
  const local = new Date(agora + FUSO * 3600e3);
  let enviados = 0;
  // 1) Véspera: a partir das 19h, avisa os jogos de amanhã
  if (local.getUTCHours() >= 19) {
    const amanha = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - FUSO * 3600e3);
    const depois = new Date(amanha.getTime() + 24 * 3600e3);
    const { data: jogos } = await admin.from('jogos').select('id, time_id, adversario, data_hora, fase, times(nome)')
      .gte('data_hora', amanha.toISOString()).lt('data_hora', depois.toISOString()).is('substituido_por', null);
    for (const g of jogos ?? []) {
      const nome = (g as unknown as { times: { nome: string } }).times?.nome ?? 'Seu time';
      enviados += await avisarUmaVez('vespera:' + g.id, await familiaDoTime(g.time_id, false), { titulo: 'Amanhã tem jogo!', texto: `${nome} × ${g.adversario} às ${hora(g.data_hora)}${faseNome(g.fase)}`, url: `/jogo/${g.id}` });
    }
  }
  // 2) Placar: 2 horas depois do horário, se ninguém lançou o resultado
  const { data: pend } = await admin.from('jogos').select('id, time_id, adversario, data_hora, times(nome)')
    .eq('encerrado', false).lte('data_hora', new Date(agora - 2 * 3600e3).toISOString()).gte('data_hora', new Date(agora - 30 * 3600e3).toISOString()).is('substituido_por', null);
  for (const g of pend ?? []) {
    const nome = (g as unknown as { times: { nome: string } }).times?.nome ?? 'Seu time';
    enviados += await avisarUmaVez('placar:' + g.id, await familiaDoTime(g.time_id, true), { titulo: 'Como foi o jogo?', texto: `${nome} × ${g.adversario}: lance o placar`, url: `/jogo/${g.id}/editar` });
  }
  return enviados;
}

async function interacao(b: { tipo: string; jogo_id: string; jogador_id: string; usuario_id: string; alvo: string }) {
  const [{ data: quem }, { data: atleta }, { data: resp }] = await Promise.all([
    admin.from('usuarios').select('nome').eq('id', b.usuario_id).single(),
    admin.from('jogadores').select('apelido, nome').eq('id', b.jogador_id).single(),
    admin.from('jogador_responsaveis').select('usuario_id').eq('jogador_id', b.jogador_id).eq('status', 'ativo').in('papel', ['titular', 'responsavel']),
  ]);
  const nome = (quem?.nome ?? 'Alguém da família').split(' ')[0];
  const apelido = atleta?.apelido || (atleta?.nome ?? '').split(' ')[0];
  const oque = b.alvo === 'gols' ? `o gol de ${apelido}` : `a partida de ${apelido}`;
  const texto = b.tipo === 'curtida' ? `${nome} curtiu ${oque}` : `${nome} comentou ${oque}`;
  const para = (resp ?? []).map((x) => x.usuario_id).filter((u) => u !== b.usuario_id);
  // Curtida: uma vez por pessoa e item (descurtir e curtir de novo não repete). Comentário: sempre.
  if (b.tipo === 'curtida') return avisarUmaVez(`curtida:${b.jogo_id}:${b.jogador_id}:${b.alvo}:${b.usuario_id}`, para, { titulo: 'Craque da Vez', texto, url: `/jogo/${b.jogo_id}` });
  return enviar(para, { titulo: 'Craque da Vez', texto, url: `/jogo/${b.jogo_id}` });
}

Deno.serve(async (req) => {
  if (req.headers.get('x-segredo') !== SEGREDO) return json({ erro: 'não autorizado' }, 401);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.tipo === 'rodada') return json({ enviados: await rodada() });
    if (b.tipo === 'curtida' || b.tipo === 'comentario') return json({ enviados: await interacao(b) });
    return json({ erro: 'tipo desconhecido' }, 400);
  } catch (e) {
    console.error(e);
    return json({ erro: String((e as Error)?.message ?? e).slice(0, 200) }, 500);
  }
});
