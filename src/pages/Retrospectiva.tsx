import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { Erro, Topo } from '../components/Comuns';
import { Ic } from '../components/Icone';
import { podeEditar, useDados } from '../lib/dados';
import { chamar, useElenco } from '../lib/elenco';
import { mensagemDeErro } from '../lib/supabase';
import { desenharPagina, gerarPaginas, montarPdf, paginas, type Foto, type Retro, type Slot } from '../lib/retrospectiva';
import { retroDoAtleta, retroDoTime, type Escolha, type Momento } from '../lib/retrospectivaDados';

type Base = Omit<Retro, 'fotos'>;
const NOME_PAGINA: Record<Slot, string> = {
  capa: 'Capa', capa2: 'Capa (2ª foto)', numeros: 'Números', competicoes: 'Competições', conquistas: 'Conquistas',
  lista: 'Gols / melhores jogos', momentos: 'Melhores momentos', construimos: 'Balanço', fim: 'Encerramento',
};

/** Compartilha vários arquivos (WhatsApp etc.) ou baixa um por um. */
async function compartilhar(arquivos: File[], texto: string) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: arquivos })) { await navigator.share({ files: arquivos, text: texto }); return; }
  for (const f of arquivos) {
    const url = URL.createObjectURL(f); const a = document.createElement('a'); a.href = url; a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

/**
 * Retrospectiva da temporada, igual a uma apresentação de fim de ano.
 * Técnico: /times/:id/retrospectiva (números do time). Atleta: /jogador/:id/retrospectiva (números dele).
 * Antes de gerar, o app pede as fotos e recorta o fundo no próprio celular; nada é enviado.
 */
export function Retrospectiva({ modo }: { modo: 'time' | 'atleta' }) {
  const { id } = useParams();
  const d = useDados();
  const time = modo === 'time' ? d.times.find((t) => t.id === id) : undefined;
  const jogador = modo === 'atleta' ? d.jogadores.find((j) => j.id === id) : undefined;
  const [elenco] = useElenco(time && time.dono_id === d.meuId ? time.id : undefined);

  // anos com jogos
  const anos = useMemo(() => {
    const js = modo === 'time' ? d.jogos.filter((j) => j.time_id === id)
      : d.jogos.filter((j) => d.participacoes.some((p) => p.jogo_id === j.id && p.jogador_id === id));
    const s = new Set(js.filter((j) => new Date(j.data_hora) <= new Date()).map((j) => new Date(j.data_hora).getFullYear()));
    s.add(new Date().getFullYear());
    return [...s].sort((a, b) => b - a);
  }, [d.jogos, d.participacoes, id, modo]);
  const categorias = useMemo(() => [...new Set(d.jogos.filter((j) => j.time_id === id).map((j) => j.categoria).filter(Boolean))].sort(), [d.jogos, id]);
  const [busca] = useSearchParams();
  const anoInicial = Number(busca.get('ano')) || new Date().getFullYear();
  const [esc, setEsc] = useState<Escolha>({ ano: anoInicial, categoria: null, soCampeonatos: false });
  // momentos do diário marcados um por um na Minha temporada (valem só para o ano em que foram escolhidos)
  const momentosEscolhidos = ((useLocation().state as { momentos?: Momento[] } | null)?.momentos ?? []);
  const momentos = esc.ano === anoInicial ? momentosEscolhidos : [];
  useEffect(() => { if (categorias.length === 1 && esc.categoria === null) setEsc((e) => ({ ...e, categoria: categorias[0] })); }, [categorias, esc.categoria]);

  const nomeDoAtleta = (jid: string) => {
    const e = elenco?.find((a) => a.jogador_id === jid); if (e) return chamar(e);
    const j = d.jogadores.find((x) => x.id === jid); if (!j) return 'Atleta';
    if (j.apelido?.trim()) return j.apelido.trim();
    const p = j.nome.trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0];
  };
  const calculado: Base | null = useMemo(() => (time ? retroDoTime(d, time, esc, nomeDoAtleta) : jogador ? retroDoAtleta(d, jogador.id, esc.ano, momentos) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d, time, jogador, esc, elenco, JSON.stringify(momentos)]);

  // textos que a pessoa pode mudar
  const [textos, setTextos] = useState<{ l1: string; l2: string; itens: { titulo: string; texto: string }[]; fim: [string, string, string]; obrigado: string } | null>(null);
  useEffect(() => {
    if (!calculado) return;
    setTextos((t) => t ?? { l1: calculado.capa.linha1, l2: calculado.capa.linha2, itens: calculado.construimos.itens, fim: calculado.fim.linhas, obrigado: calculado.fim.obrigado });
  }, [calculado]);

  // fotos (ficam só na memória do celular)
  const [fotos, setFotos] = useState<Partial<Record<Slot, Foto>>>({});
  const [recortar, setRecortar] = useState(true);
  const [etapa, setEtapa] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const usouRecorte = useRef(false);
  const urls = useRef<string[]>([]);
  useEffect(() => () => {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    if (usouRecorte.current) import('../lib/recorte').then((m) => m.limparRecorte()).catch(() => {});
  }, []);

  // cores da arte: as do time (padrão), as de outro time do atleta, as do app ou uma cor escolhida
  const opcoesCor = useMemo(() => {
    const ids = time ? [time.id] : [...new Set(d.vinculos.filter((v) => v.jogador_id === id && v.status === 'ativo').map((v) => v.time_id))];
    const doTime = ids.map((tid) => d.times.find((t) => t.id === tid)).filter((t): t is NonNullable<typeof t> => !!t && !!t.cor)
      .map((t) => ({ chave: t.id, rotulo: t.nome, cor: t.cor!, escudo: t.escudo_url }));
    return [...doTime, { chave: 'app', rotulo: 'Craque da Vez', cor: '#E8000B', escudo: undefined as string | null | undefined }];
  }, [d.vinculos, d.times, id, time]);
  const [corEsc, setCorEsc] = useState<{ chave: string; cor: string } | null>(null);
  const corAtiva = corEsc ?? (calculado?.cor ? { chave: opcoesCor.find((o) => o.cor === calculado.cor)?.chave ?? 'livre', cor: calculado.cor } : { chave: 'app', cor: '#E8000B' });
  const escudoDaCor = opcoesCor.find((o) => o.chave === corAtiva.chave && o.chave !== 'app')?.escudo;
  const timeDaCor = corEsc ? opcoesCor.find((o) => o.chave === corAtiva.chave && o.chave !== 'app')?.rotulo : undefined;

  const r: Retro | null = calculado && textos ? {
    ...calculado, fotos, cor: corAtiva.cor, escudo: escudoDaCor ?? calculado.escudo,
    // no modo atleta, as cores de um time trazem junto o nome dele no topo das páginas
    ...(jogador && timeDaCor ? { time: timeDaCor, cabecalho: `${calculado.cabecalho.split(' • ')[0]} • ${timeDaCor}` } : {}),
    capa: { ...calculado.capa, linha1: textos.l1, linha2: textos.l2 },
    construimos: { ...calculado.construimos, itens: textos.itens },
    fim: { ...calculado.fim, linhas: textos.fim, obrigado: textos.obrigado },
  } : null;
  const lista = r ? paginas(r) : [];
  const vagas: Slot[] = lista.flatMap((s) => (s === 'capa' ? ['capa', 'capa2'] : [s])) as Slot[];

  async function prepararFoto(f: Blob): Promise<Foto> {
    if (recortar) {
      try {
        const { recortarPessoa } = await import('../lib/recorte');
        usouRecorte.current = true;
        const b = await recortarPessoa(f, (fase, pct) => setEtapa(fase === 'baixando' ? `Baixando a ferramenta de recorte${pct ? ` (${pct}%)` : ''}…` : 'Recortando o atleta…'));
        const u = URL.createObjectURL(b); urls.current.push(u); return { src: u, recortada: true };
      } catch { /* sem recorte: usa a foto inteira num quadro */ }
    }
    const u = URL.createObjectURL(f); urls.current.push(u); return { src: u, recortada: false };
  }
  async function escolher(arquivos: FileList | Blob[] | null, slot?: Slot) {
    if (!arquivos?.length) return;
    setErro(null);
    const livres = slot ? [slot] : vagas.filter((s) => !fotos[s]);
    const alvo = livres.length ? livres : vagas;
    const fs = Array.from(arquivos).slice(0, alvo.length);
    try {
      for (const [i, f] of fs.entries()) {
        setEtapa(`Preparando foto ${i + 1} de ${fs.length}…`);
        const foto = await prepararFoto(f);
        setFotos((atual) => ({ ...atual, [alvo[i]]: foto }));
      }
    } catch (e) { setErro(mensagemDeErro(e)); }
    setEtapa(null);
  }
  async function usarFotoDoPerfil() {
    if (!jogador?.foto_link) return;
    try { setEtapa('Abrindo a foto do perfil…'); const b = await (await fetch(jogador.foto_link)).blob(); await escolher([b]); }
    catch (e) { setErro(mensagemDeErro(e)); setEtapa(null); }
  }

  // prévia: desenha as páginas pequenas sempre que algo muda
  const [previas, setPrevias] = useState<string[]>([]);
  const chave = JSON.stringify([r && { ...r, fotos: Object.fromEntries(Object.entries(r.fotos).map(([k, v]) => [k, v?.src])) }]);
  useEffect(() => {
    if (!r) return;
    let vivo = true;
    const t = setTimeout(async () => {
      const out: string[] = [];
      for (const [i, s] of (paginas(r) as Exclude<Slot, 'capa2'>[]).entries()) out.push((await desenharPagina(r, s, i + 1, 0.5)).toDataURL('image/jpeg', 0.8));
      if (vivo) setPrevias(out);
    }, 350);
    return () => { vivo = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const nomeArq = (r?.cabecalho ?? 'retrospectiva').normalize('NFD').replace(/[^\w]+/g, '-').replace(/-+/g, '-').toLowerCase();
  async function enviar(tipo: 'pdf' | 'imagens') {
    if (!r) return;
    setErro(null);
    try {
      const jpgs = await gerarPaginas(r, (f, t) => setEtapa(`Montando página ${f} de ${t}…`));
      setEtapa(tipo === 'pdf' ? 'Montando o PDF…' : 'Preparando as imagens…');
      const arquivos = tipo === 'pdf'
        ? [new File([await montarPdf(jpgs)], `retrospectiva-${r.ano}-${nomeArq}.pdf`, { type: 'application/pdf' })]
        : jpgs.map((b, i) => new File([b], `retrospectiva-${r.ano}-${String(i + 1).padStart(2, '0')}.jpg`, { type: 'image/jpeg' }));
      setEtapa(null);
      await compartilhar(arquivos, `🏆 Retrospectiva ${r.ano} · ${r.cabecalho}`);
    } catch (e) { if ((e as Error)?.name !== 'AbortError') setErro(mensagemDeErro(e)); setEtapa(null); }
  }

  if (!time && !jogador) return <main className="pagina"><Topo titulo="Retrospectiva" /><p className="muted">Carregando…</p></main>;
  if (jogador && !podeEditar(d, jogador.id)) return <main className="pagina"><Topo titulo="Minha retrospectiva" /><p className="aviso">A arte da temporada fica só com a família que cuida do atleta.</p></main>;
  const nFotos = vagas.filter((s) => fotos[s]).length;

  return (
    <main className="pagina pilha retro">
      <Topo titulo={modo === 'time' ? 'Retrospectiva da temporada' : 'Minha retrospectiva'} />

      <section className="cartao pilha" style={{ gap: 10 }}>
        <p className="selo">1. Temporada</p>
        <div className="chips">
          {anos.map((a) => <button key={a} type="button" className="chip" aria-pressed={esc.ano === a} onClick={() => setEsc({ ...esc, ano: a })}>{a}</button>)}
        </div>
        {modo === 'time' && categorias.length > 1 && (
          <div className="chips">
            <button type="button" className="chip" aria-pressed={!esc.categoria} onClick={() => setEsc({ ...esc, categoria: null })}>Todas</button>
            {categorias.map((c) => <button key={c} type="button" className="chip" aria-pressed={esc.categoria === c} onClick={() => setEsc({ ...esc, categoria: c })}>{c}</button>)}
          </div>
        )}
        {modo === 'time' && (
          <label className="aceite"><input type="checkbox" checked={esc.soCampeonatos} onChange={(e) => setEsc({ ...esc, soCampeonatos: e.target.checked })} /><span>Só jogos de campeonato (sem amistosos)</span></label>
        )}
        {calculado && <p className="muted small">{calculado.numeros.grandes.map(([v, l]) => `${v} ${l.toLowerCase()}`).join(' · ')}</p>}
      </section>

      <section className="cartao pilha" style={{ gap: 10 }}>
        <p className="selo">2. Cores da arte</p>
        <div className="chips">
          {opcoesCor.map((o) => (
            <button key={o.chave} type="button" className="chip" aria-pressed={corAtiva.chave === o.chave} onClick={() => setCorEsc({ chave: o.chave, cor: o.cor })}>
              <span className="retro-cor" style={{ background: o.cor }} aria-hidden /> {o.rotulo}
            </button>
          ))}
          <label className="chip" aria-pressed={corAtiva.chave === 'livre'} style={{ cursor: 'pointer' }}>
            <span className="retro-cor" style={{ background: corAtiva.chave === 'livre' ? corAtiva.cor : 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }} aria-hidden /> Outra cor
            <input type="color" value={corAtiva.cor} onChange={(e) => setCorEsc({ chave: 'livre', cor: e.target.value })} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
          </label>
        </div>
      </section>

      <section className="cartao pilha" style={{ gap: 10 }}>
        <p className="selo">3. Fotos {modo === 'time' ? 'dos atletas' : 'suas'}</p>
        <div className="aviso small">
          📸 {modo === 'time'
            ? <>Antes de gerar, escolha as fotos dos atletas: <b>uma por página</b>, de preferência <b>em pé, de uniforme e de corpo inteiro</b>, com fundo simples.</>
            : <>Escolha <b>algumas fotos suas</b> (até {vagas.length}): de uniforme, comemorando, com troféu ou medalha. Fica mais bonito de corpo inteiro.</>}
          {' '}O app tira o fundo aqui no celular. <b>As fotos não são enviadas para lugar nenhum.</b>
        </div>
        <div className="linha" style={{ flexWrap: 'wrap', gap: 8 }}>
          <label className="btn btn-primario" style={{ cursor: 'pointer' }}>
            <Ic n="imagem" /> Escolher fotos
            <input type="file" accept="image/*" multiple hidden onChange={(e) => { escolher(e.target.files); e.target.value = ''; }} />
          </label>
          {modo === 'atleta' && jogador?.foto_link && <button type="button" className="btn btn-fantasma" onClick={usarFotoDoPerfil}>Usar a foto do perfil</button>}
        </div>
        <label className="aceite"><input type="checkbox" checked={recortar} onChange={(e) => setRecortar(e.target.checked)} /><span>Tirar o fundo das fotos (recorte)</span></label>
        <ul className="retro-vagas">
          {vagas.map((s) => (
            <li key={s}>
              {fotos[s] ? <img src={fotos[s]!.src} alt="" /> : <span className="retro-vazia"><Ic n="camera" /></span>}
              <span className="cresce small">{NOME_PAGINA[s]}</span>
              <label className="link small" style={{ cursor: 'pointer' }}>
                {fotos[s] ? 'Trocar' : 'Escolher'}
                <input type="file" accept="image/*" hidden onChange={(e) => { escolher(e.target.files, s); e.target.value = ''; }} />
              </label>
              {fotos[s] && <button type="button" className="link small" onClick={() => setFotos((f) => { const n = { ...f }; delete n[s]; return n; })}>Tirar</button>}
            </li>
          ))}
        </ul>
        <p className="muted small">{nFotos} de {vagas.length} fotos. Página sem foto também fica bonita.</p>
      </section>

      {textos && (
        <details className="cartao pilha" style={{ gap: 8 }}>
          <summary><b>4. Textos</b> <span className="muted small">(opcional: ajuste as frases)</span></summary>
          <label className="campo">Frase da capa (linha branca)<input value={textos.l1} maxLength={30} onChange={(e) => setTextos({ ...textos, l1: e.target.value })} /></label>
          <label className="campo">Frase da capa (linha colorida)<input value={textos.l2} maxLength={30} onChange={(e) => setTextos({ ...textos, l2: e.target.value })} /></label>
          {textos.itens.map((it, i) => (
            <div key={i} className="pilha" style={{ gap: 4 }}>
              <label className="campo">Balanço {i + 1}: título<input value={it.titulo} maxLength={40} onChange={(e) => setTextos({ ...textos, itens: textos.itens.map((x, k) => (k === i ? { ...x, titulo: e.target.value } : x)) })} /></label>
              <label className="campo">Texto<input value={it.texto} maxLength={110} onChange={(e) => setTextos({ ...textos, itens: textos.itens.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)) })} /></label>
            </div>
          ))}
          {textos.fim.map((l, i) => (
            <label key={i} className="campo">Encerramento, linha {i + 1}{i === 2 ? ' (colorida)' : ''}<input value={l} maxLength={32} onChange={(e) => setTextos({ ...textos, fim: textos.fim.map((x, k) => (k === i ? e.target.value : x)) as [string, string, string] })} /></label>
          ))}
          <label className="campo">Agradecimento<input value={textos.obrigado} maxLength={80} onChange={(e) => setTextos({ ...textos, obrigado: e.target.value })} /></label>
        </details>
      )}

      <section className="pilha" style={{ gap: 10 }}>
        <p className="selo">5. Prévia ({lista.length} páginas)</p>
        {previas.length === 0 && <p className="muted small">Montando a prévia…</p>}
        <div className="retro-previas">{previas.map((p, i) => <img key={i} src={p} alt={`Página ${i + 1}`} />)}</div>
      </section>

      <Erro msg={erro} />
      {etapa && <p className="aviso small" role="status">⏳ {etapa}</p>}
      <div className="retro-acoes">
        <button type="button" className="btn btn-primario" disabled={!!etapa || !r} onClick={() => enviar('pdf')}><Ic n="documento" /> Compartilhar PDF</button>
        <button type="button" className="btn btn-fantasma" disabled={!!etapa || !r} onClick={() => enviar('imagens')}><Ic n="whatsapp" /> Enviar como imagens</button>
      </div>
    </main>
  );
}
