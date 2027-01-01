import { describe, expect, it } from 'vitest';
import { linhasDoJogador, resumir } from './estatisticas';
import { anosDoAtleta, comTemporadaAtual, diferenca, temporadaDoAtleta } from './temporada';
import type { Campeonato, Jogo, Participacao, Time } from './tipos';

const jogo = (id: string, data: string, extra: Partial<Jogo> = {}): Jogo => ({
  id, time_id: 't1', categoria: 'Sub 10', data_hora: `${data}T12:00:00Z`, adversario: 'Adv ' + id, tipo: 'amistoso',
  campeonato_id: null, fase: null, local: null, casa_fora: null, gols_pro: 3, gols_contra: 1, resultado: 'V', origem: 'responsavel',
  oficial: true, substituido_por: null, ao_vivo: false, resumo: null, lancado_por: 'u', ...extra,
});
const part = (jogo_id: string, extra: Partial<Participacao> = {}): Participacao => ({
  jogo_id, jogador_id: 'a', gols: 0, assistencias: 0, amarelos: 0, vermelho: false, suspenso_proximo: false, titular: true, craque_do_jogo: false, observacao: null, ...extra,
});

const jogos = [
  jogo('1', '2025-05-01', { gols_pro: 2 }),
  jogo('2', '2026-03-01', { tipo: 'campeonato', campeonato_id: 'c1' }),
  jogo('3', '2026-04-01', { tipo: 'campeonato', campeonato_id: 'c1', resultado: 'E', gols_pro: 1, gols_contra: 1 }),
  jogo('4', '2026-05-01', { time_id: 't2', resultado: 'D', gols_pro: 0, gols_contra: 2 }),
  jogo('5', '2026-06-01', { tipo: 'treino', gols_pro: 5 }),
  jogo('6', '2026-07-01', { substituido_por: '2' }),
];
const participacoes = [
  part('1', { gols: 1 }),
  part('2', { gols: 2, assistencias: 1, craque_do_jogo: true }),
  part('3', { assistencias: 1 }),
  part('4'),
  part('5', { gols: 4 }),
  part('6', { gols: 9 }),
];
const d = {
  jogos, participacoes,
  jogadores: [{ id: 'a', nome: 'Teo Teste', apelido: 'Teo', data_nascimento: '2016-01-01' }] as never[],
  times: [{ id: 't1', nome: 'Time Um' }, { id: 't2', nome: 'Time Dois' }] as Time[],
  campeonatos: [{ id: 'c1', nome: 'Copa', situacao: 'campeao', time_id: 't1' }] as Campeonato[],
};

describe('minha temporada', () => {
  const tp = temporadaDoAtleta(d, 'a', 2026)!;

  it('usa exatamente a conta da aba Estatística para o mesmo ano', () => {
    const doAno = linhasDoJogador(jogos, participacoes, 'a').filter((l) => l.jogo.data_hora.startsWith('2026'));
    expect(tp.r).toEqual(resumir(doAno, '2016-01-01', ['Teo', 'Teo Teste', 'Teo']));
    expect([tp.r.jogos, tp.r.gols, tp.r.assistencias, tp.r.craque, tp.r.v, tp.r.e, tp.r.d]).toEqual([3, 2, 2, 1, 1, 1, 1]);
  });

  it('treino fica à parte e jogo substituído não conta', () => {
    expect(tp.r.extras).toEqual({ jogos: 1, gols: 4, assistencias: 0 });
    expect(tp.r.gols).toBe(2);
  });

  it('participação nos gols do time e comparação com o ano anterior', () => {
    expect(tp.participacao).toEqual({ feitos: 4, doTime: 4, pct: 100 });
    expect(tp.anterior?.gols).toBe(1);
    expect(diferenca(tp.r.gols, tp.anterior?.gols)).toBe('+1');
    expect(temporadaDoAtleta(d, 'a', 2025)!.anterior).toBeNull();
  });

  it('separa por time e por campeonato, com o título', () => {
    expect(tp.porTime.map((g) => [g.nome, g.r.jogos])).toEqual([['Time Um', 2], ['Time Dois', 1]]);
    expect(tp.porCampeonato.map((g) => [g.nome, g.r.jogos, g.r.gols])).toEqual([['Copa', 2, 2]]);
    expect(tp.titulos.map((c) => c.id)).toEqual(['c1']);
    expect(anosDoAtleta(d, 'a')).toEqual([2026, 2025]);
  });
});

describe('arte da temporada', () => {
  const dd = { ...d, vinculos: [] } as never;
  it('sem momento marcado, a arte não leva texto do diário', async () => {
    const { retroDoAtleta } = await import('./retrospectivaDados');
    const { paginas } = await import('./retrospectiva');
    const r = retroDoAtleta(dd, 'a', 2026)!;
    expect(r.momentos).toBeUndefined();
    expect(paginas({ ...r, fotos: {} })).not.toContain('momentos');
    expect(r.numeros.grandes.map((g) => g[0])).toEqual(['3', '2', '2']);
  });
  it('só o texto marcado entra, e nada mais do diário', async () => {
    const { retroDoAtleta } = await import('./retrospectivaDados');
    const { paginas } = await import('./retrospectiva');
    const r = retroDoAtleta(dd, 'a', 2026, [{ jogoId: '2', titulo: 'vs Adv 2', texto: 'Fiz o gol da virada' }])!;
    expect(r.momentos?.itens).toEqual([{ titulo: 'vs Adv 2', texto: 'Fiz o gol da virada' }]);
    expect(paginas({ ...r, fotos: {} })).toContain('momentos');
    expect(JSON.stringify(r)).not.toMatch(/sentimento|muito_bem|cansado|bem_estar/);
  });
});

describe('temporadas para escolher', () => {
  it('a atual aparece mesmo sem jogo, sem repetir', () => {
    expect(comTemporadaAtual([2026, 2025], 2027)).toEqual([2027, 2026, 2025]);
    expect(comTemporadaAtual([2027, 2026], 2027)).toEqual([2027, 2026]);
    expect(comTemporadaAtual([], 2027)).toEqual([2027]);
  });
});
