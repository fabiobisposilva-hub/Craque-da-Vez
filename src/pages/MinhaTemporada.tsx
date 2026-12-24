import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Escudo, Topo } from '../components/Comuns';
import { Trava } from './Pro';
import { Ic } from '../components/Icone';
import { podeEditar, useDados } from '../lib/dados';
import { supabase } from '../lib/supabase';
import { anosDoAtleta, diferenca, temporadaDoAtleta } from '../lib/temporada';
import { chamarDe, PREMIOS, SITUACOES, type Premio } from '../lib/tipos';
import type { Momento } from '../lib/retrospectivaDados';

/** Textos do diário que podem virar "melhor momento". Sentimento e bem-estar nunca entram aqui. */
const CAMPOS = [['momento', 'Melhor momento'], ['sensacao', 'Na partida'], ['aprendizado', 'Aprendi']] as const;
type Entrada = { jogo_id: string } & Partial<Record<(typeof CAMPOS)[number][0], string | null>>;

function Numero({ v, rotulo, antes, ano }: { v: number; rotulo: string; antes?: number; ano: number }) {
  const dif = diferenca(v, antes);
  return <div><b>{v}</b><span>{rotulo}</span>{dif && <small className={dif.startsWith('+') ? 'sobe' : dif === '=' ? '' : 'desce'}>{dif === '=' ? 'igual' : dif} vs {ano - 1}</small>}</div>;
}

/** Minha temporada (modo jogador, recurso Pro): o ano do atleta, com a mesma conta da aba Estatística. Só a família que cuida dele vê. */
export function MinhaTemporada() {
  const { id = '' } = useParams();
  return <main className="tela mt"><Topo titulo="Minha temporada" /><Trava jogadorId={id}><ConteudoTemporada /></Trava></main>;
}

