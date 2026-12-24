/** Monta os números da retrospectiva (do time ou do atleta) a partir dos jogos já lançados no app. */
import type { Dados } from './dados';
import { golsDoJogador } from './estatisticas';
import { contaNasEstatisticas, type Jogo, type Time } from './tipos';
import type { Retro } from './retrospectiva';

const pct = (v: number, e: number, j: number) => (j ? ((3 * v + e) / (3 * j)) * 100 : 0).toFixed(2).replace('.', ',') + '%';
const sinal = (n: number) => (n > 0 ? `+${n}` : String(n));
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const SELO: Record<string, string> = { campeao: 'CAMPEÃO', vice: 'VICE-CAMPEÃO', terceiro: '3º LUGAR' };

export interface Escolha { ano: number; categoria: string | null; soCampeonatos: boolean }

/** Jogos do time que contam na temporada escolhida. */
export function jogosDoTime(d: Dados, timeId: string, e: Escolha): Jogo[] {
  return d.jogos.filter((j) => j.time_id === timeId && !j.substituido_por && new Date(j.data_hora) <= new Date() && contaNasEstatisticas(j)
    && new Date(j.data_hora).getFullYear() === e.ano && (!e.categoria || j.categoria === e.categoria) && (!e.soCampeonatos || j.tipo === 'campeonato'))
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
}

function placar(js: Jogo[]) {
  const v = js.filter((j) => j.resultado === 'V').length, e = js.filter((j) => j.resultado === 'E').length, dd = js.filter((j) => j.resultado === 'D').length;
  const gp = js.reduce((s, j) => s + j.gols_pro, 0), gc = js.reduce((s, j) => s + j.gols_contra, 0);
  return { j: js.length, v, e, d: dd, gp, gc };
}
function resumoLinha(p: { j: number; v: number; e: number; d: number }) {
  return [plural(p.j, 'jogo', 'jogos'), p.v && plural(p.v, 'vitória', 'vitórias'), p.e && plural(p.e, 'empate', 'empates'), p.d && plural(p.d, 'derrota', 'derrotas')].filter(Boolean).join(' • ');
}
function porCompeticao(d: Dados, js: Jogo[]) {
  const grupos = new Map<string, Jogo[]>();
  for (const j of js) { const k = j.campeonato_id ?? `tipo:${j.tipo}`; grupos.set(k, [...(grupos.get(k) ?? []), j]); }
  return [...grupos.entries()].map(([k, g]) => {
    const c = d.campeonatos.find((x) => x.id === k);
    const nome = c?.nome ?? (k === 'tipo:amistoso' ? 'Amistosos' : k === 'tipo:campeonato' ? 'Campeonatos' : 'Outros jogos');
    return { nome, camp: c, jogos: g, p: placar(g) };
  }).sort((a, b) => b.jogos.length - a.jogos.length);
}

/** Gols de cada atleta do time: atletas do app (participações) + nomes da súmula do técnico. */
export function golsPorAtleta(d: Dados, js: Jogo[], nomeDoAtleta: (id: string) => string) {
  const conta = new Map<string, { nome: string; gols: number }>();
  const somar = (k: string, nome: string, n: number) => { if (n <= 0) return; const a = conta.get(k) ?? { nome, gols: 0 }; a.gols += n; conta.set(k, a); };
  for (const j of js) {
    const parts = d.participacoes.filter((p) => p.jogo_id === j.id);
    const nomesNoApp = new Set<string>();
    for (const p of parts) {
      const jog = d.jogadores.find((x) => x.id === p.jogador_id);
      [jog?.nome, jog?.apelido, nomeDoAtleta(p.jogador_id)].forEach((n) => n && nomesNoApp.add(n.trim().toLowerCase()));
      somar(p.jogador_id, nomeDoAtleta(p.jogador_id), golsDoJogador(j, p));
    }
    for (const s of j.escalacao ?? []) {
      const k = s.nome.trim().toLowerCase();
      if (!k || nomesNoApp.has(k)) continue;
      somar(`n:${k}`, s.nome.trim(), s.gols ?? 0);
    }
  }
  // o mesmo nome (atleta do app e nome na súmula de outro jogo) vira uma linha só
  const porNome = new Map<string, { nome: string; gols: number }>();
  for (const a of conta.values()) { const k = a.nome.toLowerCase(); const x = porNome.get(k); if (x) x.gols += a.gols; else porNome.set(k, { ...a }); }
  return [...porNome.values()].sort((a, b) => b.gols - a.gols || a.nome.localeCompare(b.nome));
}

