import { timesDoTecnico, type Modo } from '../lib/modo';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Escudo, Topo } from '../components/Comuns';
import { BotaoConvidar } from '../components/ConvidarAtletas';
import { Confronto, dataDoJogo, ehFuturo } from '../components/Confronto';
import { CartazDoJogo } from '../components/CartazDoJogo';
import { categoriaNatural } from '../lib/categorias';
import { escudoDoAdversario, useDados, type Dados } from '../lib/dados';
import { supabase } from '../lib/supabase';
import { CONVERSAR, NO_JOGO, sinal, type RespostaBemEstar } from '../components/BemEstar';
import { chamarDe, contaNasEstatisticas, emAndamento, FASES, type Jogo } from '../lib/tipos';

export { timesDoTecnico };

export function TrocaModo({ modo, onChange }: { modo: Modo; onChange: (m: Modo) => void }) {
  return (
    <div className="troca-modo" role="group" aria-label="Modo do app">
      <button type="button" aria-pressed={modo === 'tecnico'} onClick={() => onChange('tecnico')}>🧢 Técnico</button>
      <button type="button" aria-pressed={modo === 'jogador'} onClick={() => onChange('jogador')}>⚽ Jogador</button>
    </div>
  );
}


export interface LinhaAtleta { chave: string; nome: string; jogador_id: string | null; jogos: number; gols: number; assist: number; craque: number; cats: string[] }

/** Números de cada atleta nos jogos: a súmula do técnico vale; sem súmula, os lançamentos de cada atleta. */
export function numerosDosAtletas(d: Pick<Dados, 'participacoes' | 'jogadores'>, jogos: Jogo[]): LinhaAtleta[] {
  const m = new Map<string, LinhaAtleta>();
  const nomeDe = (id: string) => { const j = d.jogadores.find((x) => x.id === id); return j ? chamarDe(j) : 'Atleta'; };
  const acharId = (nome: string) => {
    const n = nome.trim().toLowerCase();
    return d.jogadores.find((j) => [j.apelido, j.nome, j.nome.split(' ')[0]].some((x) => x && x.trim().toLowerCase() === n))?.id ?? null;
  };
  const somar = (chave: string, nome: string, id: string | null, g: number, a: number, c: boolean, cat: string) => {
    const l = m.get(chave) ?? { chave, nome, jogador_id: id, jogos: 0, gols: 0, assist: 0, craque: 0, cats: [] };
    if (cat && !l.cats.includes(cat)) l.cats.push(cat);
    l.jogos += 1; l.gols += g; l.assist += a; l.craque += c ? 1 : 0; m.set(chave, l);
  };
  for (const g of jogos) {
    const sumula = (g.escalacao ?? []).filter((e) => e.nome.trim());
    if (sumula.length) {
      for (const e of sumula) {
        const id = acharId(e.nome);
        somar(id ?? 'n:' + e.nome.trim().toLowerCase(), e.nome.trim(), id, e.gols ?? 0, e.assistencias ?? 0, !!e.craque, g.categoria);
      }
    } else {
      for (const p of d.participacoes.filter((x) => x.jogo_id === g.id)) somar(p.jogador_id, nomeDe(p.jogador_id), p.jogador_id, p.gols, p.assistencias, p.craque_do_jogo, g.categoria);
    }
  }
  return [...m.values()];
}

function useEscolhas(d: Dados) {
  const meus = timesDoTecnico(d);
  const [timeId, setTimeId] = useState(() => { try { return localStorage.getItem('craque:tec-time') ?? ''; } catch { return ''; } });
  const time = meus.find((t) => t.id === timeId) ?? meus[0];
  const [cats, setCats] = useState<string[]>([]);
  const [cat, setCat] = useState(() => { try { return localStorage.getItem('craque:tec-cat') ?? 'Todas'; } catch { return 'Todas'; } });
  useEffect(() => {
    if (!time) return;
    supabase.from('time_categorias').select('categoria').eq('time_id', time.id).then(({ data }) => {
      const doBanco = (data ?? []).map((c) => c.categoria as string);
      const dosJogos = d.jogos.filter((g) => g.time_id === time.id).map((g) => g.categoria);
      setCats([...new Set([...doBanco, ...dosJogos])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })));
    });
  }, [time?.id, d.jogos]); // eslint-disable-line react-hooks/exhaustive-deps
  const categoria = cat === 'Todas' || cats.includes(cat) ? cat : 'Todas';
  const escolherTime = (id: string) => { setTimeId(id); try { localStorage.setItem('craque:tec-time', id); } catch { /* */ } };
  const escolherCat = (c: string) => { setCat(c); try { localStorage.setItem('craque:tec-cat', c); } catch { /* */ } };
  return { meus, time, cats, categoria, escolherTime, escolherCat };
}

