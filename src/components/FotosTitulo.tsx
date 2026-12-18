import { Ic } from './Icone';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

/** Posição escolhida para a foto: x/y em % (ponto que fica no centro do enquadramento) e zoom (1 = cobre a moldura). */
export type Ajuste = { x: number; y: number; zoom: number };
export const AJUSTE_PADRAO: Ajuste = { x: 50, y: 50, zoom: 1 };

export function lerAjuste(v: unknown): Ajuste {
  const a = (v ?? {}) as Partial<Ajuste>;
  const n = (k: unknown, min: number, max: number, pad: number) => (typeof k === 'number' && isFinite(k) ? Math.min(max, Math.max(min, k)) : pad);
  return { x: n(a.x, 0, 100, 50), y: n(a.y, 0, 100, 50), zoom: n(a.zoom, 1, 3, 1) };
}

/** Estilo de uma <img> que preenche a moldura respeitando o ajuste (funciona em qualquer tamanho de moldura). */
export function estiloAjuste(a: Ajuste): CSSProperties {
  return {
    width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${a.x}% ${a.y}%`,
    transform: a.zoom !== 1 ? `scale(${a.zoom})` : undefined, transformOrigin: `${a.x}% ${a.y}%`,
  };
}

type Lado = 'fundo' | 'atleta';
export type FotoEditavel = { link?: string; ajuste: Ajuste };
export type ResultadoFotos = Record<Lado, { arquivo?: File; tirar?: boolean; ajuste: Ajuste }> & { atletaVaiParaFundo?: boolean };

/**
 * Tela para escolher e posicionar as 2 fotos do título: a do time (fundo do cartão)
 * e a do atleta (miniatura com moldura dourada). Arrastar move, a barra (ou dois dedos) aproxima.
 */
export function EditorFotosTitulo({ titulo, sub, fundo, atleta, onSalvar, onFechar }: {
  titulo: string; sub: string; fundo: FotoEditavel; atleta: FotoEditavel;
  onSalvar: (r: ResultadoFotos) => Promise<void>; onFechar: () => void;
}) {
  const [aba, setAba] = useState<Lado>(fundo.link || !atleta.link ? 'fundo' : 'atleta');
  const [estado, setEstado] = useState<Record<Lado, { link?: string; arquivo?: File; tirar?: boolean; ajuste: Ajuste }>>({
    fundo: { link: fundo.link, ajuste: fundo.ajuste }, atleta: { link: atleta.link, ajuste: atleta.ajuste },
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [moveu, setMoveu] = useState(false);
  const [tam, setTam] = useState<Record<string, { w: number; h: number }>>({});
  const moldura = useRef<HTMLDivElement>(null);
  const toques = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ x: number; y: number; a: Ajuste; dist?: number } | null>(null);
  const criados = useRef<string[]>([]);
  useEffect(() => () => criados.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const atual = estado[aba];
  const mudar = (p: Partial<{ link?: string; arquivo?: File; tirar?: boolean; ajuste: Ajuste }>) =>
    setEstado((s) => ({ ...s, [aba]: { ...s[aba], ...p } }));

  function escolher(f: File) {
    const url = URL.createObjectURL(f); criados.current.push(url);
    mudar({ link: url, arquivo: f, tirar: false, ajuste: AJUSTE_PADRAO });
  }

  // quanto a foto passa da moldura (em px), para o arrasto acompanhar o dedo
  function sobra(a: Ajuste) {
    const el = moldura.current, n = atual.link ? tam[atual.link] : undefined;
    if (!el || !n) return { x: 0, y: 0 };
    const fw = el.clientWidth, fh = el.clientHeight, s = Math.max(fw / n.w, fh / n.h);
    return { x: n.w * s * a.zoom - fw, y: n.h * s * a.zoom - fh };
  }

  const fundoVisivel = estado.fundo.link, atletaVisivel = estado.atleta.link;

  return createPortal(
    <div className="ajustar-foto" role="dialog" aria-modal="true" aria-label="Ajustar fotos do título">
      <div className="cartao pilha ft-editor">
        <div>
          <h3 style={{ margin: 0 }}>Fotos do título</h3>
          <small className="muted">{titulo} · {sub}</small>
        </div>
        <div className="ft-abas" role="tablist">
          {(['fundo', 'atleta'] as const).map((l) => (
            <button key={l} type="button" role="tab" aria-selected={aba === l} onClick={() => setAba(l)}>
              {l === 'fundo' ? 'Foto do time (fundo)' : 'Foto do atleta'}
            </button>
          ))}
        </div>

        <div ref={moldura} className={'ft-moldura ' + (aba === 'fundo' ? 'ft-m-fundo' : 'ft-m-atleta')} style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            if (!atual.link) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const pts = [...toques.current.values()];
            gesto.current = pts.length === 2
              ? { x: 0, y: 0, a: atual.ajuste, dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) }
              : { x: e.clientX, y: e.clientY, a: atual.ajuste };
          }}
          onPointerMove={(e) => {
            const g = gesto.current;
            if (!g || !toques.current.has(e.pointerId)) return;
            e.preventDefault();
            toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const pts = [...toques.current.values()];
            if (g.dist && pts.length === 2) {
              const z = Math.min(3, Math.max(1, g.a.zoom * Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / g.dist));
              mudar({ ajuste: { ...g.a, zoom: z } });
            } else if (!g.dist) {
              const s = sobra(g.a);
              const nx = s.x > 1 ? g.a.x - ((e.clientX - g.x) / s.x) * 100 : g.a.x;
              const ny = s.y > 1 ? g.a.y - ((e.clientY - g.y) / s.y) * 100 : g.a.y;
              mudar({ ajuste: { ...g.a, x: Math.min(100, Math.max(0, nx)), y: Math.min(100, Math.max(0, ny)) } });
            }
          }}
          onPointerUp={(e) => { toques.current.delete(e.pointerId); gesto.current = null; }}
          onPointerCancel={(e) => { toques.current.delete(e.pointerId); gesto.current = null; }}
        >
          {atual.link ? (
            <img src={atual.link} alt="" draggable={false} style={estiloAjuste(atual.ajuste)}
              onLoad={(e) => { const i = e.currentTarget; const l = atual.link!; setTam((t) => ({ ...t, [l]: { w: i.naturalWidth, h: i.naturalHeight } })); }} />
          ) : (
            <label className="ft-vazio">
              <Ic n="camera" t={28} />
              <span>{aba === 'fundo' ? 'Escolha uma foto do time' : 'Escolha uma foto do atleta com a conquista'}</span>
              <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolher(f); }} />
            </label>
          )}
          {aba === 'fundo' && atual.link && <>
            <div className="ft-grade" aria-hidden="true" />
            <div className="ft-guia" aria-hidden="true"><span>{titulo}</span></div>
            {atletaVisivel && <div className="ft-lugar-mini" aria-hidden="true" />}
          </>}
          {aba === 'atleta' && atual.link && <div className="ft-grade" aria-hidden="true" />}
        </div>

        {atual.link && (
          <>
            <label className="linha small" style={{ width: '100%', gap: 8 }}>
              <Ic n="menos" />
              <input type="range" min={1} max={3} step={0.01} value={atual.ajuste.zoom} aria-label="Aproximar"
                onChange={(e) => mudar({ ajuste: { ...atual.ajuste, zoom: Number(e.target.value) } })}
                style={{ minHeight: 0, padding: 0, border: 0, background: 'none', flex: 1 }} />
              <Ic n="mais" />
            </label>
            <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
              Arraste a foto para posicionar. {aba === 'fundo' && atletaVisivel ? 'O quadro tracejado é onde fica a foto do atleta.' : ''}
            </p>
          </>
        )}

        <div className="grade-2">
          <label className="btn btn-fantasma btn-pequeno" style={{ cursor: 'pointer' }}>
            <Ic n="imagem" t={16} /> {atual.link ? 'Trocar foto' : 'Escolher foto'}
            <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolher(f); }} />
          </label>
          {atual.link
            ? <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => mudar({ link: undefined, arquivo: undefined, tirar: true, ajuste: AJUSTE_PADRAO })}><Ic n="lixeira" t={16} /> Tirar foto</button>
            : <span />}
        </div>
        {aba === 'atleta' && atual.link && !atual.arquivo && !fundoVisivel && (
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => {
            setEstado((s) => ({ fundo: { link: s.atleta.link, ajuste: AJUSTE_PADRAO }, atleta: { link: undefined, ajuste: AJUSTE_PADRAO } }));
            setMoveu(true); setAba('fundo');
          }}>É foto do time? Usar no fundo</button>
        )}
        {erro && <p className="erro small" role="alert" style={{ margin: 0 }}>{erro}</p>}
        {!fundoVisivel && !atletaVisivel && <p className="muted small" style={{ margin: 0 }}>As fotos aparecem só para a família e a torcida do atleta.</p>}
        <div className="grade-2">
          <button type="button" className="btn btn-fantasma" onClick={onFechar} disabled={salvando}>Cancelar</button>
          <button type="button" className="btn btn-primario" disabled={salvando}
            onClick={async () => {
              setSalvando(true); setErro(null);
              try {
                await onSalvar({
                  atletaVaiParaFundo: moveu,
                  fundo: { arquivo: estado.fundo.arquivo, tirar: estado.fundo.tirar && !estado.fundo.link, ajuste: estado.fundo.ajuste },
                  atleta: { arquivo: estado.atleta.arquivo, tirar: estado.atleta.tirar && !estado.atleta.link, ajuste: estado.atleta.ajuste },
                });
              } catch (e) {
                setErro(e instanceof Error && e.message ? e.message : 'Não consegui salvar. Confira a internet e tente de novo.');
              } finally { setSalvando(false); }
            }}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
