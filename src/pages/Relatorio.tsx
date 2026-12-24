import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Erro, Escudo, Topo } from '../components/Comuns';
import { Ic } from '../components/Icone';
import { cuidoDoTime, useDados } from '../lib/dados';
import { relatorioDoTime, relatorioLiberado } from '../lib/relatorio';
import { mensagemDeErro } from '../lib/supabase';
import { timesDoTecnico } from '../lib/modo';

const sinal = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Relatório da temporada do time (modo Técnico): só números, com PDF para enviar às famílias. Diário e bem-estar não entram. */
export function Relatorio() {
  const { id = '' } = useParams();
  const d = useDados();
  const time = d.times.find((t) => t.id === id);
  const nav = useNavigate();
  const meus = timesDoTecnico(d);
  const [agora] = useState(() => Date.now());
  const doTime = useMemo(() => d.jogos.filter((g) => g.time_id === id && !g.substituido_por && new Date(g.data_hora).getTime() <= agora), [d.jogos, id, agora]);
  const anos = useMemo(() => [...new Set(doTime.map((g) => new Date(g.data_hora).getFullYear()))].sort((a, b) => b - a), [doTime]);
  const categorias = useMemo(() => [...new Set(doTime.map((g) => g.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })), [doTime]);
  const [anoEsc, setAno] = useState<number | null>(null);
  const ano = anoEsc ?? anos[0] ?? new Date(agora).getFullYear();
  const [catEsc, setCat] = useState<string | null>(null);
  const [catPainel] = useState(() => { try { return localStorage.getItem('craque:tec-cat') ?? 'Todas'; } catch { return 'Todas'; } });
  const cat = catEsc ?? (categorias.includes(catPainel) ? catPainel : categorias.length === 1 ? categorias[0] : 'Todas');
  const [soCamp, setSoCamp] = useState(false);
  const r = useMemo(() => (time ? relatorioDoTime(d, time, ano, cat, soCamp, agora) : null), [d, time, ano, cat, soCamp, agora]);
  const [etapa, setEtapa] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [previa, setPrevia] = useState<string[]>([]);

  useEffect(() => {
    if (!r) return;
    let vivo = true;
    const t = setTimeout(async () => {
      const { paginasDoRelatorio } = await import('../lib/relatorioPdf');
      const cs = await paginasDoRelatorio(r, 0.5);
      if (vivo) setPrevia(cs.map((c) => c.toDataURL('image/jpeg', 0.8)));
    }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [r]);

  if (d.carregando) return <main className="tela" aria-busy="true" />;
  if (!time || !r || !cuidoDoTime(d, time) || !relatorioLiberado(d)) {
    return <main className="tela"><Topo titulo="Relatório da temporada" /><p className="aviso">O relatório fica com o técnico e os colaboradores do time.</p></main>;
  }
  const k = r.campanha;
  const nomeArq = `relatorio-${ano}-${time.nome}${cat !== 'Todas' ? '-' + cat : ''}`.normalize('NFD').replace(/[^\w]+/g, '-').replace(/-+/g, '-').toLowerCase();

  async function enviarPdf() {
    if (!r) return;
    setErro(null); setEtapa('Montando o PDF…');
    try {
      const [{ pdfDoRelatorio }, { compartilharImagem }] = await Promise.all([import('../lib/relatorioPdf'), import('../lib/cartaoJogo')]);
      const pdf = await pdfDoRelatorio(r);
      setEtapa(null);
      await compartilharImagem(pdf, `${nomeArq}.pdf`, `📊 Relatório da temporada ${ano} · ${time!.nome}${cat !== 'Todas' ? ` · ${cat}` : ''}`);
    } catch (e) { if ((e as Error)?.name !== 'AbortError') setErro(mensagemDeErro(e)); setEtapa(null); }
  }

  return (
    <main className="tela">
      <Topo titulo="Relatório da temporada" />
      <div className="linha" style={{ gap: 10 }}>
        <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={40} />
        <span className="cresce"><b>{time.nome}</b><span className="muted small" style={{ display: 'block' }}>Só os números do time. Diário e bem-estar não entram.</span></span>
      </div>

      <section className="cartao pilha" style={{ gap: 8 }}>
        {meus.length > 1 && (
          <div className="chips" aria-label="Time">
            {meus.map((t) => <button key={t.id} type="button" className="chip" aria-pressed={t.id === time.id} onClick={() => { setAno(null); setCat(null); nav(`/times/${t.id}/relatorio`, { replace: true }); }}>{t.nome}</button>)}
          </div>
        )}
        <div className="chips" aria-label="Temporada">
          {(anos.length ? anos : [ano]).map((a) => <button key={a} type="button" className="chip" aria-pressed={a === ano} onClick={() => setAno(a)}>{a}</button>)}
        </div>
        {categorias.length > 1 && (
          <div className="chips" aria-label="Categoria">
            {[...categorias, 'Todas'].map((c) => <button key={c} type="button" className="chip" aria-pressed={c === cat} onClick={() => setCat(c)}>{c === 'Todas' ? 'Todas as categorias' : c}</button>)}
          </div>
        )}
        {cat !== 'Todas' && <p className="muted small" style={{ margin: 0 }}>Só os jogos e os atletas do {cat}.</p>}
        <label className="aceite"><input type="checkbox" checked={soCamp} onChange={(e) => setSoCamp(e.target.checked)} /><span>Só jogos de campeonato (sem amistosos)</span></label>
      </section>

      {k.j === 0 ? <p className="muted">Nenhum jogo lançado nessa temporada.</p> : <>
        <section className="tec-kpis">
          <div><b>{k.j}</b><span>Jogos</span></div>
          <div><b className="tec-vde"><i className="V">{k.v}</i><i className="E">{k.e}</i><i className="D">{k.d}</i></b><span>V · E · D</span></div>
          <div><b>{k.aprov}%</b><span>Aproveit.</span></div>
          <div><b>{k.gp}</b><span>Gols pró</span></div>
          <div><b>{k.gc}</b><span>Sofridos</span></div>
          <div><b>{sinal(k.saldo)}</b><span>Saldo</span></div>
        </section>

        <section className="cartao pilha" style={{ gap: 6 }}>
          <h2 className="lj-titulo" style={{ margin: 0 }}>Por campeonato</h2>
          {r.porCampeonato.map((c) => (
            <div key={c.nome} className="linha" style={{ gap: 8 }}>
              <span className="cresce"><b>{c.nome}</b>{c.colocacao && <span className="muted small"> · {c.colocacao}</span>}</span>
              <span className="small">{c.c.j}J {c.c.v}V {c.c.e}E {c.c.d}D · {c.c.gp}-{c.c.gc}</span>
            </div>
          ))}
        </section>

        <section className="cartao pilha" style={{ gap: 6 }}>
          <h2 className="lj-titulo" style={{ margin: 0 }}>Atletas</h2>
          <p className="muted small" style={{ margin: 0 }}>{cat !== 'Todas' ? `Atletas que jogaram pelo ${cat}, em` : 'Em'} ordem alfabética, sem ranking.</p>
          <table className="rel-tabela">
            <thead><tr><th>Atleta</th><th>J</th><th>G</th><th>A</th><th>Craque</th></tr></thead>
            <tbody>{r.atletas.map((a) => <tr key={a.chave}><td>{a.nome}</td><td>{a.jogos}</td><td>{a.gols}</td><td>{a.assist}</td><td>{a.craque}</td></tr>)}</tbody>
          </table>
        </section>
      </>}

      <section className="pilha" style={{ gap: 8 }}>
        <p className="selo">Prévia do PDF ({previa.length} {previa.length === 1 ? 'página' : 'páginas'})</p>
        <div className="rel-previa">{previa.map((p, i) => <img key={i} src={p} alt={`Página ${i + 1}`} />)}</div>
      </section>

      <Erro msg={erro} />
      {etapa && <p className="aviso small" role="status">⏳ {etapa}</p>}
      <div className="grade-2">
        <button type="button" className="btn btn-primario" disabled={!!etapa} onClick={enviarPdf}><Ic n="whatsapp" /> Enviar PDF às famílias</button>
        <Link to={`/times/${time.id}/retrospectiva`} className="btn btn-fantasma"><Ic n="imagem" /> Apresentação com fotos</Link>
      </div>
      <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>O celular abre o compartilhar: escolha o WhatsApp e o grupo do time ou cada família.</p>
    </main>
  );
}
