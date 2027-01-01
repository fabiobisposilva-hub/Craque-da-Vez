/** Minha temporada: números do ano do atleta. Usa a MESMA conta da aba Estatística (resumir), sem uma segunda conta. */
import type { Dados } from './dados';
import { linhasDoJogador, resumir, type Linha, type Resumo } from './estatisticas';
import { contaNasEstatisticas, type Campeonato, type Time } from './tipos';

export interface GrupoTemporada { chave: string; nome: string; time?: Time; camp?: Campeonato; r: Resumo }
export interface Temporada {
  ano: number;
  r: Resumo;
  /** Ano anterior, quando ele jogou */
  anterior: Resumo | null;
  /** Gols + assistências dele sobre os gols do time nos jogos oficiais em que jogou */
  participacao: { feitos: number; doTime: number; pct: number | null };
  porTime: GrupoTemporada[];
  porCampeonato: GrupoTemporada[];
  /** Campeonatos do ano com colocação (campeão, vice, 3º) em que ele jogou */
  titulos: Campeonato[];
  linhas: Linha[];
}

export const linhasDoAno = (todas: Linha[], ano: number) => todas.filter((l) => l.jogo.data_hora.startsWith(String(ano)));

/** Temporadas para escolher: as que têm jogo e sempre a atual, mesmo antes do primeiro jogo do ano (a mais recente primeiro). */
export const comTemporadaAtual = (anos: number[], atual: number) => [...new Set([...anos, atual])].sort((a, b) => b - a);

/** Anos em que o atleta tem jogo lançado (o mais recente primeiro). */
export function anosDoAtleta(d: Pick<Dados, 'jogos' | 'participacoes'>, jogadorId: string): number[] {
  const s = new Set(linhasDoJogador(d.jogos, d.participacoes, jogadorId).map((l) => Number(l.jogo.data_hora.slice(0, 4))));
  return [...s].sort((a, b) => b - a);
}

export function temporadaDoAtleta(d: Pick<Dados, 'jogos' | 'participacoes' | 'jogadores' | 'times' | 'campeonatos'>, jogadorId: string, ano: number): Temporada | null {
  const jog = d.jogadores.find((x) => x.id === jogadorId);
  if (!jog) return null;
  const nomesG = [jog.apelido ?? '', jog.nome, jog.nome.split(' ')[0]].filter(Boolean);
  const todas = linhasDoJogador(d.jogos, d.participacoes, jogadorId);
  const linhas = linhasDoAno(todas, ano);
  const conta = (ls: Linha[]) => resumir(ls, jog.data_nascimento, nomesG);
  const r = conta(linhas);
  const antes = linhasDoAno(todas, ano - 1);
  const anterior = antes.some((l) => contaNasEstatisticas(l.jogo)) ? conta(antes) : null;

  const oficiais = linhas.filter((l) => contaNasEstatisticas(l.jogo));
  const feitos = oficiais.reduce((s, l) => s + l.part.gols + l.part.assistencias, 0);
  const doTime = oficiais.reduce((s, l) => s + l.jogo.gols_pro, 0);
  const participacao = { feitos, doTime, pct: doTime ? Math.min(100, Math.round((feitos / doTime) * 100)) : null };

  const agrupar = (chaveDe: (l: Linha) => string | null) => {
    const m = new Map<string, Linha[]>();
    for (const l of linhas) { const k = chaveDe(l); if (k) m.set(k, [...(m.get(k) ?? []), l]); }
    return m;
  };
  const porTime = [...agrupar((l) => l.jogo.time_id)].map(([k, ls]) => {
    const time = d.times.find((t) => t.id === k);
    return { chave: k, nome: time?.nome ?? 'Time', time, r: conta(ls) };
  }).filter((g) => g.r.jogos > 0).sort((a, b) => b.r.jogos - a.r.jogos);
  const porCampeonato = [...agrupar((l) => (l.jogo.tipo === 'campeonato' && l.jogo.campeonato_id) || null)].map(([k, ls]) => {
    const camp = d.campeonatos.find((c) => c.id === k);
    return { chave: k, nome: camp ? camp.nome : 'Campeonato', camp, r: conta(ls) };
  }).filter((g) => g.r.jogos > 0).sort((a, b) => b.r.jogos - a.r.jogos);
  const titulos = porCampeonato.map((g) => g.camp).filter((c): c is Campeonato => !!c && ['campeao', 'vice', 'terceiro'].includes(c.situacao));
  return { ano, r, anterior, participacao, porTime, porCampeonato, titulos, linhas };
}

/** "+4", "-2" ou "=" em relação ao ano anterior */
export const diferenca = (agora: number, antes: number | undefined) => (antes == null ? null : agora === antes ? '=' : agora > antes ? `+${agora - antes}` : `${agora - antes}`);