function ConteudoTemporada() {
  const { id = '' } = useParams();
  const d = useDados();
  const nav = useNavigate();
  const jogador = d.jogadores.find((j) => j.id === id);
  const anos = useMemo(() => anosDoAtleta(d, id), [d, id]);
  const [anoEsc, setAno] = useState<number | null>(null);
  const [anoAtual] = useState(() => new Date().getFullYear());
  const ano = anoEsc ?? anos[0] ?? anoAtual;
  const tp = useMemo(() => temporadaDoAtleta(d, id, ano), [d, id, ano]);
  const familia = podeEditar(d, id);

  const [premios, setPremios] = useState<Premio[]>([]);
  const [diario, setDiario] = useState<Entrada[] | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]); // "jogoId|campo", na ordem em que a família marcou
  useEffect(() => {
    if (!familia) return;
    supabase.from('premios').select('*').eq('jogador_id', id).then(({ data }) => setPremios((data ?? []) as Premio[]));
    // só as colunas de texto: sentimento e bem-estar nem são buscados
    supabase.from('diario').select('jogo_id, momento, sensacao, aprendizado').eq('jogador_id', id).then(({ data }) => setDiario((data ?? []) as Entrada[]));
  }, [id, familia]);

  if (d.carregando) return <p className="muted">Carregando…</p>;
  if (!jogador || !familia) return <p className="aviso">A temporada do atleta fica só com a família que cuida dele.</p>;
  if (!tp) return null;
  const { r, anterior } = tp;
  const jogoDe = (jid: string) => tp.linhas.find((l) => l.jogo.id === jid)?.jogo;
  const doAno = (diario ?? []).filter((e) => jogoDe(e.jogo_id));
  const premiosDoAno = premios.filter((p) => tp.porCampeonato.some((g) => g.chave === p.campeonato_id) || d.campeonatos.some((c) => c.id === p.campeonato_id && c.temporada === ano));
  const tituloMomento = (jid: string) => { const g = jogoDe(jid)!; return `vs ${g.adversario} • ${new Date(g.data_hora).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`; };
  const momentos: Momento[] = marcados.map((k) => {
    const [jid, campo] = k.split('|') as [string, (typeof CAMPOS)[number][0]];
    return { jogoId: jid, titulo: tituloMomento(jid), texto: (doAno.find((e) => e.jogo_id === jid)?.[campo] ?? '').trim() };
  }).filter((m) => m.texto);
  const alternar = (k: string) => setMarcados((m) => (m.includes(k) ? m.filter((x) => x !== k) : m.length >= 3 ? m : [...m, k]));

  return (
    <>
      <div className="linha" style={{ gap: 10 }}>
        <span className="cresce"><b>{chamarDe(jogador)}</b><span className="muted small" style={{ display: 'block' }}>O ano em números, com a mesma conta da aba Estatística.</span></span>
      </div>
      {anos.length > 0 && (
        <div className="chips" aria-label="Temporada">
          {anos.map((a) => <button key={a} type="button" className="chip" aria-pressed={a === ano} onClick={() => { setAno(a); setMarcados([]); }}>{a}</button>)}
        </div>
      )}
      {r.jogos === 0 ? <p className="muted">Nenhum jogo oficial ou amistoso lançado em {ano}.</p> : <>
        <section className="tec-kpis mt-kpis">
          <Numero v={r.jogos} rotulo="Jogos" antes={anterior?.jogos} ano={ano} />
          <Numero v={r.gols} rotulo="Gols" antes={anterior?.gols} ano={ano} />
          <Numero v={r.assistencias} rotulo="Assist." antes={anterior?.assistencias} ano={ano} />
          <Numero v={r.craque} rotulo="Craque" antes={anterior?.craque} ano={ano} />
          <div><b className="tec-vde"><i className="V">{r.v}</i><i className="E">{r.e}</i><i className="D">{r.d}</i></b><span>V · E · D</span></div>
          <div><b>{tp.participacao.pct != null ? `${tp.participacao.pct}%` : '—'}</b><span>Dos gols do time</span></div>
        </section>
        <p className="muted small" style={{ margin: 0 }}>
          {tp.participacao.pct != null && <>Participou de {tp.participacao.feitos} dos {tp.participacao.doTime} gols do time nos jogos em que jogou (gols + assistências). </>}
          {anterior ? `Comparação com ${ano - 1}.` : `Sem jogos em ${ano - 1} para comparar.`}
        </p>
        {r.extras.jogos > 0 && <p className="aviso small">Fora dos números: {r.extras.jogos} treino{r.extras.jogos === 1 ? '' : 's'}/pelada{r.extras.jogos === 1 ? '' : 's'}, com {r.extras.gols} gol{r.extras.gols === 1 ? '' : 's'} e {r.extras.assistencias} assistência{r.extras.assistencias === 1 ? '' : 's'}.</p>}

        <section className="cartao pilha" style={{ gap: 8 }}>
          <h2 className="lj-titulo" style={{ margin: 0 }}>Por time</h2>
          {tp.porTime.map((g) => (
            <div key={g.chave} className="linha" style={{ gap: 10 }}>
              <Escudo nome={g.nome} url={g.time?.escudo_url} cor={g.time?.cor} tamanho={32} />
              <span className="cresce"><b>{g.nome}</b><span className="muted small" style={{ display: 'block' }}>{g.r.jogos} {g.r.jogos === 1 ? "jogo" : "jogos"} · {g.r.v}V {g.r.e}E {g.r.d}D</span></span>
              <span className="small">{g.r.gols} G · {g.r.assistencias} A</span>
            </div>
          ))}
        </section>

        {tp.porCampeonato.length > 0 && (
          <section className="cartao pilha" style={{ gap: 8 }}>
            <h2 className="lj-titulo" style={{ margin: 0 }}>Por campeonato</h2>
            {tp.porCampeonato.map((g) => (
              <Link key={g.chave} to={`/campeonato/${g.chave}`} className="linha" style={{ gap: 10, color: 'inherit', textDecoration: 'none' }}>
                <span className="cresce"><b>{g.nome}</b><span className="muted small" style={{ display: 'block' }}>{g.r.jogos} {g.r.jogos === 1 ? "jogo" : "jogos"} · {g.r.v}V {g.r.e}E {g.r.d}D{g.camp && g.camp.situacao !== 'andamento' ? ` · ${SITUACOES[g.camp.situacao]}` : ''}</span></span>
                <span className="small">{g.r.gols} G · {g.r.assistencias} A</span>
              </Link>
            ))}
          </section>
        )}

        {(tp.titulos.length > 0 || premiosDoAno.length > 0) && (
          <section className="cartao pilha" style={{ gap: 6 }}>
            <h2 className="lj-titulo" style={{ margin: 0 }}>Títulos e prêmios</h2>
            {tp.titulos.map((c) => <span key={c.id} className="linha small" style={{ gap: 8 }}><Ic n="trofeu" t={18} className="ic-ouro" /> {SITUACOES[c.situacao]} · {c.nome}</span>)}
            {premiosDoAno.map((p) => { const t = PREMIOS.find(([k]) => k === p.tipo); return <span key={p.id} className="linha small" style={{ gap: 8 }}>{t?.[2]} {t?.[1] ?? p.descricao}{p.descricao && t ? ` (${p.descricao})` : ''} · {d.campeonatos.find((c) => c.id === p.campeonato_id)?.nome}</span>; })}
          </section>
        )}

        <section className="cartao pilha" style={{ gap: 8 }}>
          <h2 className="lj-titulo" style={{ margin: 0 }}>Melhores momentos <span className="muted small">(opcional, até 3)</span></h2>
          <p className="muted small" style={{ margin: 0 }}>Escolha, um por um, os textos do diário que podem ir para a arte. Nada vai sem você marcar. Sentimentos e bem-estar nunca entram. Confira se o texto não tem nome de outras crianças.</p>
          {diario === null ? <p className="muted small">Carregando o diário…</p> : doAno.length === 0 ? <p className="muted small">Nenhum texto no diário em {ano}.</p> : doAno.map((e) => (
            <div key={e.jogo_id} className="pilha" style={{ gap: 4 }}>
              <b className="small">{tituloMomento(e.jogo_id)}</b>
              {CAMPOS.filter(([c]) => e[c]?.trim()).map(([c, rot]) => {
                const k = `${e.jogo_id}|${c}`;
                return (
                  <label key={k} className="aceite mt-momento">
                    <input type="checkbox" checked={marcados.includes(k)} disabled={!marcados.includes(k) && marcados.length >= 3} onChange={() => alternar(k)} />
                    <span className="small"><b>{rot}:</b> {e[c]}</span>
                  </label>
                );
              })}
            </div>
          ))}
        </section>

        <button type="button" className="btn btn-primario" onClick={() => nav(`/jogador/${id}/retrospectiva?ano=${ano}`, { state: { momentos } })}>
          <Ic n="imagem" /> Gerar arte da temporada{momentos.length ? ` (com ${momentos.length} momento${momentos.length === 1 ? '' : 's'})` : ''}
        </button>
        <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>Você vê todas as páginas antes de compartilhar.</p>
      </>}
    </>
  );
}
