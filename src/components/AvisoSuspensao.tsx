import { suspensosNoJogo } from '../lib/estatisticas';
import type { Dados } from '../lib/dados';
import { chamarDe, type Jogo } from '../lib/tipos';

/** "Fulano cumpre suspensão neste jogo" — só para jogos de campeonato. */
export function AvisoSuspensao({ jogo, d, so }: { jogo: Jogo; d: Pick<Dados, 'jogos' | 'participacoes' | 'jogadores'>; so?: string }) {
  const lista = suspensosNoJogo(jogo, d.jogos, d.participacoes).filter((s) => !so || s.jogadorId === so);
  if (!lista.length) return null;
  return (
    <>
      {lista.map((s) => {
        const j = d.jogadores.find((x) => x.id === s.jogadorId);
        if (!j) return null;
        return (
          <div key={s.jogadorId} className="aviso-suspensao" role="note">
            <i className={'cartao-ico ' + (s.vermelho ? 'vm' : 'am')} aria-hidden="true" />
            <span>
              <b>{chamarDe(j)} cumpre suspensão neste jogo</b>
              <br />
              <span className="muted small">{s.vermelho ? 'Cartão vermelho' : 'Cartões'} contra {s.origem.adversario} ({new Date(s.origem.data_hora).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})</span>
            </span>
          </div>
        );
      })}
    </>
  );
}
