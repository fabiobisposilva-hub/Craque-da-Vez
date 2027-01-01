import { timesDoTecnico, type Modo } from '../lib/modo';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Escudo, Topo } from '../components/Comuns';
import { Ic } from '../components/Icone';
import { Confronto, dataDoJogo, ehFuturo } from '../components/Confronto';
import { CartazDoJogo } from '../components/CartazDoJogo';
import { useElenco } from '../lib/elenco';
import { AvisoAniversario, BotaoResponsavel } from './Elenco';
import { escudoDoAdversario, souDonoDoTime, useDados, type Dados } from '../lib/dados';
import { supabase } from '../lib/supabase';
import { AVISO_DIARIO, CONVERSAR, NO_JOGO, sinal, type RespostaBemEstar } from '../components/BemEstar';
import { chamarDe, contaNasEstatisticas, emAndamento, FASES, textoPenaltis, type Jogo } from '../lib/tipos';

export { timesDoTecnico };

export function TrocaModo({ modo, onChange }: { modo: Modo; onChange: (m: Modo) => void }) {
  return (
    <div className="troca-modo" role="group" aria-label="Modo do app">
      <button type="button" aria-pressed={modo === 'tecnico'} onClick={() => onChange('tecnico')}><Ic n="prancheta" t={15} /> Técnico</button>
      <button type="button" aria-pressed={modo === 'jogador'} onClick={() => onChange('jogador')}><Ic n="camisa" t={15} /> Jogador</button>
    </div>
  );
}


import { comTemporadaAtual } from '../lib/temporada';
import { campanha, emOrdemAlfabetica, numerosDosAtletas, type LinhaAtleta } from '../lib/campanha';

