import { describe, expect, it } from 'vitest';
import { campanha, numerosDosAtletas } from './campanha';
import { relatorioDoTime } from './relatorio';
import type { Campeonato, Jogo, Participacao, Time } from './tipos';

const jogo = (id: string, data: string, extra: Partial<Jogo> = {}): Jogo => ({
  id, time_id: 't', categoria: 'Sub-10', data_hora: `${data}T12:00:00Z`, adversario: 'Adv ' + id, tipo: 'amistoso', campeonato_id: null, fase: null, local: null, casa_fora: null,
  gols_pro: 2, gols_contra: 1, resultado: 'V', origem: 'tecnico', oficial: true, substituido_por: null, ao_vivo: false, resumo: null, lancado_por: 'u', ...extra,
});
const part = (jogo_id: string, jogador_id: string, extra: Partial<Participacao> = {}): Participacao => ({
  jogo_id, jogador_id, gols: 0, assistencias: 0, amarelos: 0, vermelho: false, suspenso_proximo: false, titular: true, craque_do_jogo: false, observacao: null, ...extra,
});
const jogos = [
  jogo('1', '2026-03-01', { tipo: 'campeonato', campeonato_id: 'c1', escalacao: [{ nome: 'Zeca', gols: 2, titular: true }, { nome: 'Ana', assistencias: 1, craque: true, titular: true }] as never }),
  jogo('2', '2026-04-01', { resultado: 'E', gols_pro: 1, gols_contra: 1 }),
  jogo('3', '2026-05-01', { categoria: 'Sub-12', resultado: 'D', gols_pro: 0, gols_contra: 3 }),
  jogo('4', '2026-06-01', { tipo: 'treino', gols_pro: 9 }),
  jogo('5', '2025-06-01'),
  jogo('6', '2099-01-01'),
];
const d = {
  jogos,
  participacoes: [part('2', 'b', { gols: 1 }), part('3', 'b')],
  jogadores: [{ id: 'b', nome: 'Bruno Teste', apelido: 'Bruno' }] as never[],
  campeonatos: [{ id: 'c1', nome: 'Copa', situacao: 'vice', time_id: 't' }] as Campeonato[],
};
const time = { id: 't', nome: 'Time', cor: '#123456', escudo_url: null, tipo: 'tecnico' } as Time;
const agora = new Date('2026-12-24').getTime();

describe('relatório da temporada', () => {
  const r = relatorioDoTime(d, time, 2026, 'Todas', false, agora);

  it('campanha igual à do Painel do técnico (mesmos jogos, mesma conta)', () => {
    const doPainel = jogos.filter((g) => ['1', '2', '3'].includes(g.id));
    expect(r.jogos.map((g) => g.id)).toEqual(['1', '2', '3']);
    expect(r.campanha).toEqual(campanha(doPainel));
    expect(r.campanha).toMatchObject({ j: 3, v: 1, e: 1, d: 1, gp: 3, gc: 5, saldo: -2, aprov: 44 });
  });

  it('atletas em ordem alfabética, com os mesmos números do Painel', () => {
    expect(r.atletas.map((a) => a.nome)).toEqual(['Ana', 'Bruno', 'Zeca']);
    const painel = numerosDosAtletas(d, r.jogos);
    for (const a of r.atletas) expect(a).toEqual(painel.find((p) => p.chave === a.chave));
  });

  it('filtros de categoria e só campeonatos; colocação do campeonato', () => {
    expect(relatorioDoTime(d, time, 2026, 'Sub-12', false, agora).campanha.j).toBe(1);
    // só os atletas da categoria escolhida: no Sub-12 jogou só o Bruno; no Sub-10, Ana e Zeca (do Sub-10) e Bruno
    expect(relatorioDoTime(d, time, 2026, 'Sub-12', false, agora).atletas.map((x) => x.nome)).toEqual(['Bruno']);
    expect(relatorioDoTime(d, time, 2026, 'Sub-10', false, agora).atletas.map((x) => [x.nome, x.jogos])).toEqual([['Ana', 1], ['Bruno', 1], ['Zeca', 1]]);
    const so = relatorioDoTime(d, time, 2026, null, true, agora);
    expect(so.jogos.map((g) => g.id)).toEqual(['1']);
    expect(r.porCampeonato[0]).toMatchObject({ nome: 'Copa', colocacao: 'Vice' });
    expect(r.porCampeonato.at(-1)?.nome).toBe('Amistosos e outros jogos');
  });

  it('não leva nada de diário ou bem-estar', () => {
    expect(JSON.stringify(r)).not.toMatch(/sentimento|bem_estar|diario|sensacao|aprendizado|telefone|aniversario/);
  });
});
