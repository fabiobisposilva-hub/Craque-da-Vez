import { useEffect, useState } from 'react';
import { Ic } from './Icone';
import { compartilharImagem } from '../lib/cartaoJogo';
import { linkDoTime } from '../lib/supabase';
import type { Time } from '../lib/tipos';

type TimeConvite = Pick<Time, 'nome' | 'codigo' | 'escudo_url' | 'cor' | 'modalidade'>;

function textoConvite(t: TimeConvite, categoria: string | null) {
  return `⚽ *Convite oficial · ${t.nome}${categoria ? ` · ${categoria}` : ''}*\nToque para entrar no time: ${linkDoTime(t.codigo, categoria)}`;
}

async function enviarConvite(t: TimeConvite, categoria: string | null) {
  const { gerarConvite } = await import('../lib/conviteImagem');
  const blob = await gerarConvite({ time: t.nome, escudo: t.escudo_url, cor: t.cor, categoria, modalidade: t.modalidade, codigo: t.codigo });
  await compartilharImagem(blob, `convite-${t.nome.replace(/\W+/g, '-').toLowerCase()}${categoria ? '-' + categoria.toLowerCase() : ''}.png`, textoConvite(t, categoria));
}

/** Botão rápido (Meus atletas): manda o convite da categoria escolhida. */
export function BotaoConvidar({ time, categoria }: { time: TimeConvite; categoria: string | null }) {
  const [gerando, setGerando] = useState(false);
  return (
    <button type="button" className="btn btn-fantasma btn-pequeno" disabled={gerando} onClick={async () => {
      setGerando(true); try { await enviarConvite(time, categoria); } catch { /* cancelado */ } finally { setGerando(false); }
    }}><Ic n="whatsapp" /> {gerando ? '…' : 'Convidar'}</button>
  );
}

/** Na tela do time: o técnico escolhe a categoria, vê a arte e manda o convite. */
export function ConvidarAtletas({ time, categorias }: { time: TimeConvite; categorias: string[] }) {
  const [cat, setCat] = useState<string | null>(categorias[0] ?? null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { if (!cat && categorias.length) setCat(categorias[0]); }, [categorias.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let vivo = true, url: string | null = null;
    import('../lib/conviteImagem').then(({ gerarConvite }) =>
      gerarConvite({ time: time.nome, escudo: time.escudo_url, cor: time.cor, categoria: cat, modalidade: time.modalidade, codigo: time.codigo }))
      .then((b) => { if (!vivo) return; url = URL.createObjectURL(b); setPrevia(url); }).catch(() => {});
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [cat, time.nome, time.escudo_url, time.cor, time.codigo, time.modalidade]);
  return (
    <div className="pilha convidar" style={{ gap: 10, marginTop: 10 }}>
      {categorias.length > 1 && (
        <>
          <b className="small">Convite para qual categoria?</b>
          <div className="chips">
            {categorias.map((c) => <button key={c} type="button" className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          </div>
        </>
      )}
      {previa && <img src={previa} alt={`Convite do ${time.nome}${cat ? ' ' + cat : ''}`} className="convite-previa" />}
      <div className="grade-2">
        <button type="button" className="btn btn-primario" disabled={gerando} onClick={async () => {
          setGerando(true); try { await enviarConvite(time, cat); } catch { /* cancelado */ } finally { setGerando(false); }
        }}><Ic n="whatsapp" /> {gerando ? 'Preparando…' : `Enviar convite${cat ? ' do ' + cat : ''}`}</button>
        <button type="button" className="btn btn-fantasma" onClick={async () => {
          try { await navigator.clipboard.writeText(linkDoTime(time.codigo, cat)); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* */ }
        }}>{copiado ? 'Link copiado ✓' : 'Copiar link'}</button>
      </div>
    </div>
  );
}
