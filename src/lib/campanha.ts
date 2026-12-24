/** Contas do time usadas pelo Painel do técnico, pelo Relatório da temporada e pela Apresentação com fotos (uma conta só). */
import type { Dados } from './dados';
import { chamarDe, contaNasEstatisticas, type Jogo } from './tipos';

export interface Campanha { j: number; v: number; e: number; d: number; gp: number; gc: number; saldo: number; aprov: number }

/** Jogos do time que contam na temporada: já aconteceram, contam nas estatísticas e não foram substituídos pela versão do técnico. */
export function jogosDaTemporada(jogos: Jogo[], timeId: string, ano: number, categoria: string | null, soCampeonatos = false, agora = Date.now()): Jogo[] {
  return jogos.filter((g) => g.time_id === timeId && !g.substituido_por && contaNasEstatisticas(g) && new Date(g.data_hora).getTime() <= agora
    && new Date(g.data_hora).getFullYear() === ano && (!categoria || categoria === 'Todas' || g.categoria === categoria) && (!soCampeonatos || g.tipo === 'campeonato'))
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
}

export function campanha(jogos: Pick<Jogo, 'resultado' | 'gols_pro' | 'gols_contra'>[]): Campanha {
  const v = jogos.filter((g) => g.resultado === 'V').length, e = jogos.filter((g) => g.resultado === 'E').length, d = jogos.length - v - e;
  const gp = jogos.reduce((t, g) => t + g.gols_pro, 0), gc = jogos.reduce((t, g) => t + g.gols_contra, 0);
  return { j: jogos.length, v, e, d, gp, gc, saldo: gp - gc, aprov: jogos.length ? Math.round(((3 * v + e) / (3 * jogos.length)) * 100) : 0 };
}

export interface LinhaAtleta { chave: string; nome: string; jogador_id: string | null; jogos: number; gols: number; assist: number; craque: number; cats: string[] }

/** Números de cada atleta nos jogos: a súmula do técnico vale; sem súmula, os lançamentos de cada atleta. */
export function numerosDosAtletas(d: Pick<Dados, 'participacoes' | 'jogadores'>, jogos: Jogo[]): LinhaAtleta[] {
  const m = new Map<string, LinhaAtleta>();
  const nomeDe = (id: string) => { const j = d.jogadores.find((x) => x.id === id); return j ? chamarDe(j) : 'Atleta'; };
  const acharId = (nome: string) => {
    const n = nome.trim().toLowerCase();
    return d.jogadores.find((j) => [j.apelido, j.nome, j.nome.split(' ')[0]].some((x) => x && x.trim().toLowerCase() === n))?.id ?? null;
  };
  const somar = (chave: string, nome: string, id: string | null, g: number, a: number, c: boolean, cat: string) => {
    const l = m.get(chave) ?? { chave, nome, jogador_id: id, jogos: 0, gols: 0, assist: 0, craque: 0, cats: [] };
    if (cat && !l.cats.includes(cat)) l.cats.push(cat);
    l.jogos += 1; l.gols += g; l.assist += a; l.craque += c ? 1 : 0; m.set(chave, l);
  };
  for (const g of jogos) {
    const sumula = (g.escalacao ?? []).filter((e) => e.nome.trim());
    if (sumula.length) {
      for (const e of sumula) {
        const id = acharId(e.nome);
        somar(id ?? 'n:' + e.nome.trim().toLowerCase(), e.nome.trim(), id, e.gols ?? 0, e.assistencias ?? 0, !!e.craque, g.categoria);
      }
    } else {
      for (const p of d.participacoes.filter((x) => x.jogo_id === g.id)) somar(p.jogador_id, nomeDe(p.jogador_id), p.jogador_id, p.gols, p.assistencias, p.craque_do_jogo, g.categoria);
    }
  }
  return [...m.values()];
}

/** Atletas em ordem alfabética: os números aparecem, mas sem ranking. */
export const emOrdemAlfabetica = (ls: LinhaAtleta[]) => [...ls].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
