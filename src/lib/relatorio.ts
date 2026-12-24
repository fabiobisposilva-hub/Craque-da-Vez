/** Relatório da temporada do time (modo Técnico): só números. Diário e bem-estar nunca entram aqui. */
import type { Dados } from './dados';
import { campanha, emOrdemAlfabetica, jogosDaTemporada, numerosDosAtletas, type Campanha, type LinhaAtleta } from './campanha';
import { SITUACOES, type Campeonato, type Jogo, type Time } from './tipos';

export interface Relatorio {
  time: Time; ano: number; categoria: string | null; soCampeonatos: boolean;
  jogos: Jogo[]; campanha: Campanha;
  porCampeonato: { nome: string; colocacao: string | null; c: Campanha }[];
  /** Em ordem alfabética: sem ranking */
  atletas: LinhaAtleta[];
}

/** Hoje liberado para todos. Quando virar recurso Pro, é só mudar aqui. */
export const relatorioLiberado = (_d: Pick<Dados, 'meuId'>) => true;

export function relatorioDoTime(d: Pick<Dados, 'jogos' | 'participacoes' | 'jogadores' | 'campeonatos'>, time: Time, ano: number, categoria: string | null, soCampeonatos = false, agora = Date.now()): Relatorio {
  const jogos = jogosDaTemporada(d.jogos, time.id, ano, categoria, soCampeonatos, agora);
  const grupos = new Map<string, Jogo[]>();
  for (const g of jogos) { const k = g.tipo === 'campeonato' && g.campeonato_id ? g.campeonato_id : 'outros'; grupos.set(k, [...(grupos.get(k) ?? []), g]); }
  const porCampeonato = [...grupos.entries()].map(([k, gs]) => {
    const c: Campeonato | undefined = d.campeonatos.find((x) => x.id === k);
    return { nome: c?.nome ?? (k === 'outros' ? 'Amistosos e outros jogos' : 'Campeonato'), colocacao: c && c.situacao !== 'andamento' ? SITUACOES[c.situacao] : null, c: campanha(gs), outros: k === 'outros' };
  }).sort((a, b) => Number(a.outros) - Number(b.outros) || b.c.j - a.c.j).map(({ outros: _o, ...r }) => r);
  return { time, ano, categoria, soCampeonatos, jogos, campanha: campanha(jogos), porCampeonato, atletas: emOrdemAlfabetica(numerosDosAtletas(d, jogos)) };
}