function Seletores({ e }: { e: ReturnType<typeof useEscolhas> }) {
  return (
    <div className="pilha" style={{ gap: 8 }}>
      {e.meus.length > 1 && (
        <div className="chips" role="group" aria-label="Time">
          {e.meus.map((t) => (
            <button key={t.id} type="button" className="chip" aria-pressed={e.time?.id === t.id} onClick={() => e.escolherTime(t.id)}>
              <Escudo nome={t.nome} url={t.escudo_url} cor={t.cor} tamanho={18} /> {t.nome}
            </button>
          ))}
        </div>
      )}
      <div className="chips tec-cats" role="group" aria-label="Categoria">
        {['Todas', ...e.cats].map((c) => <button key={c} type="button" className="chip" aria-pressed={e.categoria === c} onClick={() => e.escolherCat(c)}>{c}</button>)}
      </div>
    </div>
  );
}

const ranking = (l: LinhaAtleta[], k: 'gols' | 'assist' | 'craque') => l.filter((x) => x[k] > 0).sort((a, b) => b[k] - a[k] || a.nome.localeCompare(b.nome)).slice(0, 5);

export function PainelTecnico({ troca }: { troca: ReactNode }) {
  const d = useDados();
  const e = useEscolhas(d);
  const { time, categoria } = e;
  const doTime = d.jogos.filter((g) => time && g.time_id === time.id && !g.substituido_por && (categoria === 'Todas' || g.categoria === categoria));
  const anos = [...new Set(doTime.filter((g) => !ehFuturo(g)).map((g) => new Date(g.data_hora).getFullYear()))].sort((a, b) => b - a);
  const [anoEsc, setAno] = useState<number | null>(null);
  const ano = anoEsc && anos.includes(anoEsc) ? anoEsc : anos[0] ?? new Date().getFullYear();
  const jogos = doTime.filter((g) => contaNasEstatisticas(g) && !ehFuturo(g) && new Date(g.data_hora).getFullYear() === ano)
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
  const proximo = doTime.filter((g) => ehFuturo(g)).sort((a, b) => a.data_hora.localeCompare(b.data_hora))[0];
  const pendentes = doTime.filter((g) => emAndamento(g)).length;
  const v = jogos.filter((g) => g.resultado === 'V').length, em = jogos.filter((g) => g.resultado === 'E').length, der = jogos.length - v - em;
  const gp = jogos.reduce((t, g) => t + g.gols_pro, 0), gc = jogos.reduce((t, g) => t + g.gols_contra, 0);
  const aprov = jogos.length ? Math.round(((3 * v + em) / (3 * jogos.length)) * 100) : 0;
  const atletas = useMemo(() => numerosDosAtletas(d, jogos), [d, jogos.map((g) => g.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const [enviando, setEnviando] = useState(false);
  async function enviarResumo() {
    const linhas = [
      '🏆 CRAQUE DA VEZ – RESUMO',
      `${time?.nome ?? ''}${categoria !== 'Todas' ? ` · ${categoria}` : ''} · ${ano}`,
      '',
      `📊 ${jogos.length} jogo${jogos.length === 1 ? '' : 's'} · ${v}V ${em}E ${der}D · ${aprov}% de aproveitamento`,
      `⚽ ${gp} gols marcados · ${gc} sofridos`,
    ];
    const art = ranking(atletas, 'gols'), ass = ranking(atletas, 'assist');
    if (art.length) linhas.push('', '⚽ Artilheiros', ...art.map((a) => `• ${a.nome} – ${a.gols}`));
    if (ass.length) linhas.push('', '👟 Assistências', ...ass.map((a) => `• ${a.nome} – ${a.assist}`));
    linhas.push('', 'Parabéns a todos os atletas! 💪');
    const texto = linhas.join('\n');
    setEnviando(true);
    try {
      const [{ gerarResumo }, { compartilharImagem }] = await Promise.all([import('../lib/resumoImagem'), import('../lib/cartaoJogo')]);
      const blob = await gerarResumo({
        etiqueta: 'Craque da Vez · Resumo', titulo: time?.nome ?? '', subtitulo: `${categoria === 'Todas' ? 'Todas as categorias' : categoria} · temporada ${ano}`,
        kpis: [[String(jogos.length), 'Jogos'], [`${v}-${em}-${der}`, 'V-E-D'], [`${aprov}%`, 'Aproveit.'], [`${gp - gc > 0 ? '+' : ''}${gp - gc}`, 'Saldo']],
        bolas: jogos.slice(-5).map((g) => g.resultado),
        listas: [{ titulo: '⚽ Artilheiros', itens: art.map((a) => [a.nome, String(a.gols)]) }, { titulo: '👟 Assistências', itens: ass.map((a) => [a.nome, String(a.assist)]) }],
      });
      await compartilharImagem(blob, 'craque-da-vez-resumo.png', texto);
    } catch (e) {
      if (!/abort|cancel/i.test(String(e))) {
        if (navigator.share) navigator.share({ text: texto }).catch(() => {});
        else window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
      }
    } finally { setEnviando(false); }
  }

  if (!time) return null;
  return (
    <main className="tela">
      <Topo titulo="Painel do técnico" voltar={false}>{troca}</Topo>
      <Seletores e={e} />
      <div className="linha" style={{ gap: 10 }}>
        <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={40} />
        <div className="cresce"><b>{time.nome}</b><p className="muted small" style={{ margin: 0 }}>{categoria === 'Todas' ? 'Todas as categorias' : categoria} · temporada {ano}</p></div>
        {anos.length > 1 && (
          <select aria-label="Temporada" value={ano} onChange={(x) => setAno(Number(x.target.value))} style={{ width: 'auto' }}>
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        )}
      </div>

      {pendentes > 0 && <Link to="/agenda" className="aviso" style={{ display: 'block', textDecoration: 'none' }}>⏳ <b style={{ color: 'var(--text)' }}>{pendentes} jogo{pendentes === 1 ? '' : 's'}</b> precisa{pendentes === 1 ? '' : 'm'} do resultado. Toque para registrar.</Link>}

      <AlertaConversa timeId={time.id} categoria={categoria} />

      <div className="tec-kpis">
        <div><b>{jogos.length}</b><span>Jogos</span></div>
        <div><b className="tec-vde"><i className="V">{v}</i><i className="E">{em}</i><i className="D">{der}</i></b><span>V · E · D</span></div>
        <div><b>{aprov}%</b><span>Aproveit.</span></div>
        <div><b>{gp}</b><span>Gols pró</span></div>
        <div><b>{gc}</b><span>Sofridos</span></div>
        <div><b>{gp - gc > 0 ? '+' : ''}{gp - gc}</b><span>Saldo</span></div>
      </div>

      {jogos.length > 0 && (
        <section className="cartao pilha" style={{ gap: 8 }}>
          <h2 className="lj-titulo" style={{ margin: 0 }}>Últimos jogos</h2>
          <div className="tec-bolas">
            {jogos.slice(-5).map((g) => (
              <Link key={g.id} to={`/jogo/${g.id}`} className={'tec-bola ' + g.resultado} title={`${g.gols_pro} × ${g.gols_contra} ${g.adversario}`}>
                <b>{g.resultado}</b><small>{g.gols_pro}×{g.gols_contra}</small>
              </Link>
            ))}
          </div>
        </section>
      )}

      {proximo && (
        <section className="cartao pilha" style={{ gap: 10 }}>
          <h2 className="lj-titulo" style={{ margin: 0 }}>Próximo jogo · {dataDoJogo(proximo.data_hora)}</h2>
          <Link to={`/jogo/${proximo.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
            <Confronto jogo={proximo} time={time} escudoAdversario={escudoDoAdversario(d, proximo.adversario)} />
          </Link>
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            {proximo.categoria}{proximo.fase ? ` · ${FASES.find(([k]) => k === proximo.fase)?.[1]}` : ''}{proximo.local ? ` · ${proximo.local}` : ''}
          </p>
          <CartazDoJogo jogo={proximo} d={d} classe="btn btn-fantasma btn-pequeno" />
        </section>
      )}

      <div className="tec-rankings">
        {([['gols', '⚽ Artilheiros'], ['assist', '👟 Assistências'], ['craque', '⭐ Craque do jogo']] as const).map(([k, t]) => {
          const lista = ranking(atletas, k);
          return (
            <section key={k} className="cartao pilha" style={{ gap: 6 }}>
              <h2 className="lj-titulo" style={{ margin: 0 }}>{t}</h2>
              {lista.length ? lista.map((a, i) => (
                <div key={a.chave} className="tec-rank"><span>{i + 1}</span><b className="cresce">{a.nome}</b><strong>{a[k]}</strong></div>
              )) : <p className="muted small" style={{ margin: 0 }}>Ainda sem registros.</p>}
            </section>
          );
        })}
      </div>

      <div className="grade-2">
        <button type="button" className="btn btn-primario" onClick={enviarResumo} disabled={!jogos.length || enviando}>{enviando ? 'Preparando…' : 'Enviar resumo para o time'}</button>
        <Link to="/tecnico/atletas" className="btn btn-fantasma">Meus atletas</Link>
      </div>
      <Link to="/lancar" className="btn btn-contorno">+ Lançar ou agendar jogo</Link>
    </main>
  );
}

/** Meus atletas: busca por nome ou apelido, separado por categoria. */
export function MeusAtletas() {
  const d = useDados();
  const e = useEscolhas(d);
  const { time, categoria } = e;
  const [busca, setBusca] = useState('');
  const ano = new Date().getFullYear();
  const daTemporada = d.jogos.filter((g) => time && g.time_id === time.id && !g.substituido_por && contaNasEstatisticas(g) && !ehFuturo(g)
    && new Date(g.data_hora).getFullYear() === ano);
  const nums = numerosDosAtletas(d, daTemporada.filter((g) => categoria === 'Todas' || g.categoria === categoria));
  const todos = numerosDosAtletas(d, daTemporada);
  // Elenco: atletas com conta (vínculo) + nomes da súmula
  const lista = useMemo(() => {
    if (!time) return [];
    const m = new Map<string, { chave: string; nome: string; cat: string | null; jogador_id: string | null; conta: boolean }>();
    for (const v of d.vinculos.filter((x) => x.time_id === time.id && x.status === 'ativo')) {
      const j = d.jogadores.find((x) => x.id === v.jogador_id);
      if (!j) continue;
      m.set(j.id, { chave: j.id, nome: chamarDe(j), cat: v.categoria ?? categoriaNatural(j.data_nascimento), jogador_id: j.id, conta: true });
    }
    for (const c of d.colegas.filter((x) => x.time_id === time.id)) {
      const k = 'n:' + c.nome.trim().toLowerCase();
      if (![...m.values()].some((x) => x.nome.toLowerCase() === c.nome.trim().toLowerCase())) m.set(k, { chave: k, nome: c.nome.trim(), cat: null, jogador_id: null, conta: false });
    }
    for (const n of todos) if (!m.has(n.chave) && ![...m.values()].some((x) => x.nome.toLowerCase() === n.nome.toLowerCase())) m.set(n.chave, { chave: n.chave, nome: n.nome, cat: null, jogador_id: n.jogador_id, conta: !!n.jogador_id });
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [d, time, todos.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = busca.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const numDe = (a: { chave: string; nome: string }) => nums.find((n) => n.chave === a.chave || n.nome.toLowerCase() === a.nome.toLowerCase());
  const catsDe = (a: { chave: string; nome: string; cat: string | null }) => (a.cat ? [a.cat] : todos.find((n) => n.chave === a.chave || n.nome.toLowerCase() === a.nome.toLowerCase())?.cats ?? []);
  const filtrados = lista.filter((a) => (!q || a.nome.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(q))
    && (categoria === 'Todas' || catsDe(a).includes(categoria) || !catsDe(a).length));

  return (
    <main className="tela">
      <Topo titulo="Meus atletas" />
      <Seletores e={e} />
      <input type="search" placeholder="Buscar por nome ou apelido" value={busca} onChange={(x) => setBusca(x.target.value)} aria-label="Buscar atleta" />
      <p className="muted small" style={{ margin: 0 }}>{filtrados.length} atleta{filtrados.length === 1 ? '' : 's'} · números de {ano}</p>
      {time && lista.some((a) => !a.conta) && (
        <div className="cartao linha tec-convidar">
          <span className="cresce small"><b>{lista.filter((a) => !a.conta).length} atleta{lista.filter((a) => !a.conta).length === 1 ? '' : 's'} só na súmula.</b> Convide as famílias para terem o perfil, os gols e o diário no app.</span>
          <BotaoConvidar time={time} categoria={categoria === 'Todas' ? null : categoria} />
        </div>
      )}
      {filtrados.map((a) => {
        const n = numDe(a);
        return (
          <Linha key={a.chave} para={a.jogador_id ? `/tecnico/acompanhamento?atleta=${a.jogador_id}` : null}>
            <span className="tec-ini" aria-hidden="true">{a.nome.slice(0, 2).toUpperCase()}</span>
            <div className="cresce" style={{ minWidth: 0 }}>
              <b>{a.nome}</b>
              <p className="muted small" style={{ margin: 0 }}>{[catsDe(a).join(' / '), a.conta ? 'no app' : 'só na súmula'].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="tec-mini"><span><b>{n?.jogos ?? 0}</b>J</span><span><b>{n?.gols ?? 0}</b>G</span><span><b>{n?.assist ?? 0}</b>A</span></div>
            {a.jogador_id && <span className="seta" aria-hidden="true">›</span>}
          </Linha>
        );
      })}
      {!filtrados.length && <p className="muted">Nenhum atleta encontrado.</p>}
    </main>
  );
}

export function Linha({ para, children }: { para: string | null; children: ReactNode }) {
  return para
    ? <Link to={para} className="cartao linha tec-atleta" style={{ color: 'inherit', textDecoration: 'none' }} aria-label="Abrir diário do atleta">{children}</Link>
    : <div className="cartao linha tec-atleta">{children}</div>;
}

export interface EntradaAcomp extends RespostaBemEstar {
  jogo_id: string; data: string; adversario: string; gols_pro: number; gols_contra: number; resultado: 'V' | 'E' | 'D';
  sentimento: string | null; sensacao: string | null; momento: string | null; aprendizado: string | null; melhorar: string | null;
}
interface AtletaAcomp { jogador_id: string; nome: string; categoria: string | null; entradas: EntradaAcomp[] }

export function useAcompanhamento(timeId: string | undefined) {
  const [dados, setDados] = useState<{ atletas: AtletaAcomp[]; sem_autorizacao: number } | null>(null);
  useEffect(() => {
    if (!timeId) return;
    let vivo = true;
    supabase.rpc('acompanhamento_do_time', { p_time: timeId }).then(({ data, error }) => { if (vivo) setDados(error ? { atletas: [], sem_autorizacao: 0 } : data); });
    return () => { vivo = false; };
  }, [timeId]);
  return dados;
}

/** Alerta do painel: atletas que pediram para conversar com o professor. */
export function AlertaConversa({ timeId, categoria }: { timeId: string; categoria: string }) {
  const a = useAcompanhamento(timeId);
  if (!a) return null;
  const lista = a.atletas.filter((x) => categoria === 'Todas' || x.categoria === categoria);
  const verm = lista.filter((x) => sinal(x.entradas) === 'vermelho').length;
  const amar = lista.filter((x) => sinal(x.entradas) === 'amarelo').length;
  return (
    <Link to="/tecnico/acompanhamento" className={'tec-alerta' + (verm ? ' vermelho' : amar ? ' amarelo' : '')}>
      <span aria-hidden="true">{verm ? '🔴' : amar ? '🟡' : '🟢'}</span>
      <span className="cresce">
        {verm ? <><b>{verm} atleta{verm === 1 ? '' : 's'} quer{verm === 1 ? '' : 'em'} conversar</b> com você.</>
          : amar ? <><b>{amar} atleta{amar === 1 ? '' : 's'}</b> merece{amar === 1 ? '' : 'm'} atenção.</>
          : <>Acompanhamento: <b>tudo tranquilo</b>.</>}
        <small> Ver diário e bem-estar ›</small>
      </span>
    </Link>
  );
}

const TXT_NO_JOGO = Object.fromEntries(NO_JOGO);
const TXT_CONVERSAR = Object.fromEntries(CONVERSAR);
const TXT_FORA: Record<string, string> = { tudo_bem: '😄 Tudo bem', cansado: '😴 Cansado ou dormindo mal', escola: '📚 Preocupado com escola, trabalho ou estudos', casa: '😢 Triste ou preocupado com algo de casa ou pessoal' };
const TXT_SENT: Record<string, string> = { muito_bem: '😄 Muito bem', bem: '🙂 Bem', normal: '😐 Normal', cansado: '😮‍💨 Cansado' };

/** Acompanhamento do técnico: diário e bem-estar dos atletas autorizados pela família. */
export function Acompanhamento() {
  const d = useDados();
  const e = useEscolhas(d);
  const a = useAcompanhamento(e.time?.id);
  const [params] = useSearchParams();
  const pedido = params.get('atleta');
  const [aberto, setAberto] = useState<string | null>(pedido);
  useEffect(() => {
    if (pedido && a) document.getElementById('acomp-' + pedido)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [pedido, a]);
  const nomePedido = pedido && a && !a.atletas.some((x) => x.jogador_id === pedido) ? d.jogadores.find((j) => j.id === pedido) : null;
  const ordem = { vermelho: 0, amarelo: 1, verde: 2 } as const;
  const lista = (a?.atletas ?? []).filter((x) => e.categoria === 'Todas' || x.categoria === e.categoria)
    .sort((x, y) => (ordem[sinal(x.entradas) ?? 'verde'] - ordem[sinal(y.entradas) ?? 'verde']) || x.nome.localeCompare(y.nome));
  return (
    <main className="tela">
      <Topo titulo="Acompanhamento" />
      <Seletores e={e} />
      <p className="aviso">Respostas de “Como você está?” e o diário dos atletas cuja família autorizou. <b style={{ color: 'var(--text)' }}>Não é diagnóstico</b>: é um sinal para uma boa conversa. Se perceber algo sério, fale com a família.</p>
      {!a ? <p className="muted">Carregando…</p> : (
        <>
          {nomePedido && <p className="aviso">A família de <b style={{ color: 'var(--text)' }}>{chamarDe(nomePedido)}</b> ainda não liberou o diário para o técnico. Quando liberar, ele aparece aqui.</p>}
          {lista.map((x) => {
            const s = sinal(x.entradas);
            const ult = x.entradas[0];
            return (
              <section key={x.jogador_id} id={'acomp-' + x.jogador_id} className={'cartao pilha acomp ' + (s ?? '')}>
                <button type="button" className="linha acomp-topo" onClick={() => setAberto(aberto === x.jogador_id ? null : x.jogador_id)} aria-expanded={aberto === x.jogador_id}>
                  <span aria-hidden="true">{s === 'vermelho' ? '🔴' : s === 'amarelo' ? '🟡' : s === 'verde' ? '🟢' : '⚪'}</span>
                  <span className="cresce" style={{ textAlign: 'left' }}>
                    <b>{x.nome}</b>
                    <small className="muted" style={{ display: 'block' }}>
                      {s === 'vermelho' ? 'Quer conversar com você' : s === 'amarelo' ? 'Resposta difícil em 2 jogos seguidos' : ult ? `Último registro: vs ${ult.adversario}` : 'Ainda sem registros'}
                    </small>
                  </span>
                  <span className="seta" aria-hidden="true">{aberto === x.jogador_id ? '▾' : '›'}</span>
                </button>
                {aberto === x.jogador_id && x.entradas.map((g) => <EntradaDoAtleta key={g.jogo_id} g={g} />)}
              </section>
            );
          })}
          {!lista.length && <p className="muted">Nenhum atleta autorizado ainda.</p>}
          {a.sem_autorizacao > 0 && <p className="muted small">{a.sem_autorizacao} atleta{a.sem_autorizacao === 1 ? '' : 's'} do elenco sem autorização da família (ela libera em Conta → Privacidade).</p>}
        </>
      )}
    </main>
  );
}

/** Uma entrada do diário/bem-estar, como o técnico vê. */
export function EntradaDoAtleta({ g, semJogo }: { g: EntradaAcomp; semJogo?: boolean }) {
  return (
    <div className="acomp-jogo pilha">
      {!semJogo && <p className="small" style={{ margin: 0 }}><span className={`etiqueta-vde ${g.resultado}`}>{g.resultado}</span> <b>{g.gols_pro} × {g.gols_contra} {g.adversario}</b> <span className="muted">· {new Date(g.data).toLocaleDateString('pt-BR')}</span></p>}
      {g.no_jogo && <p className="small" style={{ margin: 0 }}>No jogo: {TXT_NO_JOGO[g.no_jogo]}</p>}
      {g.fora && <p className="small" style={{ margin: 0 }}>Fora do futebol: {TXT_FORA[g.fora] ?? g.fora}</p>}
      {g.conversar && <p className="small" style={{ margin: 0 }}>Conversar: {TXT_CONVERSAR[g.conversar]}</p>}
      {g.texto && <blockquote className="acomp-texto">“{g.texto}”</blockquote>}
      {(g.sentimento || g.sensacao || g.momento || g.aprendizado || g.melhorar) && (
        <div className="acomp-diario">
          <b className="small">📔 Diário</b>
          {g.sentimento && <p className="small">{TXT_SENT[g.sentimento] ?? g.sentimento}</p>}
          {g.sensacao && <p className="small"><b>Na partida:</b> {g.sensacao}</p>}
          {g.momento && <p className="small"><b>Melhor momento:</b> {g.momento}</p>}
          {g.aprendizado && <p className="small"><b>Aprendeu:</b> {g.aprendizado}</p>}
          {g.melhorar && <p className="small"><b>Quer melhorar:</b> {g.melhorar}</p>}
        </div>
      )}
    </div>
  );
}

/** No detalhe do jogo, o técnico vê o que cada atleta autorizado contou sobre ESTE jogo. */
export function DiarioDoTimeNoJogo({ timeId, jogoId, jogaram }: { timeId: string; jogoId: string; jogaram: string[] }) {
  const a = useAcompanhamento(timeId);
  const [aberto, setAberto] = useState<string | null>(null);
  if (!a) return null;
  const contaram = a.atletas.map((x) => ({ x, g: x.entradas.find((g) => g.jogo_id === jogoId) })).filter((y) => y.g);
  const faltam = a.atletas.filter((x) => jogaram.includes(x.jogador_id) && !x.entradas.some((g) => g.jogo_id === jogoId));
  return (
    <section className="cartao pilha">
      <h3 style={{ margin: 0 }}>📔 Como os atletas viram o jogo</h3>
      {!contaram.length && <p className="muted small" style={{ margin: 0 }}>Ninguém contou ainda. Depois do jogo, cada atleta escreve a resenha e como se sentiu no app da família.</p>}
      {contaram.map(({ x, g }) => {
        const s = sinal([g!]);
        return (
          <div key={x.jogador_id} className={'acomp ' + (s ?? '')}>
            <button type="button" className="linha acomp-topo" onClick={() => setAberto(aberto === x.jogador_id ? null : x.jogador_id)} aria-expanded={aberto === x.jogador_id}>
              <span aria-hidden="true">{s === 'vermelho' ? '🔴' : s === 'amarelo' ? '🟡' : '🟢'}</span>
              <span className="cresce" style={{ textAlign: 'left' }}>
                <b>{x.nome}</b>
                <small className="muted" style={{ display: 'block' }}>{g!.conversar && g!.conversar !== 'nao' ? 'Quer conversar' : g!.no_jogo ? TXT_NO_JOGO[g!.no_jogo] : 'Escreveu no diário'}</small>
              </span>
              <span className="seta" aria-hidden="true">{aberto === x.jogador_id ? '▾' : '›'}</span>
            </button>
            {aberto === x.jogador_id && <EntradaDoAtleta g={g!} semJogo />}
          </div>
        );
      })}
      {faltam.length > 0 && <p className="muted small" style={{ margin: 0 }}>Ainda não contaram: {faltam.map((x) => x.nome).join(', ')}.</p>}
      {a.sem_autorizacao > 0 && <p className="muted small" style={{ margin: 0 }}>{a.sem_autorizacao} atleta{a.sem_autorizacao === 1 ? '' : 's'} sem autorização da família para o diário.</p>}
      <Link to="/tecnico/acompanhamento" className="small">Ver acompanhamento completo ›</Link>
    </section>
  );
}
