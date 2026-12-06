import { Link } from 'react-router-dom';
import { dataCurta, Escudo, ResultadoDoJogo } from './Comuns';
import { emAndamento, ehOficial, type Jogo, type Time } from '../lib/tipos';

/** Uma linha de jogo: V/E/D, data, escudo do nosso time × escudo do adversário, com o placar no meio. */
export function LinhaJogo({ jogo, time, escudoAdversario, extra, sub }: {
  jogo: Jogo; time?: Pick<Time, 'nome' | 'escudo_url' | 'cor'> | null; escudoAdversario: string | null;
  extra?: React.ReactNode; sub?: string;
}) {
  const andamento = emAndamento(jogo);
  return (
    <Link to={andamento ? `/jogo/${jogo.id}/editar` : `/jogo/${jogo.id}`} className="jogo-linha">
      <ResultadoDoJogo jogo={jogo} />
      <span className="jogo-linha-data">{dataCurta(jogo.data_hora)}</span>
      <Escudo nome={time?.nome ?? '?'} url={time?.escudo_url} cor={time?.cor} tamanho={28} />
      {andamento
        ? <span className="muted small" aria-hidden="true">×</span>
        : <b className="num" style={{ whiteSpace: 'nowrap' }}>{jogo.gols_pro}×{jogo.gols_contra}</b>}
      <Escudo nome={jogo.adversario} url={escudoAdversario} tamanho={28} />
      <span className="cresce jogo-linha-nome">
{jogo.adversario}
        {andamento && <span className="penaltis-mini" style={{ color: '#ffd54f' }}> · em andamento</span>}
        {!ehOficial(jogo) && <span className="penaltis-mini"> · {jogo.tipo === 'pelada' ? 'pelada' : 'treino'}</span>}
        {jogo.penaltis && jogo.penaltis_pro != null && <span className="penaltis-mini"> ({jogo.penaltis_pro}×{jogo.penaltis_contra} pên.)</span>}
        {(jogo.fase === 'final' || jogo.fase === 'semifinal' || jogo.fase === 'terceiro') && (
          <span className={'etiqueta-fase ' + jogo.fase}>{jogo.fase === 'final' ? 'Final' : jogo.fase === 'semifinal' ? 'Semifinal' : '3º e 4º lugar'}</span>
        )}
        {sub && <span className="jogo-linha-sub">{sub}</span>}
      </span>
      {extra}
    </Link>
  );
}