export function useEscolhas(d: Dados) {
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

export function Seletores({ e }: { e: ReturnType<typeof useEscolhas> }) {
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

/** Quem tem número em cada item, em ordem alfabética: sem ranking entre os atletas. */
const quemFez = (l: LinhaAtleta[], k: 'gols' | 'assist' | 'craque') => emOrdemAlfabetica(l.filter((x) => x[k] > 0));

export function PainelTecnico({ troca }: { troca: ReactNode }) {
  const d = useDados();
  const e = useEscolhas(d);
  const { time, categoria } = e;
  const doTime = d.jogos.filter((g) => time && g.time_id === time.id && !g.substituido_por && (categoria === 'Todas' || g.categoria === categoria));
  // A temporada atual sempre aparece para escolher; abre na mais recente que já tem jogo
  const anosComJogo = [...new Set(doTime.filter((g) => !ehFuturo(g)).map((g) => new Date(g.data_hora).getFullYear()))].sort((a, b) => b - a);
  const anos = comTemporadaAtual(anosComJogo, new Date().getFullYear());
  const [anoEsc, setAno] = useState<number | null>(null);
  const ano = anoEsc && anos.includes(anoEsc) ? anoEsc : anosComJogo[0] ?? new Date().getFullYear();
  const jogos = doTime.filter((g) => contaNasEstatisticas(g) && !ehFuturo(g) && new Date(g.data_hora).getFullYear() === ano)
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
  const proximo = doTime.filter((g) => ehFuturo(g)).sort((a, b) => a.data_hora.localeCompare(b.data_hora))[0];
  const pendentes = doTime.filter((g) => emAndamento(g)).length;
  const { v, e: em, d: der, gp, gc, aprov } = campanha(jogos);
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
    const art = quemFez(atletas, 'gols'), ass = quemFez(atletas, 'assist');
    if (art.length) linhas.push('', '⚽ Gols', ...art.map((a) => `• ${a.nome} – ${a.gols}`));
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
        listas: [{ titulo: '⚽ Gols', itens: art.map((a) => [a.nome, String(a.gols)]) }, { titulo: '👟 Assistências', itens: ass.map((a) => [a.nome, String(a.assist)]) }],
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
  const dono = souDonoDoTime(d, time);
  return (
    <main className="tela">
      <Topo titulo="Painel do técnico" voltar={false}>{troca}</Topo>
      <Seletores e={e} />
      <div className="linha" style={{ gap: 10 }}>
        <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={40} />
        <div className="cresce"><b>{time.nome}</b><p className="muted small" style={{ margin: 0 }}>{categoria === 'Todas' ? 'Todas as categorias' : categoria} · temporada {ano}{dono ? '' : ' · você é colaborador'}</p></div>
        {anos.length > 1 && (
          <select aria-label="Temporada" value={ano} onChange={(x) => setAno(Number(x.target.value))} style={{ width: 'auto' }}>
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        )}
      </div>

      {pendentes > 0 && <Link to="/agenda" className="aviso" style={{ display: 'block', textDecoration: 'none' }}>⏳ <b style={{ color: 'var(--text)' }}>{pendentes} jogo{pendentes === 1 ? '' : 's'}</b> precisa{pendentes === 1 ? '' : 'm'} ser finalizado{pendentes === 1 ? '' : 's'}. Toque para finalizar.</Link>}

      {dono && <AlertaConversa timeId={time.id} categoria={categoria} />}
      {dono && <AvisosDoDia timeId={time.id} nome={time.nome} categoria={categoria} proximo={proximo} />}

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
              <Link key={g.id} to={`/jogo/${g.id}`} className={'tec-bola ' + g.resultado} title={`${g.gols_pro} × ${g.gols_contra}${textoPenaltis(g)} ${g.adversario}`}>
                <b>{g.resultado}</b><small>{g.gols_pro}×{g.gols_contra}{g.penaltis && g.penaltis_pro != null ? ' (p)' : ''}</small>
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
          <div className="grade-2">
            {dono && <Link to={`/jogo/${proximo.id}/convocacao`} className="btn btn-primario btn-pequeno">📋 Convocação</Link>}
            <CartazDoJogo jogo={proximo} d={d} classe="btn btn-fantasma btn-pequeno" />
          </div>
        </section>
      )}

      <div className="tec-rankings">
        {([['gols', 'Gols', 'bola'], ['assist', 'Assistências', 'chuteira'], ['craque', 'Craque do jogo', 'estrela']] as const).map(([k, t, ic]) => {
          const lista = quemFez(atletas, k);
          return (
            <section key={k} className="cartao pilha" style={{ gap: 6 }}>
              <h2 className="lj-titulo" style={{ margin: 0 }}><Ic n={ic} t={15} /> {t}</h2>
              {lista.length ? lista.map((a) => (
                <div key={a.chave} className="tec-rank"><b className="cresce">{a.nome}</b><strong>{a[k]}</strong></div>
              )) : <p className="muted small" style={{ margin: 0 }}>Ainda sem registros.</p>}
            </section>
          );
        })}
      </div>

      <div className="grade-2">
        <button type="button" className="btn btn-primario" onClick={enviarResumo} disabled={!jogos.length || enviando}>{enviando ? 'Preparando…' : 'Enviar resumo para o time'}</button>
        <Link to="/tecnico/atletas" className="btn btn-fantasma">Meus atletas</Link>
      </div>
      {time && <Link to={`/times/${time.id}/relatorio`} className="btn btn-fantasma"><Ic n="documento" /> Relatório da temporada (PDF)</Link>}
      <Link to="/lancar" className="btn btn-contorno">+ Lançar ou agendar jogo</Link>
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
  sensacao: string | null; momento: string | null; aprendizado: string | null; melhorar: string | null;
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

/** Aniversários da semana e lembrete da convocação (jogo amanhã ou hoje). */
function AvisosDoDia({ timeId, nome, categoria, proximo }: { timeId: string; nome: string; categoria: string; proximo?: Jogo }) {
  const [elenco] = useElenco(timeId);
  const dias = proximo ? Math.round((new Date(proximo.data_hora).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000) : 99;
  return (
    <>
      {proximo && dias <= 1 && (
        <Link to={`/jogo/${proximo.id}/convocacao`} className="tec-alerta amarelo">
          <span aria-hidden="true">📋</span>
          <span className="cresce"><b>{dias === 0 ? 'Hoje' : 'Amanhã'} tem jogo contra o {proximo.adversario}.</b> Envie a convocação para as famílias. <small>Montar convocação ›</small></span>
        </Link>
      )}
      {elenco && <AvisoAniversario lista={elenco.filter((a) => categoria === 'Todas' || a.categoria === categoria)} time={nome} />}
    </>
  );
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

/** Acompanhamento do técnico: diário e bem-estar dos atletas autorizados pela família. */
export function Acompanhamento() {
  const d = useDados();
  const e = useEscolhas(d);
  const a = useAcompanhamento(e.time?.id);
  const [elenco] = useElenco(e.time?.id);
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
      {e.time && !souDonoDoTime(d, e.time) ? <p className="aviso">O diário e o bem-estar dos atletas ficam só com o técnico dono do time, quando a família autoriza. Colaboradores não veem.</p> : <>
      <p className="aviso">{AVISO_DIARIO}</p>
      <p className="muted small" style={{ margin: 0 }}><b style={{ color: 'var(--text)' }}>Não é diagnóstico</b>: é um sinal para uma boa conversa. Se perceber algo sério, fale com a família.</p>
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
                {(() => {
                  const at = elenco?.find((y) => y.jogador_id === x.jogador_id);
                  return at && (
                    <div className="acomp-reportar">
                      <span className="muted small cresce">Conversou com {x.nome}? Conte para a família.</span>
                      <BotaoResponsavel a={at} time={e.time!.nome} rotulo="Contar ao responsável"
                        texto={`Olá! Aqui é o professor do ${e.time!.nome}. Hoje conversei com o ${x.nome} no treino e queria compartilhar com vocês: `} />
                    </div>
                  );
                })()}
                {aberto === x.jogador_id && x.entradas.map((g) => <EntradaDoAtleta key={g.jogo_id} g={g} />)}
              </section>
            );
          })}
          {!lista.length && <p className="muted">Nenhum atleta autorizado ainda.</p>}
          {a.sem_autorizacao > 0 && <p className="muted small">{a.sem_autorizacao} atleta{a.sem_autorizacao === 1 ? '' : 's'} do elenco sem autorização da família (ela libera em Conta → Privacidade).</p>}
        </>
      )}
      </>}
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
      {(g.sensacao || g.momento || g.aprendizado || g.melhorar) && (
        <div className="acomp-diario">
          <b className="small">📔 O que escreveu (marcou “Família e professor”)</b>
          {g.sensacao && <p className="small"><b>Na partida:</b> {g.sensacao}</p>}
          {g.momento && <p className="small"><b>Melhor momento:</b> {g.momento}</p>}
          {g.aprendizado && <p className="small"><b>Aprendeu / quer melhorar:</b> {g.aprendizado}</p>}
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