/** Retrospectiva do time (para o técnico). */
export function retroDoTime(d: Dados, t: Time, e: Escolha, nomeDoAtleta: (id: string) => string): Omit<Retro, 'fotos'> {
  const js = jogosDoTime(d, t.id, e), p = placar(js), comps = porCompeticao(d, js);
  const titulos = comps.filter((c) => c.camp && SELO[c.camp.situacao]);
  const campeao = titulos.filter((c) => c.camp!.situacao === 'campeao').length;
  const gols = golsPorAtleta(d, js, nomeDoAtleta);
  const cat = e.categoria ?? 'Todas as categorias';
  const rodape = `TEMPORADA ${e.ano} • BALANÇO ESPORTIVO`;
  return {
    time: t.nome, escudo: t.escudo_url, cor: t.cor, ano: e.ano, cabecalho: t.nome, rodape,
    capa: { topo: `RETROSPECTIVA ${e.ano}`, linha1: 'UMA TEMPORADA', linha2: 'PARA LEMBRAR.', sub: `${cat} | ${e.ano} - Análise do ano.` },
    numeros: {
      titulo: 'A temporada em números', sub: e.soCampeonatos ? 'Apenas partidas oficiais de campeonato.' : 'Jogos oficiais e amistosos lançados no app.',
      grandes: [[String(p.j), p.j === 1 ? 'JOGO' : 'JOGOS'], [String(p.v), p.v === 1 ? 'VITÓRIA' : 'VITÓRIAS'], [String(p.d), p.d === 1 ? 'DERROTA' : 'DERROTAS']],
      pequenos: [[String(p.gp), 'Gols marcados'], [String(p.gc), 'Gols sofridos'], [pct(p.v, p.e, p.j), 'Aproveitamento']],
      nota: [plural(p.e, 'empate', 'empates'), `Saldo de gols: ${sinal(p.gp - p.gc)}`],
    },
    competicoes: {
      titulo: 'Desempenho por competição', sub: 'Resultados em quadra, conforme os placares lançados.',
      colunas: ['J', 'V', 'E', 'D', 'GP', 'GC'], legenda: 'J: jogos | V: vitórias | E: empates | D: derrotas | GP/GC: gols pró/contra',
      linhas: comps.map((c) => ({ nome: c.nome, trofeu: c.camp?.situacao === 'campeao', valores: [c.p.j, c.p.v, c.p.e, c.p.d, c.p.gp, c.p.gc] })),
    },
    conquistas: {
      titulo: campeao > 1 ? 'Uma temporada de conquistas' : 'Conquistas da temporada',
      sub: campeao ? `${plural(campeao, 'título', 'títulos')} na temporada ${e.ano}.` : `Pódios da temporada ${e.ano}.`,
      itens: titulos.map((c) => ({ selo: SELO[c.camp!.situacao], nome: c.nome, resumo: resumoLinha(c.p) })),
    },
    lista: {
      titulo: 'Gols da equipe', sub: 'Atletas que marcaram, conforme as súmulas lançadas.',
      itens: gols.map((g) => ({ nome: g.nome, valor: String(g.gols) })),
    },
    construimos: {
      titulo: `O que construímos em ${e.ano}`, sub: 'Balanço da temporada.',
      itens: [
        { titulo: 'Experiência competitiva', texto: `${plural(p.j, 'partida', 'partidas')} em ${plural(comps.length, 'competição', 'competições')}${campeao ? `, com ${plural(campeao, 'título', 'títulos')}` : ''}.` },
        { titulo: 'Gols e evolução', texto: `${plural(p.gp, 'gol marcado', 'gols marcados')} e saldo de ${sinal(p.gp - p.gc)} ao longo do ano.` },
        { titulo: 'Força do grupo', texto: `${plural(gols.length, 'atleta marcou', 'atletas marcaram')} gols nesta temporada.` },
      ],
    },
    fim: { titulo: 'O processo continua...', linhas: ['CADA JOGO,', 'UM PASSO A MAIS.', 'CONSTRUÍMOS O FUTURO.'], obrigado: 'Obrigado, atletas, famílias e comissão técnica!' },
  };
}

