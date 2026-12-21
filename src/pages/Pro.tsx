import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EscolherImagem, Erro, Escudo, Topo, dataCurta } from '../components/Comuns';
import { compartilharImagem } from '../lib/cartaoJogo';
import { aparar, caixaDoAtleta, gerarCard, MODELOS_CARD } from '../lib/cardCraque';
import { categoriaNatural, idadeEmAnos, temporadaAtual } from '../lib/categorias';
import { PerguntasBemEstar } from '../components/BemEstar';
import { escudoDoAdversario, useDados } from '../lib/dados';
import { golsDoJogador } from '../lib/estatisticas';
import { contaNasEstatisticas } from '../lib/tipos';
import { TIPO_GOL, configPagamento, ehErroPro, iniciarAssinatura, precoTexto, useFamiliaPro, type ConfigPagamento } from '../lib/pro';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { CONTATO_WHATSAPP_LINK } from './contato';

/* ===================== Tela "Planos" ===================== */

const LINHAS: [string, boolean][] = [
  ['Cadastro de jogadores e times', true],
  ['Lançar jogos e campeonatos', true],
  ['Estatísticas básicas', true],
  ['Privacidade e segurança', true],
  ['Card do craque', false],
  ['Estatísticas avançadas', false],
  ['Conquistas', false],
  ['Diário do atleta', false],
  ['Torcida da família', false],
  ['Jogo ao vivo para a torcida', false],
  ['Retrospectiva da temporada', false],
  ['Álbum de gols (fotos e vídeos)', false],
];

