import { golsDoJogador, type Linha } from '../lib/estatisticas';
import { contaNasEstatisticas, type TemporadaAntiga, type Time } from '../lib/tipos';

type Mod = 'futsal' | 'campo' | 'society';
const COR: Record<Mod, string> = { futsal: 'var(--traj-futsal)', campo: 'var(--traj-campo)', society: 'var(--traj-society)' };
const NOME: Record<Mod, string> = { futsal: 'Futsal', campo: 'Campo', society: 'Society' };

/** "Trajetória em números": carreira, gols por temporada (por modalidade) e a temporada atual por time. */
export function Trajetoria({ linhas, times, antigas }: {
  linhas: Linha[]; times: Time[]; antigas: TemporadaAntiga[];
}) {
  const oficiais = linhas.filter((l) => contaNasEstatisticas(l.jogo));
  const timeDe = (id: string) => times.find((t) => t.id === id);

  // Ano → gols por modalidade (jogos lançados + temporadas antigas)
  const anos = new Map<number, Record<Mod, number>>();
  const soma = (ano: number, m: Mod, g: number) => {
    const x = anos.get(ano) ?? { futsal: 0, campo: 0, society: 0 };
    x[m] += g; anos.set(ano, x);
  };
  for (const l of oficiais) soma(Number(l.jogo.data_hora.slice(0, 4)), (timeDe(l.jogo.time_id)?.modalidade ?? 'futsal') as Mod, golsDoJogador(l.jogo, l.part));
  for (const a of antigas) soma(a.ano, a.modalidade, a.gols);
  const lista = [...anos].sort((a, b) => a[0] - b[0]).map(([ano, m]) => ({ ano, m, total: m.futsal + m.campo + m.society }));
  const maximo = Math.max(1, ...lista.map((x) => x.total));
  const modsUsadas = (['futsal', 'campo', 'society'] as Mod[]).filter((m) => lista.some((x) => x.m[m] > 0));

  const gols = lista.reduce((s, x) => s + x.total, 0);
  const jogos = oficiais.length + antigas.reduce((s, a) => s + a.jogos, 0);
  const assist = oficiais.reduce((s, l) => s + l.part.assistencias, 0) + antigas.reduce((s, a) => s + a.assistencias, 0);
  const [penultimo, ultimo] = lista.slice(-2);
  const cresc = lista.length >= 2 && penultimo.total > 0 ? Math.round(((ultimo.total - penultimo.total) / penultimo.total) * 100) : null;

  if (!lista.length) return null;
  return (
    <>
      <section className="pn-caixa traj-carreira">
        <div className="pn-linha">
          <b className="traj-total">{gols}</b>
          <div>
            <span className="pn-rotulo">Gols na carreira</span>
            <span className="traj-sub">{jogos} jogo{jogos === 1 ? '' : 's'} · {assist} assist. · {lista.length} temporada{lista.length === 1 ? '' : 's'}</span>
            {modsUsadas.length > 1 && (
              <span className="traj-legenda">{modsUsadas.map((m) => <span key={m}><i style={{ background: COR[m] }} />{NOME[m]} <b>{lista.reduce((s, x) => s + x.m[m], 0)}</b></span>)}</span>
            )}
          </div>
        </div>
      </section>

      {lista.length > 0 && (
        <section className="pn-caixa">
          <div className="pn-topo">
            <span className="pn-rotulo">Gols por temporada</span>
            {cresc != null && <span className={'traj-cresc' + (cresc < 0 ? ' baixo' : '')}>{cresc >= 0 ? '▲ +' : '▼ '}{cresc}% vs {penultimo.ano}</span>}
          </div>
          <div className="traj-anos" role="img" aria-label={lista.map((x) => `${x.ano}: ${x.total} gols`).join(', ')}>
            {[...lista].reverse().map((x) => (
              <div key={x.ano} className="traj-ano">
                <span>{x.ano}</span>
                <div className="traj-trilho">
                  <div className="traj-cheio" style={{ width: `${Math.max(3, (x.total / maximo) * 100)}%` }}>
                    {(['futsal', 'campo', 'society'] as Mod[]).map((m) => x.m[m] > 0 && <i key={m} style={{ flexGrow: x.m[m], background: COR[m] }} title={`${NOME[m]}: ${x.m[m]}`} />)}
                  </div>
                </div>
                <b>{x.total}</b>
              </div>
            ))}
          </div>
        </section>
      )}

    </>
  );
}
