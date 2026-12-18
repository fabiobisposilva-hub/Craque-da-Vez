import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Escudo } from './Comuns';
import type { Linha, Resumo } from '../lib/estatisticas';
import { ehErroPro, TIPO_GOL, useFamiliaPro } from '../lib/pro';
import { supabase } from '../lib/supabase';
import type { Time } from '../lib/tipos';

/**
 * Painel de estatísticas (dashboard): números grandes, participação nos gols,
 * resultados, evolução mês a mês, comparação por time e a parte do Modo Pro.
 * Compara o atleta só com ele mesmo: nada de ranking entre crianças.
 */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const virgula = (n: number, casas = 2) => n.toFixed(casas).replace('.', ',');

export interface LinhaTime { t: Time; jogos: number; gols: number; assistencias: number; aproveitamento: number }

export function PainelEstatisticas({ linhas, r, porTime, onTime, jogadorId, temporada, timeId, responsavel }: {
  linhas: Linha[];
  r: Resumo;
  porTime: LinhaTime[];
  onTime: (id: string) => void;
  jogadorId: string;
  temporada: number | null;
  timeId: string | null;
  responsavel: boolean;
}) {
  // participação: gols (sem a disputa de pênaltis) + assistências sobre os gols do time
  const golsTime = linhas.reduce((t, l) => t + l.jogo.gols_pro, 0);
  const dele = linhas.reduce((t, l) => t + l.part.gols + l.part.assistencias, 0);
  const part = golsTime > 0 ? Math.min(100, Math.round((dele / golsTime) * 100)) : 0;

  const porMes = new Map<string, { g: number; a: number }>();
  for (const l of linhas) {
    const m = l.jogo.data_hora.slice(0, 7);
    const v = porMes.get(m) ?? { g: 0, a: 0 };
    v.g += l.part.gols; v.a += l.part.assistencias;
    porMes.set(m, v);
  }
  const meses = [...porMes].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
  const maxMes = Math.max(1, ...meses.map(([, v]) => v.g + v.a));
  const pct = (n: number) => (r.jogos ? (n / r.jogos) * 100 : 0);

  return (
    <div className="pilha painel" style={{ gap: 10 }}>
      <div className="pn-kpis">
        <div><b>{r.jogos}</b><span>Jogos</span></div>
        <div className="ouro"><b>{r.gols}</b><span>Gols</span></div>
        <div><b>{r.assistencias}</b><span>Assist.</span></div>
        <div><b>{r.craque}</b><span>Craque</span></div>
      </div>

      {golsTime > 0 && (
        <section className="pn-caixa pn-linha">
          <svg className="pn-anel" viewBox="0 0 36 36" role="img" aria-label={`Participou de ${part}% dos gols do time`}>
            <circle cx="18" cy="18" r="15.915" className="fundo" />
            <circle cx="18" cy="18" r="15.915" className="valor" strokeDasharray={`${part} ${100 - part}`} transform="rotate(-90 18 18)" />
            <text x="18" y="21.5" textAnchor="middle">{part}%</text>
          </svg>
          <div>
            <span className="pn-rotulo">Participação nos gols do time</span>
            <b className="pn-grande">{dele} de {golsTime}</b>
            <span className="pn-rotulo">gols + assistências · {virgula(r.media)} gol por jogo</span>
          </div>
        </section>
      )}

      {r.jogos > 0 && (
        <section className="pn-caixa">
          <div className="pn-topo"><span className="pn-rotulo">Resultados</span><span><b className="pn-medio">{r.aproveitamento}%</b> <span className="pn-rotulo">aproveitamento</span></span></div>
          <div className="pn-vde" role="img" aria-label={`${r.v} vitórias, ${r.e} empates, ${r.d} derrotas`}>
            <i className="v" style={{ width: `${pct(r.v)}%` }} /><i className="e" style={{ width: `${pct(r.e)}%` }} /><i className="d" style={{ width: `${pct(r.d)}%` }} />
          </div>
          <div className="pn-legenda"><span><b>{r.v}</b> {r.v === 1 ? 'vitória' : 'vitórias'}</span><span><b>{r.e}</b> {r.e === 1 ? 'empate' : 'empates'}</span><span><b>{r.d}</b> {r.d === 1 ? 'derrota' : 'derrotas'}</span></div>
        </section>
      )}

      {meses.length > 1 && (
        <section className="pn-caixa">
          <div className="pn-topo"><span className="pn-rotulo">Gols e assistências por mês</span><span className="pn-legenda"><span className="c-gol">● gols</span><span className="c-ast">● assist.</span></span></div>
          <div className="pn-barras" role="img" aria-label={meses.map(([m, v]) => `${MESES[Number(m.slice(5)) - 1]}: ${v.g} gols e ${v.a} assistências`).join('; ')}>
            {meses.map(([m, v]) => (
              <div key={m}>
                {v.g + v.a > 0 && <b>{v.g + v.a}</b>}
                <span className="pilha-barra" style={{ height: `${((v.g + v.a) / maxMes) * 100}%` }}>
                  <i className="g" style={{ flexGrow: v.g }} /><i className="a" style={{ flexGrow: v.a }} />
                </span>
                <small>{MESES[Number(m.slice(5)) - 1]}</small>
              </div>
            ))}
          </div>
        </section>
      )}

      {porTime.length > 1 && (
        <section className="pn-caixa">
          <span className="pn-rotulo">Por time <span className="muted">(toque para ver só o time)</span></span>
          <table className="pn-tabela">
            <thead><tr><th>Time</th><th>J</th><th>G</th><th>A</th><th>Aprov.</th></tr></thead>
            <tbody>
              {porTime.map((x) => (
                <tr key={x.t.id} onClick={() => onTime(x.t.id)}>
                  <td><span className="vs"><Escudo nome={x.t.nome} url={x.t.escudo_url} cor={x.t.cor} tamanho={20} /> {x.t.nome}</span></td>
                  <td>{x.jogos}</td><td><b>{x.gols}</b></td><td>{x.assistencias}</td><td>{x.aproveitamento}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <PainelPro jogadorId={jogadorId} temporada={temporada} timeId={timeId} responsavel={responsavel} />
    </div>
  );
}

interface RespEst {
  jogos: number; gols: number; assistencias: number; gols_por_jogo: number;
  tipos: Record<string, number>;
  anterior: { jogos: number; gols: number; assistencias: number; gols_por_jogo: number } | null;
}

/** Parte do Modo Pro: comparação com o ano anterior e como saíram os gols. */
function PainelPro({ jogadorId, temporada, timeId, responsavel }: { jogadorId: string; temporada: number | null; timeId: string | null; responsavel: boolean }) {
  const pro = useFamiliaPro(jogadorId);
  const [e, setE] = useState<RespEst | null>(null);
  useEffect(() => {
    if (!pro || !temporada) return;
    let vivo = true;
    supabase.rpc('estatisticas_avancadas', { p_jogador: jogadorId, p_temporada: temporada, p_time: timeId })
      .then(({ data, error }) => { if (vivo) setE(error && ehErroPro(error) ? null : (data as RespEst | null)); });
    return () => { vivo = false; setE(null); };
  }, [pro, jogadorId, temporada, timeId]);

  if (pro === null) return null;
  if (!pro) {
    // só a família vê o convite, sem insistir
    return responsavel ? (
      <Link to="/planos" className="pn-caixa pn-trava">
        <span className="pn-rotulo">Modo Pro</span>
        <span>Comparação com o ano anterior e como saíram os gols</span>
      </Link>
    ) : null;
  }
  if (!temporada) return <p className="muted small" style={{ textAlign: 'center' }}>Escolha uma temporada para ver a comparação com o ano anterior.</p>;
  if (!e) return null;

  const tipos = Object.entries(e.tipos).sort((a, b) => b[1] - a[1]);
  const maxTipo = Math.max(1, ...tipos.map(([, n]) => n));
  const linhasComp: [string, number, number, boolean][] = e.anterior ? [
    ['Jogos', e.jogos, e.anterior.jogos, false],
    ['Gols', e.gols, e.anterior.gols, false],
    ['Assistências', e.assistencias, e.anterior.assistencias, false],
    ['Gols por jogo', e.gols_por_jogo, e.anterior.gols_por_jogo, true],
  ] : [];

  return (
    <>
      <section className="pn-caixa">
        <span className="pn-rotulo">Comparado com {temporada - 1} <span className="pn-pro">Pro</span></span>
        {!e.anterior ? <p className="muted small">Sem jogos em {temporada - 1} para comparar.</p> : (
          <div className="pn-comp">
            {linhasComp.map(([nome, agora, antes, dec]) => {
              const dif = +(agora - antes).toFixed(2);
              return (
                <div key={nome}>
                  <span className="pn-rotulo">{nome}</span>
                  <b className="pn-medio">{dec ? virgula(agora) : agora}</b>
                  <span className={dif > 0 ? 'sobe' : dif < 0 ? 'desce' : 'igual'}>
                    {dif > 0 ? '▲ +' : dif < 0 ? '▼ −' : '= '}{dif !== 0 && (dec ? virgula(Math.abs(dif)) : Math.abs(dif))} <span className="muted">· era {dec ? virgula(antes) : antes}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
      {tipos.length > 0 && (
        <section className="pn-caixa pilha" style={{ gap: 8 }}>
          <span className="pn-rotulo">Como saíram os gols <span className="pn-pro">Pro</span></span>
          {tipos.map(([t, n]) => (
            <div key={t} className="barra-h"><span>{TIPO_GOL[t] ?? t}</span><i style={{ width: `${(n / maxTipo) * 100}%`, opacity: t === 'sem_info' ? 0.35 : 1 }} /><b>{n}</b></div>
          ))}
        </section>
      )}
    </>
  );
}