export function Planos() {
  const [cfg, setCfg] = useState<ConfigPagamento | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => { configPagamento().then(setCfg); }, []);

  async function assinar() {
    if (!cfg) return;
    const r = await iniciarAssinatura(cfg);
    if (r === 'desligado') setAviso('A assinatura pelo app ainda não está aberta. Fale com a gente que ativamos para você.');
  }

  return (
    <main className="tela">
      <Topo titulo="Planos" />
      <div className="pilha" style={{ gap: 16 }}>
        <div className="cartao pilha" style={{ alignItems: 'center', textAlign: 'center', gap: 8 }}>
          <img src="/logo-marca.png" alt="" style={{ width: 72, height: 'auto' }} />
          <h2 style={{ margin: 0 }}>Craque da Vez <span className="selo-pro">PRO</span></h2>
          <p className="muted">Mais lembranças e mais torcida para a temporada do seu craque.</p>
        </div>

        <div className="cartao">
          <table className="planos-tabela">
            <thead><tr><th style={{ textAlign: 'left' }}>O que tem</th><th className="c">Grátis</th><th className="c">Pro</th></tr></thead>
            <tbody>
              {LINHAS.map(([nome, gratis]) => (
                <tr key={nome}>
                  <td>{nome}</td>
                  <td className="c">{gratis ? <span className="sim" aria-label="sim">✓</span> : <span className="nao" aria-label="não">—</span>}</td>
                  <td className="c"><span className="sim" aria-label="sim">✓</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="cartao pilha" style={{ alignItems: 'center', textAlign: 'center', gap: 10 }}>
          <p style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{precoTexto(cfg?.preco_centavos ?? null)} <span className="muted small">/ mês</span></p>
          {cfg?.ligado
            ? <button className="btn btn-primario" onClick={assinar}>Assinar o Pro</button>
            : <a className="btn btn-primario" href={`${CONTATO_WHATSAPP_LINK}?text=${encodeURIComponent('Olá! Quero ativar o Craque da Vez Pro.')}`} target="_blank" rel="noopener noreferrer">Assinar o Pro</a>}
          {aviso && <p className="aviso">{aviso}</p>}
          {!cfg?.ligado && <p className="muted small">Por enquanto a ativação é feita pela nossa equipe: toque no botão e fale com a gente.</p>}
          <p className="muted small">Assinatura feita só pelo adulto responsável. Cancele quando quiser.</p>
        </div>
      </div>
    </main>
  );
}

/* ===================== Trava do Pro ===================== */

/** Mostra o conteúdo só se a família do atleta tiver o Pro. Sem pressão: um aviso calmo e o link para os planos. */
function Trava({ jogadorId, children }: { jogadorId: string; children: React.ReactNode }) {
  const pro = useFamiliaPro(jogadorId);
  if (pro === null) return <p className="muted">Carregando…</p>;
  if (!pro) return <SemPro />;
  return <>{children}</>;
}

function SemPro() {
  return (
    <div className="cartao pilha" style={{ gap: 10, textAlign: 'center', alignItems: 'center' }}>
      <span className="selo-pro">PRO</span>
      <p>Esta parte faz parte do Modo Pro. O plano grátis continua completo para lançar jogos e ver as estatísticas.</p>
      <Link className="btn btn-fantasma btn-pequeno" to="/planos">Ver os planos</Link>
    </div>
  );
}

/** Temporadas em que o atleta tem jogo, mais a atual. */
function useTemporadas(jogadorId: string) {
  const d = useDados();
  return useMemo(() => {
    const ids = new Set(d.participacoes.filter((p) => p.jogador_id === jogadorId).map((p) => p.jogo_id));
    const anos = new Set<number>([temporadaAtual()]);
    for (const g of d.jogos) if (ids.has(g.id)) anos.add(new Date(g.data_hora).getFullYear());
    return [...anos].sort((a, b) => b - a);
  }, [d.participacoes, d.jogos, jogadorId]);
}

function EscolherTemporada({ anos, valor, onChange }: { anos: number[]; valor: number; onChange: (n: number) => void }) {
  return (
    <div className="chips" role="group" aria-label="Temporada">
      {anos.map((a) => <button key={a} className="chip" aria-pressed={a === valor} onClick={() => onChange(a)}>{a}</button>)}
    </div>
  );
}

/* ===================== Card do craque ===================== */

interface RespCard { jogos: number; gols: number; assistencias: number; craque: number; time: string | null; numero: number | null; posicao: string | null; temporada: number }

export function CardDoCraque() {
  const { id = '' } = useParams();
  const d = useDados();
  const j = d.jogadores.find((x) => x.id === id);
  const anos = useTemporadas(id);
  const [temporada, setTemporada] = useState(temporadaAtual());
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  // atleta recortado (sem fundo): feito aqui no celular, a foto não vai para ninguém
  const [recorte, setRecorte] = useState<string | null>(null);
  const [etapa, setEtapa] = useState<string | null>(null);
  // posição do atleta no card: arrastar a prévia move, a barra aumenta/diminui
  const [ajuste, setAjuste] = useState({ x: 0, y: 0, zoom: 1 });
  const [arrasto, setArrasto] = useState<{ x: number; y: number; dx: number; dy: number; k: number } | null>(null);
  // o atleta recortado e aparado, para mostrar enquanto arrasta
  const [fantasma, setFantasma] = useState<{ url: string; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!recorte) { setFantasma(null); return; }
    let vivo = true, url = '';
    (async () => {
      const i = new Image(); i.src = recorte; await i.decode();
      const c = aparar(i);
      const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
      if (!b || !vivo) return;
      url = URL.createObjectURL(b);
      setFantasma({ url, w: c.width, h: c.height });
    })().catch(() => {});
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [recorte]);
  async function recortar(f: Blob) {
    setErro(null); setEtapa('Preparando…');
    try {
      const { recortarPessoa } = await import('../lib/recorte');
      const r = await recortarPessoa(f, (fase, pct) => setEtapa(fase === 'baixando' ? `Baixando a ferramenta de recorte${pct ? ` (${pct}%)` : ''}…` : 'Recortando o atleta…'));
      setRecorte((antes) => { if (antes) URL.revokeObjectURL(antes); return URL.createObjectURL(r); });
      setAjuste({ x: 0, y: 0, zoom: 1 });
    } catch (e) { setErro(mensagemDeErro(e)); }
    finally { setEtapa(null); }
  }
  useEffect(() => () => { import('../lib/recorte').then((m) => m.limparRecorte()).catch(() => {}); }, []);
  const [erro, setErro] = useState<string | null>(null);
  const familia = !!d.papeis[id];
  const pro = useFamiliaPro(id);
  const chaveModelo = `craque:card-modelo:${id}`;
  const [modelo, setModelo] = useState(() => { try { return localStorage.getItem(chaveModelo) ?? 'fogo'; } catch { return 'fogo'; } });
  const escolherModelo = (m: string) => { setModelo(m); try { localStorage.setItem(chaveModelo, m); } catch { /* sem armazenamento */ } };

  // times do atleta na temporada (o com mais jogos primeiro); o card usa o time escolhido
  const [timeEsc, setTimeEsc] = useState<string | null>(null);
  const timesCard = useMemo(() => {
    const jogosPorId = new Map(d.jogos.map((x) => [x.id, x]));
    const ids = new Set(d.vinculos.filter((v) => v.jogador_id === id && v.status === 'ativo').map((v) => v.time_id));
    const est = new Map<string, { jogos: number; gols: number; assistencias: number; craque: number }>();
    for (const p of d.participacoes) {
      if (p.jogador_id !== id) continue;
      const jg = jogosPorId.get(p.jogo_id);
      if (!jg || !contaNasEstatisticas(jg) || Number(jg.data_hora.slice(0, 4)) !== temporada) continue;
      ids.add(jg.time_id);
      const e = est.get(jg.time_id) ?? { jogos: 0, gols: 0, assistencias: 0, craque: 0 };
      e.jogos++; e.gols += golsDoJogador(jg, p); e.assistencias += p.assistencias; if (p.craque_do_jogo) e.craque++;
      est.set(jg.time_id, e);
    }
    return [...ids].flatMap((tid) => {
      const t = d.times.find((x) => x.id === tid);
      return t ? [{ t, est: est.get(tid) ?? { jogos: 0, gols: 0, assistencias: 0, craque: 0 } }] : [];
    }).sort((a, b) => b.est.jogos - a.est.jogos);
  }, [d.jogos, d.vinculos, d.participacoes, d.times, id, temporada]);
  const timeCard = timesCard.find((x) => x.t.id === timeEsc) ?? timesCard[0] ?? null;

  useEffect(() => {
    if (!j || !pro) return;
    let vivo = true;
    (async () => {
      setErro(null);
      const { data, error } = await supabase.rpc('card_do_craque', { p_jogador: id, p_temporada: temporada });
      if (error) { if (vivo) setErro(ehErroPro(error) ? null : mensagemDeErro(error)); return; }
      const r = data as RespCard;
      const tc = timeCard;
      const vinc = tc ? d.vinculos.find((v) => v.jogador_id === id && v.time_id === tc.t.id) : undefined;
      const e = tc?.est ?? r;
      const blob = await gerarCard({
        apelido: j.apelido || j.nome.split(' ')[0],
        numero: tc ? vinc?.numero_camisa ?? null : r.numero, posicao: tc ? vinc?.posicao ?? null : r.posicao, time: tc?.t.nome ?? r.time,
        categoria: vinc?.categoria ?? categoriaNatural(j.data_nascimento, temporada),
        temporada, jogos: e.jogos, gols: e.gols, assistencias: e.assistencias, craque: e.craque,
        fotoUrl: familia ? j.foto_link : null,
        recorteUrl: familia ? recorte : null,
        ajuste,
        modelo, corTime: tc?.t.cor ?? null,
        escudoUrl: tc?.t.escudo_url ?? null,
      });
      if (vivo) setImg((antes) => { if (antes) URL.revokeObjectURL(antes.url); return { url: URL.createObjectURL(blob), blob }; });
    })().catch((e) => vivo && setErro(mensagemDeErro(e)));
    return () => { vivo = false; };
  }, [id, j, temporada, familia, pro, d.vinculos, timeCard, modelo, recorte, ajuste]);

  const nomeArq = `card-${(j?.apelido ?? 'craque').toLowerCase().replace(/\s+/g, '-')}-${temporada}.png`;
  function salvar() {
    if (!img) return;
    const a = document.createElement('a'); a.href = img.url; a.download = nomeArq; document.body.appendChild(a); a.click(); a.remove();
  }

  return (
    <main className="tela">
      <Topo titulo="Card do craque" />
      {!j ? <p className="muted">Carregando…</p> : (
        <Trava jogadorId={id}>
          <div className="pilha" style={{ gap: 14 }}>
            <EscolherTemporada anos={anos} valor={temporada} onChange={setTemporada} />
            {timesCard.length > 1 && (
              <div className="chips" role="group" aria-label="Time do card" style={{ flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 4 }}>
                {timesCard.map(({ t, est }) => (
                  <button key={t.id} className="chip" aria-pressed={timeCard?.t.id === t.id} onClick={() => setTimeEsc(t.id)} style={{ flexShrink: 0 }}>
                    {t.escudo_url && <img src={t.escudo_url} alt="" style={{ width: 16, height: 16, objectFit: 'contain', marginRight: 6, verticalAlign: -3 }} />}
                    {t.nome} · {est.jogos} {est.jogos === 1 ? 'jogo' : 'jogos'}
                  </button>
                ))}
              </div>
            )}
            <div className="chips" role="group" aria-label="Modelo do card" style={{ flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 4 }}>
              {MODELOS_CARD.map((m) => (
                <button key={m.id} className="chip" aria-pressed={modelo === m.id} onClick={() => escolherModelo(m.id)} style={{ flexShrink: 0 }}>
                  <i aria-hidden="true" style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 4, marginRight: 6, verticalAlign: -2, background: `linear-gradient(135deg, ${m.cor[0]}, ${m.base[1]})`, border: '1px solid var(--border)' }} />
                  {m.nome}
                </button>
              ))}
            </div>
            <Erro msg={erro} />
            {img ? (
              <div className="card-palco" style={{ touchAction: recorte ? 'none' : undefined, cursor: recorte ? 'grab' : undefined }}
                onPointerDown={(e) => { if (!recorte) return; e.currentTarget.setPointerCapture(e.pointerId); setArrasto({ x: e.clientX, y: e.clientY, dx: 0, dy: 0, k: 1080 / e.currentTarget.clientWidth }); }}
                onPointerMove={(e) => { if (arrasto) { e.preventDefault(); setArrasto({ ...arrasto, dx: e.clientX - arrasto.x, dy: e.clientY - arrasto.y }); } }}
                onPointerUp={() => { if (!arrasto) return; const a = arrasto; setArrasto(null); if (Math.abs(a.dx) + Math.abs(a.dy) > 2) setAjuste((v) => ({ ...v, x: v.x + a.dx * a.k, y: v.y + a.dy * a.k })); }}
                onPointerCancel={() => setArrasto(null)}>
                <img src={img.url} alt={`Card de ${j.apelido}`} draggable={false} style={{ opacity: arrasto && fantasma ? 0.6 : 1 }} />
                {arrasto && fantasma && (() => {
                  // o card fica parado; só o atleta acompanha o dedo
                  const c = caixaDoAtleta(fantasma.w, fantasma.h, { ...ajuste, x: ajuste.x + arrasto.dx * arrasto.k, y: ajuste.y + arrasto.dy * arrasto.k });
                  return <img src={fantasma.url} alt="" draggable={false} className="card-fantasma"
                    style={{ left: `${(c.x / 1080) * 100}%`, top: `${(c.y / 1350) * 100}%`, width: `${(c.w / 1080) * 100}%` }} />;
                })()}
              </div>
            ) : <p className="muted">Montando o card…</p>}
            {img && recorte && (
              <div className="pilha" style={{ gap: 6 }}>
                <p className="muted small" style={{ textAlign: 'center' }}>Arraste o card para mudar a posição do atleta. Use a barra para aumentar ou diminuir.</p>
                <label className="linha small" style={{ gap: 10 }}>
                  <span>Tamanho</span>
                  <input type="range" className="cresce" min={0.5} max={1.8} step={0.05} value={ajuste.zoom} aria-label="Tamanho do atleta"
                    onChange={(e) => setAjuste((v) => ({ ...v, zoom: Number(e.target.value) }))} />
                </label>
                <button className="btn btn-fantasma btn-pequeno" style={{ alignSelf: 'center' }} onClick={() => setAjuste({ x: 0, y: 0, zoom: 1 })}>Voltar à posição inicial</button>
              </div>
            )}
            <button className="btn btn-primario" disabled={!img} onClick={() => img && compartilharImagem(img.blob, nomeArq, `Card do craque ${j.apelido} · ${temporada}`)}>Compartilhar com a família</button>
            <button className="btn btn-fantasma" disabled={!img} onClick={salvar}>Salvar imagem</button>
            {familia && (
              <div className="pilha" style={{ gap: 6 }}>
                <EscolherImagem id="card-recorte" className="btn btn-fantasma" desativado={!!etapa} onArquivo={recortar}>
                  {etapa ?? (recorte ? '✂️ Trocar a foto recortada' : '✂️ Usar foto de corpo inteiro (recorta o atleta)')}
                </EscolherImagem>
                <p className="muted small">O app tira o fundo da foto e deixa só o atleta. Tudo é feito aqui no seu celular: a foto não é enviada para ninguém.</p>
              </div>
            )}
            {!familia && <p className="muted small">A foto aparece só para a família. Aqui vai uma silhueta com o número.</p>}
          </div>
        </Trava>
      )}
    </main>
  );
}

