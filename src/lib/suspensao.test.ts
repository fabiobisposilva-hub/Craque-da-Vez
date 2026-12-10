import { describe, expect, it } from 'vitest';
import { disciplina, linhasDoJogador, suspensosNoJogo } from './estatisticas';
import type { Jogo, Participacao } from './tipos';

const jogo = (id: string, dia: string, camp: string | null, cat = 'Sub 11'): Jogo => ({
  id, time_id: 't', categoria: cat, data_hora: `2026-12-${dia}T12:00:00Z`, adversario: 'Adv ' + id, tipo: camp ? 'campeonato' : 'amistoso',
  campeonato_id: camp, fase: null, local: null, casa_fora: null, gols_pro: 1, gols_contra: 0, resultado: 'V', origem: 'responsavel',
  oficial: true, substituido_por: null, ao_vivo: false, resumo: null, lancado_por: 'u',
});
const part = (jogo_id: string, extra: Partial<Participacao> = {}): Participacao => ({
  jogo_id, jogador_id: 'b', gols: 0, assistencias: 0, amarelos: 0, vermelho: false, suspenso_proximo: false, titular: true, craque_do_jogo: false, observacao: null, ...extra,
});

describe('suspensão', () => {
  const jogos = [jogo('1', '06', 'copa'), jogo('2', '07', null), jogo('3', '13', 'copa'), jogo('4', '20', 'copa'), jogo('5', '14', 'outra')];
  const parts = [part('1', { vermelho: true, suspenso_proximo: true }), part('2'), part('4')];
  const por = (id: string) => jogos.find((g) => g.id === id)!;

  it('vale só no próximo jogo do mesmo campeonato', () => {
    expect(suspensosNoJogo(por('3'), jogos, parts).map((s) => s.jogadorId)).toEqual(['b']);
    expect(suspensosNoJogo(por('2'), jogos, parts)).toEqual([]); // amistoso
    expect(suspensosNoJogo(por('5'), jogos, parts)).toEqual([]); // outro campeonato
    expect(suspensosNoJogo(por('4'), jogos, parts)).toEqual([]); // já cumpriu
  });

  it('outra categoria não conta', () => {
    const j = jogo('6', '10', 'copa', 'Sub 13');
    expect(suspensosNoJogo(j, [...jogos, j], parts)).toEqual([]);
  });

  it('disciplina soma cartões, suspensões e sequência sem cartão', () => {
    const agora = new Date('2026-12-31');
    const l = linhasDoJogador(jogos, parts, 'b', agora);
    expect(disciplina(l, jogos, jogos, parts, 'b', agora)).toEqual({ amarelos: 0, vermelhos: 1, suspensoes: 1, semCartao: 2 });
  });
});
