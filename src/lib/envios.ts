/** Monta as artes de envio (dashboard) e o texto do WhatsApp. Só apelidos e nenhuma posição. */
import type { Dados } from './dados';
import { escudoDoAdversario } from './dados';
import { golsDoJogador } from './estatisticas';
import { TIPO_GOL } from './pro';
import { gerarResumo, type Lista } from './resumoImagem';
import { supabase } from './supabase';
import { agregado, chamarDe, FASES, type Jogo } from './tipos';

const SIMBOLO = { V: '✅', E: '🤝', D: '❌' } as const;

function cabecalho(d: Dados, g: Jogo) {
  const camp = d.campeonatos.find((c) => c.id === g.campeonato_id);
  const fase = FASES.find(([k]) => k === g.fase)?.[1];
  return [camp?.nome ?? (g.tipo === 'amistoso' ? 'Amistoso' : null), fase, g.categoria].filter(Boolean).join(' · ');
}
function extraDoPlacar(d: Dados, g: Jogo) {
  const ex: string[] = [];
  if (g.penaltis && g.penaltis_pro != null && g.penaltis_contra != null) ex.push(`Pênaltis ${g.penaltis_pro} × ${g.penaltis_contra}`);
  const a = agregado(g, d.jogos);
  if (a) ex.push(`Agregado ${a.pro} × ${a.contra}`);
  return ex.join(' · ') || null;
}
function placar(d: Dados, g: Jogo) {
  const t = d.times.find((x) => x.id === g.time_id);
  return { time: t?.nome ?? 'Nosso time', escudoTime: t?.escudo_url, corTime: t?.cor, adversario: g.adversario, escudoAdversario: escudoDoAdversario(d, g.adversario),
    pro: g.gols_pro, contra: g.gols_contra, resultado: g.resultado, extra: extraDoPlacar(d, g) };
}

interface LinhaGol { jogador_id: string | null; nome: string | null; tipo: string | null; minuto: number | null }
async function golsDetalhados(jogoId: string): Promise<LinhaGol[]> {
  const { data } = await supabase.from('gols').select('jogador_id, nome, tipo, minuto').eq('jogo_id', jogoId).order('minuto', { nullsFirst: false });
  return (data ?? []) as LinhaGol[];
}

/** Arte 1: resultado do jogo (técnico → grupo do time). */
export async function montarResultado(d: Dados, g: Jogo): Promise<{ blob: Blob; texto: string }> {
  const t = d.times.find((x) => x.id === g.time_id);
  // quem fez: a súmula do técnico; sem súmula, os lançamentos dos atletas
  const sumula = (g.escalacao ?? []).filter((e) => e.nome.trim());
  const pessoas = sumula.length
    ? sumula.map((e) => ({ nome: e.nome.trim(), gols: e.gols ?? 0, assist: e.assistencias ?? 0, craque: !!e.craque }))
    : d.participacoes.filter((p) => p.jogo_id === g.id).map((p) => {
        const j = d.jogadores.find((x) => x.id === p.jogador_id);
        return { nome: j ? chamarDe(j) : 'Atleta', gols: golsDoJogador(g, p), assist: p.assistencias, craque: p.craque_do_jogo };
      });
  const det = await golsDetalhados(g.id);
  const artilheiros = pessoas.filter((p) => p.gols > 0).sort((a, b) => b.gols - a.gols);
  const garcons = pessoas.filter((p) => p.assist > 0).sort((a, b) => b.assist - a.assist);
  const craque = pessoas.find((p) => p.craque);
  const listaGols: Lista = det.length
    ? { titulo: '⚽ Gols', itens: det.slice(0, 8).map((x) => [`${x.nome ?? 'Atleta'}${x.tipo ? ` · ${TIPO_GOL[x.tipo] ?? x.tipo}` : ''}`, x.minuto != null ? `${x.minuto}'` : '⚽']) }
    : { titulo: '⚽ Gols', itens: artilheiros.slice(0, 8).map((p) => [p.nome, String(p.gols)]) };
  const listas: Lista[] = [listaGols, { titulo: '👟 Assistências', itens: garcons.slice(0, 8).map((p) => [p.nome, String(p.assist)]) }];
  const blob = await gerarResumo({
    etiqueta: 'Craque da Vez · Resultado', titulo: `${t?.nome ?? ''} × ${g.adversario}`, subtitulo: cabecalho(d, g),
    placar: placar(d, g),
    kpis: [[String(g.gols_pro), 'Gols'], [String(garcons.reduce((s, p) => s + p.assist, 0)), 'Assistências'], [craque ? craque.nome : '—', '⭐ Craque']],
    listas,
  });
  const linhas = ['🏆 CRAQUE DA VEZ – RESULTADO'];
  const cab = cabecalho(d, g); if (cab) linhas.push(cab);
  linhas.push('', `${t?.nome ?? ''} ${g.gols_pro} × ${g.gols_contra} ${g.adversario} ${SIMBOLO[g.resultado]}`);
  const ex = extraDoPlacar(d, g); if (ex) linhas.push(ex);
  if (artilheiros.length) linhas.push('', '⚽ Gols', ...artilheiros.map((p) => `• ${p.nome} – ${p.gols}`));
  if (garcons.length) linhas.push('', '👟 Assistências', ...garcons.map((p) => `• ${p.nome} – ${p.assist}`));
  if (craque) linhas.push('', `⭐ Craque do jogo: ${craque.nome}`);
  linhas.push('', 'Parabéns a todos os atletas! 💪');
  return { blob, texto: linhas.join('\n') };
}

