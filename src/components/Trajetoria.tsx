import { useState } from 'react';
import { Erro } from './Comuns';
import { golsDoJogador, type Linha } from '../lib/estatisticas';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { contaNasEstatisticas, type TemporadaAntiga, type Time } from '../lib/tipos';

type Mod = 'futsal' | 'campo' | 'society';
const COR: Record<Mod, string> = { futsal: 'var(--traj-futsal)', campo: 'var(--traj-campo)', society: 'var(--traj-society)' };
const NOME: Record<Mod, string> = { futsal: 'Futsal', campo: 'Campo', society: 'Society' };

/** "Trajetória em números": carreira, gols por temporada (por modalidade) e a temporada atual por time. */
export function Trajetoria({ linhas, times, antigas, jogadorId, podeLancar, onMudou }: {
  linhas: Linha[]; times: Time[]; antigas: TemporadaAntiga[]; jogadorId: string; podeLancar: boolean; onMudou: () => void;
}) {
  const [abrir, setAbrir] = useState(false);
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

  // Temporada mais recente: gols por time
  const anoAtual = lista.length ? lista[lista.length - 1].ano : new Date().getFullYear();
  const porTime = new Map<string, { nome: string; mod: Mod; gols: number }>();
  for (const l of oficiais.filter((x) => x.jogo.data_hora.startsWith(String(anoAtual)))) {
    const t = timeDe(l.jogo.time_id);
    const k = l.jogo.time_id;
    const x = porTime.get(k) ?? { nome: t?.nome ?? 'Time', mod: (t?.modalidade ?? 'futsal') as Mod, gols: 0 };
    x.gols += golsDoJogador(l.jogo, l.part); porTime.set(k, x);
  }
  for (const a of antigas.filter((x) => x.ano === anoAtual)) {
    const k = 'antiga:' + a.time_nome.toLowerCase();
    const x = porTime.get(k) ?? { nome: a.time_nome, mod: a.modalidade, gols: 0 };
    x.gols += a.gols; porTime.set(k, x);
  }
  const atual = lista.find((x) => x.ano === anoAtual);

  if (!lista.length && !podeLancar) return null;
  return (
    <>
      <section className="cartao pilha">
        <span className="selo">Trajetória em números</span>
        <div className="traj-hero">
          <b className="num">{gols}</b>
          <span><strong>GOLS NA CARREIRA</strong><small>{modsUsadas.length > 1 && <>{modsUsadas.map((m) => `${lista.reduce((s, x) => s + x.m[m], 0)} no ${NOME[m].toLowerCase()}`).join(' · ')}<br /></>}{jogos} jogo{jogos === 1 ? '' : 's'} · {assist} assistência{assist === 1 ? '' : 's'} · {lista.length} temporada{lista.length === 1 ? '' : 's'}</small></span>
        </div>
      </section>

      <section className="cartao pilha">
        <div className="secao-titulo">
          <span className="selo">Gols por temporada</span>
          <span className="traj-legenda">{modsUsadas.map((m) => <span key={m}><i style={{ background: COR[m] }} />{NOME[m]} <b>{lista.reduce((s, x) => s + x.m[m], 0)}</b></span>)}</span>
        </div>
        <div className="traj-barras" role="img" aria-label={lista.map((x) => `${x.ano}: ${x.total} gols`).join(', ')}>
          {lista.map((x) => (
            <div key={x.ano} className="traj-barra">
              <b className="num">{x.total}</b>
              <div className="traj-pilha" style={{ height: `${Math.max(4, (x.total / maximo) * 100)}%` }}>
                {(['campo', 'society', 'futsal'] as Mod[]).map((m) => x.m[m] > 0 && <i key={m} style={{ flexGrow: x.m[m], background: COR[m] }} />)}
              </div>
              <small>{x.ano}</small>
              {modsUsadas.length > 1 && (
                <span className="traj-mods">{modsUsadas.filter((m) => x.m[m] > 0).map((m) => <span key={m}><i style={{ background: COR[m] }} />{x.m[m]}</span>)}</span>
              )}
            </div>
          ))}
          {podeLancar && (
            <button type="button" className="traj-barra traj-nova" onClick={() => setAbrir(true)} aria-label="Lançar uma temporada antiga">
              <b>+</b><div className="traj-pilha traj-tracejada" style={{ height: '22%' }} /><small>Ano antigo</small>
            </button>
          )}
        </div>
        {cresc != null && (
          <span className={'traj-cresc' + (cresc < 0 ? ' baixo' : '')}>{cresc >= 0 ? '▲' : '▼'} {cresc >= 0 ? '+' : ''}{cresc}% em relação a {penultimo.ano}</span>
        )}
      </section>

      {atual && porTime.size > 0 && (
        <section className="cartao pilha" style={{ gap: 6 }}>
          <span className="selo">Temporada {anoAtual}</span>
          <div className="traj-mod">{(['futsal', 'campo', 'society'] as Mod[]).map((m) => atual.m[m] > 0 && <i key={m} style={{ flexGrow: atual.m[m], background: COR[m] }} />)}</div>
          <p className="muted small">{modsUsadas.map((m) => `${atual.m[m]} ${NOME[m].toLowerCase()}`).join(' · ')}</p>
          <ul className="lista-stats">
            {[...porTime.values()].sort((a, b) => b.gols - a.gols).map((x) => (
              <li key={x.nome}><span>{x.nome}{modsUsadas.length > 1 && <span className="muted small"> ({NOME[x.mod].toLowerCase()})</span>}</span><b className="num">{x.gols} gol{x.gols === 1 ? '' : 's'}</b></li>
            ))}
          </ul>
        </section>
      )}

      {abrir && <NovaTemporada jogadorId={jogadorId} onFechar={() => setAbrir(false)} onSalvo={() => { setAbrir(false); onMudou(); }} />}
    </>
  );
}