/* ===================== Estatísticas avançadas ===================== */

interface RespEst {
  jogos: number; gols: number; assistencias: number; gols_por_jogo: number; sequencia: number; acima: number;
  gols_por_mes: number[]; tipos: Record<string, number>;
  anterior: { jogos: number; gols: number; assistencias: number; gols_por_jogo: number } | null;
  extras: { jogos: number; gols: number };
}
const MESES = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function EstatisticasPro() {
  const { id = '' } = useParams();
  const d = useDados();
  const j = d.jogadores.find((x) => x.id === id);
  const anos = useTemporadas(id);
  const [temporada, setTemporada] = useState(temporadaAtual());
  const [time, setTime] = useState<string>('');
  const [e, setE] = useState<RespEst | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pro = useFamiliaPro(id);
  const times = d.times.filter((t) => d.vinculos.some((v) => v.jogador_id === id && v.time_id === t.id));

  useEffect(() => {
    if (!pro) return;
    let vivo = true;
    supabase.rpc('estatisticas_avancadas', { p_jogador: id, p_temporada: temporada, p_time: time || null }).then(({ data, error }) => {
      if (!vivo) return;
      if (error) { setErro(ehErroPro(error) ? null : mensagemDeErro(error)); return; }
      setErro(null); setE(data as RespEst);
    });
    return () => { vivo = false; };
  }, [id, temporada, time, pro]);

  const maxMes = e ? Math.max(...e.gols_por_mes, 0) : 0;
  const tipos = e ? Object.entries(e.tipos).sort((a, b) => b[1] - a[1]) : [];
  const maxTipo = Math.max(1, ...tipos.map(([, n]) => n));
  const dif = (a: number, b: number) => (a > b ? `+${+(a - b).toFixed(2)}` : a < b ? `${+(a - b).toFixed(2)}` : '=');

  return (
    <main className="tela">
      <Topo titulo="Estatísticas avançadas" />
      {!j ? <p className="muted">Carregando…</p> : (
        <Trava jogadorId={id}>
          <div className="pilha" style={{ gap: 14 }}>
            <EscolherTemporada anos={anos} valor={temporada} onChange={setTemporada} />
            {times.length > 1 && (
              <div className="chips" role="group" aria-label="Time">
                <button className="chip" aria-pressed={!time} onClick={() => setTime('')}>Todos os times</button>
                {times.map((t) => <button key={t.id} className="chip" aria-pressed={time === t.id} onClick={() => setTime(t.id)}>{t.nome}</button>)}
              </div>
            )}
            <Erro msg={erro} />
            {!e ? <p className="muted">Carregando…</p> : (
              <>
                <div className="numeros">
                  <div className="numero"><b>{e.gols_por_jogo.toLocaleString('pt-BR')}</b><span>gols por jogo</span></div>
                  <div className="numero"><b>{e.sequencia}</b><span>jogos seguidos marcando</span></div>
                  <div className="numero"><b>{e.acima}</b><span>jogos acima da categoria</span></div>
                </div>

                <div className="cartao pilha" style={{ gap: 10 }}>
                  <h3 style={{ margin: 0 }}>Gols por mês</h3>
                  <div className="barras-mes" aria-label="Gols por mês">
                    {e.gols_por_mes.map((n, i) => (
                      <div key={i}>
                        {n > 0 && <b>{n}</b>}
                        <i className={n > 0 && n === maxMes ? 'topo' : ''} style={{ height: maxMes ? `${(n / maxMes) * 100}%` : 0 }} />
                        <span>{MESES[i]}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="cartao pilha" style={{ gap: 8 }}>
                  <h3 style={{ margin: 0 }}>Como saíram os gols</h3>
                  {!tipos.length ? <p className="muted small">Nenhum gol nesta temporada ainda.</p> : tipos.map(([t, n]) => (
                    <div key={t} className="barra-h"><span>{TIPO_GOL[t] ?? t}</span><i style={{ width: `${(n / maxTipo) * 100}%`, opacity: t === 'sem_info' ? 0.35 : 1 }} /><b>{n}</b></div>
                  ))}
                  {tipos.some(([t]) => t === 'sem_info') && <p className="muted small">"Sem detalhe" são gols lançados sem dizer como saíram.</p>}
                </div>

                <div className="cartao pilha" style={{ gap: 8 }}>
                  <h3 style={{ margin: 0 }}>Comparado com {temporada - 1}</h3>
                  {!e.anterior ? <p className="muted small">Sem jogos em {temporada - 1} para comparar.</p> : (
                    <table className="planos-tabela">
                      <thead><tr><th style={{ textAlign: 'left' }}></th><th className="c">{temporada - 1}</th><th className="c">{temporada}</th><th className="c"></th></tr></thead>
                      <tbody>
                        <tr><td>Jogos</td><td className="c">{e.anterior.jogos}</td><td className="c">{e.jogos}</td><td className="c">{dif(e.jogos, e.anterior.jogos)}</td></tr>
                        <tr><td>Gols</td><td className="c">{e.anterior.gols}</td><td className="c">{e.gols}</td><td className="c">{dif(e.gols, e.anterior.gols)}</td></tr>
                        <tr><td>Assistências</td><td className="c">{e.anterior.assistencias}</td><td className="c">{e.assistencias}</td><td className="c">{dif(e.assistencias, e.anterior.assistencias)}</td></tr>
                        <tr><td>Gols por jogo</td><td className="c">{e.anterior.gols_por_jogo}</td><td className="c">{e.gols_por_jogo}</td><td className="c">{dif(e.gols_por_jogo, e.anterior.gols_por_jogo)}</td></tr>
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="cartao pilha" style={{ gap: 4 }}>
                  <h3 style={{ margin: 0 }}>Treinos e peladas</h3>
                  <p className="small">{e.extras.jogos} {e.extras.jogos === 1 ? 'jogo' : 'jogos'} · {e.extras.gols} {e.extras.gols === 1 ? 'gol' : 'gols'}</p>
                  <p className="muted small">Ficam separados: não entram nas estatísticas oficiais.</p>
                </div>
              </>
            )}
          </div>
        </Trava>
      )}
    </main>
  );
}

/* ===================== Conquistas ===================== */

interface Conquista { codigo: string; nome: string; descricao: string; meta: number; atual: number; conquistada_em: string | null }
const ICONE: Record<string, string> = { primeiro_gol: '⚽', gol_cabeca: '🙆', dez_jogos: '🔟', craque_3x: '⭐', cinco_assist: '🎯', acima_categoria: '⬆️', hat_trick: '🎩', temporada_completa: '📅', gol_bicicleta: '🚲', gol_voleio: '💥' };

function falta(c: Conquista) {
  if (c.codigo === 'temporada_completa') return c.atual === 0 ? 'Jogar em fevereiro e em dezembro' : 'Falta jogar em dezembro (ou fevereiro)';
  if (c.codigo === 'hat_trick') return c.atual ? `Melhor jogo: ${c.atual} ${c.atual === 1 ? 'gol' : 'gols'}` : c.descricao;
  if (c.meta > 1) return `${c.atual} de ${c.meta}`;
  return c.descricao;
}

export function Conquistas() {
  const { id = '' } = useParams();
  const d = useDados();
  const j = d.jogadores.find((x) => x.id === id);
  const anos = useTemporadas(id);
  const [temporada, setTemporada] = useState(temporadaAtual());
  const [lista, setLista] = useState<Conquista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pro = useFamiliaPro(id);

  useEffect(() => {
    if (!pro) return;
    let vivo = true;
    supabase.rpc('conquistas_do_atleta', { p_jogador: id, p_temporada: temporada }).then(({ data, error }) => {
      if (!vivo) return;
      if (error) { setErro(ehErroPro(error) ? null : mensagemDeErro(error)); return; }
      setErro(null); setLista((data as { conquistas: Conquista[] }).conquistas.filter((c) => c.conquistada_em || !['gol_bicicleta', 'gol_voleio'].includes(c.codigo)));
    });
    return () => { vivo = false; };
  }, [id, temporada, pro]);

  const feitas = lista?.filter((c) => c.conquistada_em).length ?? 0;
  const total = lista?.length ?? 8;

  return (
    <main className="tela">
      <Topo titulo="Conquistas" />
      {!j ? <p className="muted">Carregando…</p> : (
        <Trava jogadorId={id}>
          <div className="pilha" style={{ gap: 14 }}>
            <EscolherTemporada anos={anos} valor={temporada} onChange={setTemporada} />
            <Erro msg={erro} />
            <div className="pilha" style={{ gap: 6 }}>
              <p className="small"><b>{feitas} de {total}</b> conquistas em {temporada}</p>
              <div className="progresso-ouro"><i style={{ width: `${(feitas / total) * 100}%` }} /></div>
            </div>
            {!lista ? <p className="muted">Carregando…</p> : (
              <div className="medalhas">
                {lista.map((c) => (
                  <div key={c.codigo} className={'medalha' + (c.conquistada_em ? '' : ' falta')}>
                    <span className="disco" aria-hidden="true">{ICONE[c.codigo] ?? '🏅'}</span>
                    <b>{c.nome}</b>
                    <small>{c.conquistada_em ? `Conquistada em ${dataCurta(c.conquistada_em)}` : falta(c)}</small>
                  </div>
                ))}
              </div>
            )}
            <p className="muted small" style={{ textAlign: 'center' }}>Conquistas são para comemorar, nunca para cobrar.</p>
          </div>
        </Trava>
      )}
    </main>
  );
}

/* ===================== Diário do atleta ===================== */

type Sentimento = 'muito_bem' | 'bem' | 'normal' | 'cansado';
const SENTIMENTOS: [Sentimento, string][] = [['muito_bem', '😄 Muito bem'], ['bem', '🙂 Bem'], ['normal', '😐 Normal'], ['cansado', '😮‍💨 Cansado']];
interface Entrada { jogo_id: string; jogador_id: string; sentimento: Sentimento | null; sensacao: string | null; aprendizado: string | null; momento: string | null; melhorar: string | null }
const TIPO_TXT: Record<string, string> = { amistoso: 'Amistoso', treino: 'Treino', pelada: 'Pelada', campeonato: 'Campeonato' };

function CartaoDoJogo({ jogoId, jogadorId }: { jogoId: string; jogadorId: string }) {
  const d = useDados();
  const g = d.jogos.find((x) => x.id === jogoId);
  if (!g) return null;
  const part = d.participacoes.find((p) => p.jogo_id === jogoId && p.jogador_id === jogadorId);
  const time = d.times.find((t) => t.id === g.time_id);
  const gols = part ? golsDoJogador(g, part) : 0;
  return (
    <div className="dj-jogo">
      <p className="dj-info">{dataCurta(g.data_hora)} · {TIPO_TXT[g.tipo] ?? g.tipo}</p>
      <div className="dj-placar">
        <span className="dj-lado"><Escudo nome={time?.nome ?? ''} url={time?.escudo_url} cor={time?.cor} tamanho={40} /><small>{time?.nome}</small></span>
        <b className="dj-num">{g.gols_pro} <i>×</i> {g.gols_contra}</b>
        <span className="dj-lado"><Escudo nome={g.adversario} url={escudoDoAdversario(d, g.adversario)} tamanho={40} /><small>{g.adversario}</small></span>
      </div>
      <div className="dj-selos">
        <span className={`etiqueta-vde ${g.resultado}`}>{{ V: 'Vitória', E: 'Empate', D: 'Derrota' }[g.resultado]}</span>
        {part && <span className="dj-selo">⚽ {gols} gol{gols === 1 ? '' : 's'}</span>}
        {part && <span className="dj-selo">👟 {part.assistencias} assist.</span>}
      </div>
    </div>
  );
}

export function DiarioJogo() {
  const { jogoId = '', jogadorId = '' } = useParams();
  const nav = useNavigate();
  const d = useDados();
  const j = d.jogadores.find((x) => x.id === jogadorId);
  const podeEscrever = d.papeis[jogadorId] === 'titular' || d.papeis[jogadorId] === 'responsavel';
  const [ent, setEnt] = useState<Entrada>({ jogo_id: jogoId, jogador_id: jogadorId, sentimento: null, sensacao: '', aprendizado: '', momento: '', melhorar: '' });
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const pro = useFamiliaPro(jogadorId);

  useEffect(() => {
    if (!pro) return;
    supabase.from('diario').select('jogo_id, jogador_id, sentimento, sensacao, aprendizado, momento, melhorar').eq('jogo_id', jogoId).eq('jogador_id', jogadorId).maybeSingle()
      .then(({ data }) => { if (data) setEnt({ ...(data as Entrada), sensacao: data.sensacao ?? '', aprendizado: data.aprendizado ?? '', momento: data.momento ?? '', melhorar: data.melhorar ?? '' }); });
  }, [jogoId, jogadorId, pro]);

  async function salvar() {
    setSalvando(true); setErro(null); setOk(false);
    const { error } = await supabase.from('diario').upsert({
      jogo_id: jogoId, jogador_id: jogadorId, sentimento: ent.sentimento, sensacao: ent.sensacao?.trim() || null,
      aprendizado: ent.aprendizado?.trim() || null, momento: ent.momento?.trim() || null, melhorar: ent.melhorar?.trim() || null, atualizado_em: new Date().toISOString(),
    }, { onConflict: 'jogo_id,jogador_id' });
    setSalvando(false);
    if (error) return setErro(ehErroPro(error) ? 'Esta parte faz parte do Modo Pro.' : mensagemDeErro(error));
    setOk(true);
    setTimeout(() => nav(`/jogador/${jogadorId}/diario`), 600);
  }

  return (
    <main className="tela">
      <Topo titulo={`Diário${j ? ` de ${j.apelido}` : ''}`} />
      <Trava jogadorId={jogadorId}>
        <div className="pilha" style={{ gap: 14 }}>
          <div className="cartao"><CartaoDoJogo jogoId={jogoId} jogadorId={jogadorId} /></div>
          <PerguntasBemEstar jogoId={jogoId} jogadorId={jogadorId} adulto={!!j && idadeEmAnos(j.data_nascimento) >= 18} podeEscrever={podeEscrever} />
          <h2 className="lj-titulo">📔 Meu diário do jogo</h2>
          <section className="cartao pilha dj-bloco">
            <b><span aria-hidden="true">💭</span> Como me senti?</b>
            <div className="chips" role="group" aria-label="Como me senti">
              {SENTIMENTOS.map(([v, t]) => <button key={v} className="chip" disabled={!podeEscrever} aria-pressed={ent.sentimento === v} onClick={() => setEnt({ ...ent, sentimento: v })}>{t}</button>)}
            </div>
          </section>
          <label className="cartao pilha dj-bloco">
            <b><span aria-hidden="true">⚽</span> O que aconteceu na partida?</b>
            <textarea rows={4} maxLength={1000} disabled={!podeEscrever} value={ent.sensacao ?? ''} onChange={(e) => setEnt({ ...ent, sensacao: e.target.value })}
              placeholder="Conte do seu jeito: o frio na barriga antes de começar, a alegria do gol, a vontade de virar o jogo…" />
          </label>
          <label className="cartao pilha dj-bloco">
            <b><span aria-hidden="true">⭐</span> Meu melhor momento</b>
            <input maxLength={200} disabled={!podeEscrever} value={ent.momento ?? ''} onChange={(e) => setEnt({ ...ent, momento: e.target.value })} placeholder="Ex.: o drible antes do gol" />
          </label>
          <label className="cartao pilha dj-bloco">
            <b><span aria-hidden="true">📘</span> O que aprendi hoje?</b>
            <textarea rows={3} maxLength={1000} disabled={!podeEscrever} value={ent.aprendizado ?? ''} onChange={(e) => setEnt({ ...ent, aprendizado: e.target.value })} />
          </label>
          <label className="cartao pilha dj-bloco">
            <b><span aria-hidden="true">🎯</span> O que posso melhorar?</b>
            <textarea rows={3} maxLength={1000} disabled={!podeEscrever} value={ent.melhorar ?? ''} onChange={(e) => setEnt({ ...ent, melhorar: e.target.value })} placeholder="Ex.: chutar mais com a perna esquerda" />
          </label>
          <p className="aviso">🔒 Só a família lê o diário.</p>
          <Erro msg={erro} />
          {ok && <p className="small">Salvo no diário ✓</p>}
          {podeEscrever
            ? <button className="btn btn-primario" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar no diário'}</button>
            : <p className="muted small">A torcida lê o diário, mas só os responsáveis escrevem.</p>}
        </div>
      </Trava>
    </main>
  );
}

export function DiarioLista() {
  const { id = '' } = useParams();
  const d = useDados();
  const j = d.jogadores.find((x) => x.id === id);
  const [entradas, setEntradas] = useState<Entrada[] | null>(null);
  const pro = useFamiliaPro(id);
  const podeEscrever = d.papeis[id] === 'titular' || d.papeis[id] === 'responsavel';

  useEffect(() => {
    if (!pro) return;
    supabase.from('diario').select('jogo_id, jogador_id, sentimento, sensacao, aprendizado, momento, melhorar').eq('jogador_id', id)
      .then(({ data }) => setEntradas((data ?? []) as Entrada[]));
  }, [id, pro]);

  const jogos = useMemo(() => {
    const ids = new Set(d.participacoes.filter((p) => p.jogador_id === id).map((p) => p.jogo_id));
    return d.jogos.filter((g) => ids.has(g.id) && new Date(g.data_hora) <= new Date() && !g.substituido_por);
  }, [d.jogos, d.participacoes, id]);
  const porJogo = new Map((entradas ?? []).map((e) => [e.jogo_id, e]));
  const SENT = Object.fromEntries(SENTIMENTOS);

  return (
    <main className="tela">
      <Topo titulo={`Diário${j ? ` de ${j.apelido}` : ''}`} />
      <Trava jogadorId={id}>
        <div className="pilha" style={{ gap: 10 }}>
          <p className="aviso">🔒 Só a família lê o diário.</p>
          {!entradas ? <p className="muted">Carregando…</p> : !jogos.length ? <p className="muted">Nenhum jogo ainda.</p> : jogos.map((g) => {
            const e = porJogo.get(g.id);
            if (!e && !podeEscrever) return null;
            return (
              <Link key={g.id} to={`/jogo/${g.id}/diario/${id}`} className="cartao pilha" style={{ gap: 6, color: 'inherit', textDecoration: 'none' }}>
                <CartaoDoJogo jogoId={g.id} jogadorId={id} />
                {e ? (
                  <>
                    {e.sentimento && <p className="small">{SENT[e.sentimento]}</p>}
                    {e.sensacao && <p className="small"><b>Na partida:</b> {e.sensacao}</p>}
                    {e.momento && <p className="small"><b>Momento:</b> {e.momento}</p>}
                    {e.aprendizado && <p className="small muted">{e.aprendizado}</p>}
                    {e.melhorar && <p className="small"><b>Melhorar:</b> {e.melhorar}</p>}
                  </>
                ) : <p className="muted small">Escrever no diário →</p>}
              </Link>
            );
          })}
        </div>
      </Trava>
    </main>
  );
}
