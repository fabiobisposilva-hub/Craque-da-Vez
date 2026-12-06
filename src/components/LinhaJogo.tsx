import { Link } from 'react-router-dom';
import { dataCurta, Escudo, ResultadoDoJogo } from './Comuns';
import { emAndamento, ehOficial, type Jogo, type Time } from '../lib/tipos';

/** Uma linha de jogo: V/E/D, data, escudo do nosso time × escudo do adversário, com o placar no meio. */
const NOME_FASE: Record<string, string> = { grupos: 'Fase de grupos', oitavas: 'Oitavas', quartas: 'Quartas', semifinal: 'Semifinal', terceiro: '3º e 4º lugar', final: 'Final' };

export function LinhaJogo({ jogo, time, escudoAdversario, extra, sub, semFase }: {
  jogo: Jogo; time?: Pick<Time, 'nome' | 'escudo_url' | 'cor'> | null; escudoAdversario: string | null;
  extra?: React.ReactNode; sub?: string;
  /** A lista já mostra a fase num título acima (não repetir em cada jogo) */
  semFase?: boolean;
}) {
  const andamento = emAndamento(jogo);
  const fase = !semFase && jogo.tipo === 'campeonato' && jogo.fase ? jogo.fase : null;
  return (
    <Link to={andamento ? `/jogo/${jogo.id}/editar` : `/jogo/${jogo.id}`} className="jogo-linha">
      <ResultadoDoJogo jogo={jogo} />
      <span className="jogo-linha-data">{dataCurta(jogo.data_hora)}</span>
      <span className="jogo-linha-meio">
        {fase && <span className={'etiqueta-fase ' + fase}>{NOME_FASE[fase] ?? fase}</span>}
        <span className="jogo-linha-confronto">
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
            {sub && <span className="jogo-linha-sub">{sub}</span>}
          </span>
        </span>
      </span>
      {extra}
    </Link>
  );
}
