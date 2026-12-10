import { Ic } from './Icone';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const QUADRO = Math.min(320, (typeof window !== 'undefined' ? window.innerWidth : 360) - 64); // área com a foto inteira

/**
 * Tela para enquadrar a foto: arrastar para mover e aproximar/afastar. Devolve a foto já recortada.
 * formato "circulo" (perfil, convite) ou "retrato" (arte inteira, 4:5, com a guia de onde vai o nome).
 */
export function AjustarFoto({ arquivo: inicial, onPronto, onCancelar, formato = 'circulo', saida, titulo = 'Ajuste a foto', confirmar = 'Usar foto' }: {
  arquivo: Blob; onPronto: (f: File) => void; onCancelar: () => void;
  formato?: 'circulo' | 'retrato'; saida?: number; titulo?: string; confirmar?: string;
}) {
  const retrato = formato === 'retrato';
  const VH = Math.round(QUADRO * (retrato ? 0.94 : 0.8)); // a moldura: o que fica dentro dela vira a foto
  const VW = retrato ? Math.round(VH * 0.8) : VH;
  const SW = saida ?? (retrato ? 1080 : 512), SH = retrato ? Math.round(SW * 1.25) : SW; // tamanho da foto pronta
  const [arquivo, setArquivo] = useState(inicial);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const arrasto = useRef<{ id: number; x: number; y: number; px: number; py: number } | null>(null);
  const toques = useRef(new Map<number, { x: number; y: number }>());
  const pinca = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(arquivo);
    const i = new Image();
    i.onload = () => { setImg(i); setZoom(1); setPos({ x: 0, y: 0 }); };
    i.src = url;
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);

  // Escala que faz a foto cobrir o círculo inteiro (sem sobrar borda)
  const base = img ? Math.max(VW / img.width, VH / img.height) : 1;
  const escala = base * zoom;
  const w = img ? img.width * escala : 0;
  const h = img ? img.height * escala : 0;
  const limitar = (p: { x: number; y: number }, e = escala) => {
    if (!img) return p;
    const mx = Math.max(0, (img.width * e - VW) / 2);
    const my = Math.max(0, (img.height * e - VH) / 2);
    return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
  };
  const mudarZoom = (z: number) => {
    const nz = Math.min(4, Math.max(1, z));
    setZoom(nz);
    setPos((p) => limitar(p, base * nz));
  };

  function salvar() {
    if (!img) return;
    const c = document.createElement('canvas');
    c.width = SW; c.height = SH;
    const k = SW / VW;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0b2340';
    ctx.fillRect(0, 0, SW, SH);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (VW / 2 - w / 2 + pos.x) * k, (VH / 2 - h / 2 + pos.y) * k, w * k, h * k);
    c.toBlob((b) => b && onPronto(new File([b], 'foto.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.92);
  }

  // por cima da tela inteira (fora de qualquer cartão, que prenderia a janela dentro dele)
  return createPortal(
    <div className="ajustar-foto" role="dialog" aria-modal="true" aria-label="Ajustar a foto">
      <div className="cartao pilha" style={{ alignItems: 'center', gap: 14, maxWidth: 340, width: '100%', maxHeight: '94dvh', overflowY: 'auto' }}>
        <h3>{titulo}</h3>
        <p className="muted small" style={{ textAlign: 'center' }}>
          {retrato
            ? 'Arraste a foto e use a barra (ou dois dedos) para aproximar. Deixe o rosto na parte de cima: embaixo vão o nome e os números.'
            : 'Arraste a foto até ficar do jeito que você quer dentro do círculo. Use a barra (ou dois dedos) para aproximar. O que está fora do círculo não aparece.'}
        </p>
        <div
          className="ajustar-visor"
          style={{ width: QUADRO, height: QUADRO, touchAction: 'none' }}
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture?.(e.pointerId);
            toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (toques.current.size === 2) {
              const [a, b] = [...toques.current.values()];
              pinca.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
              arrasto.current = null;
            } else arrasto.current = { id: e.pointerId, x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
          }}
          onPointerMove={(e) => {
            if (!toques.current.has(e.pointerId)) return;
            toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinca.current && toques.current.size === 2) {
              const [a, b] = [...toques.current.values()];
              mudarZoom(pinca.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinca.current.dist));
            } else if (arrasto.current?.id === e.pointerId) {
              const a = arrasto.current;
              setPos(limitar({ x: a.px + e.clientX - a.x, y: a.py + e.clientY - a.y }));
            }
          }}
          onPointerUp={(e) => { toques.current.delete(e.pointerId); pinca.current = null; arrasto.current = null; }}
          onPointerCancel={(e) => { toques.current.delete(e.pointerId); pinca.current = null; arrasto.current = null; }}
        >
          {img && (
            <img src={img.src} alt="" draggable={false}
              style={{ position: 'absolute', width: w, height: h, left: QUADRO / 2 - w / 2 + pos.x, top: QUADRO / 2 - h / 2 + pos.y, maxWidth: 'none' }} />
          )}
          <div className={retrato ? 'ajustar-circulo ajustar-retrato' : 'ajustar-circulo'} style={{ width: VW, height: VH }} aria-hidden="true">
            {retrato && <span className="ajustar-guia">nome e números</span>}
          </div>
        </div>
        <label className="linha small" style={{ width: '100%', gap: 8 }}>
          <Ic n="menos" />
          <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => mudarZoom(Number(e.target.value))} aria-label="Aproximar" style={{ minHeight: 0, padding: 0, border: 0, background: 'none' }} />
          <Ic n="mais" />
        </label>
        <label htmlFor="ajustar-outra" className="link small" style={{ cursor: 'pointer' }}><Ic n="camera" t={16} /> Escolher outra foto</label>
        <input id="ajustar-outra" type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setArquivo(f); }} />
        <div className="grade-2" style={{ width: '100%' }}>
          <button type="button" className="btn btn-fantasma" onClick={onCancelar}>Cancelar</button>
          <button type="button" className="btn btn-primario" disabled={!img} onClick={salvar}>{confirmar}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