/** Lançar o total de um ano num time, sem lançar jogo por jogo. */
function NovaTemporada({ jogadorId, onFechar, onSalvo }: { jogadorId: string; onFechar: () => void; onSalvo: () => void }) {
  const ano0 = new Date().getFullYear() - 1;
  const [f, setF] = useState({ ano: String(ano0), time_nome: '', modalidade: 'futsal' as Mod, jogos: '', gols: '', assistencias: '', titulos: '', vices: '' });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const n = (v: string) => (v === '' ? 0 : Math.max(0, Math.floor(Number(v)) || 0));
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.time_nome.trim()) return setErro('Escreva o nome do time.');
    setSalvando(true); setErro(null);
    const { error } = await supabase.from('temporadas_antigas').insert({
      jogador_id: jogadorId, ano: Number(f.ano), time_nome: f.time_nome.trim(), modalidade: f.modalidade,
      jogos: n(f.jogos), gols: n(f.gols), assistencias: n(f.assistencias), titulos: n(f.titulos), vices: n(f.vices),
    });
    setSalvando(false);
    if (error) return setErro(mensagemDeErro(error));
    onSalvo();
  }
  const campo = (k: keyof typeof f, rotulo: string) => (
    <label className="campo-mini"><span>{rotulo}</span>
      <input type="number" inputMode="numeric" min={0} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <div className="ajustar-foto" role="dialog" aria-modal="true" aria-label="Temporada antiga">
      <form className="cartao pilha" style={{ maxWidth: 360, width: '100%', gap: 10 }} onSubmit={salvar}>
        <h3>Temporada antiga</h3>
        <p className="muted small">Coloque só o total do ano num time (não precisa lançar jogo por jogo). Para dois times no mesmo ano, lance um de cada vez.</p>
        <div className="grade-2 campos-elenco">
          <label className="campo-mini"><span>Ano</span>
            <input type="number" inputMode="numeric" min={2000} max={new Date().getFullYear()} required value={f.ano} onChange={(e) => setF({ ...f, ano: e.target.value })} />
          </label>
          <label className="campo-mini"><span>Modalidade</span>
            <select value={f.modalidade} onChange={(e) => setF({ ...f, modalidade: e.target.value as Mod })}>
              <option value="futsal">Futsal</option><option value="campo">Campo</option><option value="society">Society</option>
            </select>
          </label>
        </div>
        <label className="campo-mini"><span>Time</span>
          <input maxLength={60} required placeholder="Ex.: Penarol" value={f.time_nome} onChange={(e) => setF({ ...f, time_nome: e.target.value })} />
        </label>
        <div className="grade-2 campos-elenco">{campo('jogos', 'Jogos')}{campo('gols', 'Gols')}</div>
        <div className="grade-2 campos-elenco">{campo('assistencias', 'Assistências')}{campo('titulos', 'Títulos')}</div>
        <div className="grade-2 campos-elenco">{campo('vices', 'Vices')}<span /></div>
        <Erro msg={erro} />
        <div className="grade-2">
          <button type="button" className="btn btn-fantasma" onClick={onFechar}>Cancelar</button>
          <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  );
}