/** Retrospectiva do atleta (modo jogador). */
export function retroDoAtleta(d: Dados, jogadorId: string, ano: number): Omit<Retro, 'fotos'> | null {
  const jog = d.jogadores.find((x) => x.id === jogadorId); if (!jog) return null;
  const linhas = d.participacoes.filter((p) => p.jogador_id === jogadorId).map((part) => ({ part, jogo: d.jogos.find((j) => j.id === part.jogo_id)! }))
    .filter((l) => l.jogo && !l.jogo.substituido_por && new Date(l.jogo.data_hora) <= new Date() && contaNasEstatisticas(l.jogo) && new Date(l.jogo.data_hora).getFullYear() === ano);
  const js = linhas.map((l) => l.jogo), p = placar(js);
  const gols = linhas.reduce((s, l) => s + golsDoJogador(l.jogo, l.part), 0), assist = linhas.reduce((s, l) => s + l.part.assistencias, 0);
  const craque = linhas.filter((l) => l.part.craque_do_jogo).length;
  const vinc = d.vinculos.filter((v) => v.jogador_id === jogadorId && v.status === 'ativo');
  const contagem = new Map<string, number>(); js.forEach((j) => contagem.set(j.time_id, (contagem.get(j.time_id) ?? 0) + 1));
  const timeId = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? vinc[0]?.time_id;
  const t = d.times.find((x) => x.id === timeId);
  const nome = jog.apelido?.trim() || jog.nome.split(' ')[0];
  const comps = porCompeticao(d, js);
  const titulos = comps.filter((c) => c.camp && SELO[c.camp.situacao]);
  const melhores = [...linhas].map((l) => ({ l, g: golsDoJogador(l.jogo, l.part) })).filter((x) => x.g + x.l.part.assistencias > 0 || x.l.part.craque_do_jogo)
    .sort((a, b) => (b.g * 2 + b.l.part.assistencias + (b.l.part.craque_do_jogo ? 1 : 0)) - (a.g * 2 + a.l.part.assistencias + (a.l.part.craque_do_jogo ? 1 : 0))).slice(0, 8);
  const goleiro = linhas.filter((l) => l.part.goleiro);
  return {
    time: t?.nome ?? '', escudo: t?.escudo_url, cor: t?.cor, ano, cabecalho: [nome, t?.nome].filter(Boolean).join(' • '), rodape: `TEMPORADA ${ano} • MINHA RETROSPECTIVA`,
    capa: { topo: `MINHA RETROSPECTIVA ${ano}`, linha1: 'UM ANO', linha2: 'DE CRAQUE.', sub: [vinc.find((v) => v.time_id === timeId)?.categoria, `${ano} - Meu ano no futebol.`].filter(Boolean).join(' | ') },
    numeros: {
      titulo: 'Meu ano em números', sub: 'Jogos oficiais e amistosos lançados no app.',
      grandes: [[String(p.j), p.j === 1 ? 'JOGO' : 'JOGOS'], [String(gols), gols === 1 ? 'GOL' : 'GOLS'], [String(assist), assist === 1 ? 'ASSISTÊNCIA' : 'ASSISTÊNCIAS']],
      pequenos: goleiro.length > linhas.length / 2
        ? [[String(goleiro.reduce((s, l) => s + (l.part.defesas ?? 0), 0)), 'Defesas'], [String(p.v), 'Vitórias'], [pct(p.v, p.e, p.j), 'Aproveitamento']]
        : [[String(p.v), p.v === 1 ? 'Vitória' : 'Vitórias'], [String(craque), craque === 1 ? 'Vez craque do jogo' : 'Vezes craque do jogo'], [pct(p.v, p.e, p.j), 'Aproveitamento']],
      nota: [`${plural(p.e, 'empate', 'empates')} • ${plural(p.d, 'derrota', 'derrotas')}`],
    },
    competicoes: {
      titulo: 'Onde eu joguei', sub: 'Meus números em cada competição.', colunas: ['J', 'G', 'A', 'V'], legenda: 'J: jogos | G: gols | A: assistências | V: vitórias',
      linhas: comps.map((c) => {
        const ls = linhas.filter((l) => c.jogos.includes(l.jogo));
        return { nome: c.nome, trofeu: c.camp?.situacao === 'campeao', valores: [c.p.j, ls.reduce((s, l) => s + golsDoJogador(l.jogo, l.part), 0), ls.reduce((s, l) => s + l.part.assistencias, 0), c.p.v] };
      }),
    },
    conquistas: { titulo: 'Minhas conquistas', sub: `Pódios da temporada ${ano}.`, itens: titulos.map((c) => ({ selo: SELO[c.camp!.situacao], nome: c.nome, resumo: resumoLinha(c.p) })) },
    lista: {
      titulo: 'Meus melhores jogos', sub: 'Os jogos em que eu mais participei dos gols.',
      itens: melhores.map(({ l, g }) => ({
        nome: `vs ${l.jogo.adversario}  ${l.jogo.gols_pro}×${l.jogo.gols_contra}`,
        detalhe: [g && plural(g, 'gol', 'gols'), l.part.assistencias && plural(l.part.assistencias, 'assistência', 'assistências'), l.part.craque_do_jogo && 'craque do jogo'].filter(Boolean).join(' • ')
          + ' • ' + new Date(l.jogo.data_hora).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
        valor: l.jogo.resultado === 'V' ? 'V' : l.jogo.resultado === 'E' ? 'E' : 'D',
      })),
    },
    construimos: {
      titulo: `O que eu conquistei em ${ano}`, sub: 'Meu balanço da temporada.',
      itens: [
        { titulo: 'Experiência em campo', texto: `${plural(p.j, 'jogo', 'jogos')} em ${plural(comps.length, 'competição', 'competições')}.` },
        { titulo: 'Participação nos gols', texto: `${plural(gols, 'gol', 'gols')} e ${plural(assist, 'assistência', 'assistências')} na temporada.` },
        { titulo: 'Trabalho em equipe', texto: `${plural(p.v, 'vitória', 'vitórias')} ao lado dos meus companheiros.` },
      ],
    },
    fim: { titulo: 'E o próximo ano?', linhas: ['ESSE FOI SÓ', 'O PRIMEIRO CAPÍTULO.', 'O MELHOR ESTÁ POR VIR.'], obrigado: 'Obrigado, família, técnicos e companheiros!' },
  };
}
