import { useEffect, useRef, useState } from 'react';

/**
 * Mostra o atleta recortado e deixa apagar com o dedo o que sobrou
 * (outro jogador, um pedaço do fundo). Tudo acontece no celular.
 */
export function ApagarRecorte({ recorte, onPronto, onCancelar }: { recorte: Blob; onPronto: (b: Blob) => void; onCancelar: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const folha = useRef<HTMLCanvasElement | null>(null); // o recorte em tamanho real, onde a borracha age
  const desfazer = useRef<ImageData[]>([]);
  const original = useRef<ImageData | null>(null);
  const [qtd, setQtd] = useState(0); // passos que dá para desfazer
  const [pincel, setPincel] = useState(28);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    createImageBitmap(recorte).then((b) => {
      if (!vivo) return;
      const f = document.createElement('canvas'); f.width = b.width; f.height = b.height;
      const fx = f.getContext('2d', { willReadFrequently: true })!; fx.drawImage(b, 0, 0); b.close();
      folha.current = f; original.current = fx.getImageData(0, 0, f.width, f.height); desfazer.current = [];
      const t = tela.current!;
      const maxW = Math.min(window.innerWidth * 0.86, 380), maxH = window.innerHeight * 0.5;
      const k = Math.min(maxW / f.width, maxH / f.height);
      t.width = Math.round(f.width * k); t.height = Math.round(f.height * k);
      desenhar();
    });
    return () => { vivo = false; };
  }, [recorte]); // eslint-disable-line react-hooks/exhaustive-deps

  function desenhar() {
    const t = tela.current, f = folha.current; if (!t || !f) return;
    const x = t.getContext('2d')!;
    x.clearRect(0, 0, t.width, t.height);
    // xadrez: mostra o que é transparente
    for (let yy = 0; yy < t.height; yy += 16) for (let xx = 0; xx < t.width; xx += 16) {
      x.fillStyle = ((xx + yy) / 16) % 2 ? '#2a3a55' : '#1c2840'; x.fillRect(xx, yy, 16, 16);
    }
    x.drawImage(f, 0, 0, t.width, t.height);
  }

  const ultimo = useRef<{ x: number; y: number } | null>(null);
  function ponto(e: React.PointerEvent) {
    const t = tela.current!, f = folha.current!; const r = t.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * f.width, y: ((e.clientY - r.top) / r.height) * f.height, k: f.width / r.width };
  }
  function apagar(de: { x: number; y: number }, ate: { x: number; y: number }, raio: number) {
    const fx = folha.current!.getContext('2d')!;
    fx.save(); fx.globalCompositeOperation = 'destination-out';
    fx.lineCap = 'round'; fx.lineJoin = 'round'; fx.lineWidth = raio * 2;
    fx.beginPath(); fx.moveTo(de.x, de.y); fx.lineTo(ate.x + 0.01, ate.y); fx.stroke(); fx.restore();
    desenhar();
  }
  function comecar(e: React.PointerEvent) {
    const f = folha.current; if (!f) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    desfazer.current.push(f.getContext('2d')!.getImageData(0, 0, f.width, f.height));
    if (desfazer.current.length > 6) desfazer.current.shift();
    const p = ponto(e); ultimo.current = p; apagar(p, p, pincel * p.k); setQtd(desfazer.current.length);
  }
  function mover(e: React.PointerEvent) {
    if (!ultimo.current) return;
    const p = ponto(e); apagar(ultimo.current, p, pincel * p.k); ultimo.current = p;
  }
  function voltar() {
    const d = desfazer.current.pop(); if (!d || !folha.current) return;
    folha.current.getContext('2d')!.putImageData(d, 0, 0); desenhar(); setQtd(desfazer.current.length);
  }
  function recomecar() {
    if (!original.current || !folha.current) return;
    folha.current.getContext('2d')!.putImageData(original.current, 0, 0); desfazer.current = []; desenhar(); setQtd(0);
  }
  async function pronto() {
    const f = folha.current; if (!f) return;
    setSalvando(true);
    // corta de novo nas bordas do que sobrou
    const d = f.getContext('2d')!.getImageData(0, 0, f.width, f.height).data;
    let x0 = f.width, y0 = f.height, x1 = 0, y1 = 0;
    for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) if (d[(y * f.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) { setSalvando(false); return recomecar(); }
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
    c.getContext('2d')!.drawImage(f, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
    c.toBlob((b) => { setSalvando(false); if (b) onPronto(b); }, 'image/png');
  }

  return (
    <div className="pilha" style={{ gap: 10, alignItems: 'center' }}>
      <p className="small" style={{ textAlign: 'center' }}><b>Confira o recorte.</b> Apareceu outro jogador ou um pedaço do fundo? <b>Passe o dedo por cima para apagar.</b></p>
      <canvas ref={tela} onPointerDown={comecar} onPointerMove={mover} onPointerUp={() => { ultimo.current = null; }} onPointerCancel={() => { ultimo.current = null; }}
        style={{ touchAction: 'none', borderRadius: 12, maxWidth: '100%', cursor: 'crosshair' }} />
      <div className="chips" style={{ gap: 6, justifyContent: 'center' }}>
        {[['Fino', 12], ['Médio', 28], ['Grosso', 50]].map(([n, v]) => (
          <button key={n} type="button" className="chip" aria-pressed={pincel === v} onClick={() => setPincel(v as number)}>{n}</button>
        ))}
      </div>
      <div className="grade-2" style={{ gap: 8, width: '100%' }}>
        <button type="button" className="btn btn-fantasma btn-pequeno" onClick={voltar} disabled={qtd === 0}>Desfazer</button>
        <button type="button" className="btn btn-fantasma btn-pequeno" onClick={recomecar}>Recomeçar</button>
      </div>
      <button type="button" className="btn btn-primario" style={{ width: '100%' }} onClick={pronto} disabled={salvando}>{salvando ? 'Preparando…' : 'Pronto, montar o cartaz'}</button>
      <button type="button" className="btn btn-fantasma" style={{ width: '100%' }} onClick={onCancelar}>Escolher outra foto</button>
    </div>
  );
}