/** Arte 3: "Meu jogo" (atleta → família). Só os números do próprio atleta: nenhum nome de outra criança. */
export async function montarMeuJogo(d: Dados, g: Jogo, jogadorId: string): Promise<{ blob: Blob; texto: string }> {
  const j = d.jogadores.find((x) => x.id === jogadorId);
  const p = d.participacoes.find((x) => x.jogo_id === g.id && x.jogador_id === jogadorId);
  const apelido = j ? chamarDe(j) : 'Atleta';
  const gols = p ? golsDoJogador(g, p) : 0, assist = p?.assistencias ?? 0;
  const meus = (await golsDetalhados(g.id)).filter((x) => x.jogador_id === jogadorId);
  const data = new Date(g.data_hora).toLocaleDateString('pt-BR');
  const blob = await gerarResumo({
    etiqueta: 'Craque da Vez · Meu jogo', titulo: apelido, subtitulo: [cabecalho(d, g), data].filter(Boolean).join(' · '),
    placar: placar(d, g),
    kpis: [[String(gols), gols === 1 ? 'Gol' : 'Gols'], [String(assist), 'Assistências'], [p?.craque_do_jogo ? '⭐' : '—', 'Craque do jogo']],
    listas: meus.length ? [{ titulo: '⚽ Meus gols', itens: meus.map((x, i) => [`Gol ${i + 1}${x.tipo ? ` · ${TIPO_GOL[x.tipo] ?? x.tipo}` : ''}`, x.minuto != null ? `${x.minuto}'` : '⚽']) }] : [],
    rodape: 'HOJE O DESTAQUE É VOCÊ! ⭐',
  });
  const t = d.times.find((x) => x.id === g.time_id);
  const partes = [gols ? `${gols} gol${gols === 1 ? '' : 's'}` : '', assist ? `${assist} assistência${assist === 1 ? '' : 's'}` : '', p?.craque_do_jogo ? 'craque do jogo ⭐' : ''].filter(Boolean);
  const texto = [`⚽ ${apelido} em campo!`, `${t?.nome ?? ''} ${g.gols_pro} × ${g.gols_contra} ${g.adversario} ${SIMBOLO[g.resultado]}`, partes.length ? partes.join(' · ') : 'Jogou com garra! 💪'].join('\n');
  return { blob, texto };
}
