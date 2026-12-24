/**
 * Retrospectiva da temporada em páginas 16:9 (como uma apresentação), com a cara do time:
 * fundo escuro, faixa e destaques na cor do time, escudo no canto e uma foto recortada de atleta por página.
 * Serve para o técnico (time) e para o atleta (a retrospectiva dele).
 * As fotos são desenhadas aqui no celular e não são enviadas para lugar nenhum.
 */
import { desenharLogo } from './artes';

export const W = 1600, H = 900;
const TXT = 'Inter, system-ui, sans-serif';
const FUNDO = '#141414', CARTAO = '#1d1d1d', CARTAO2 = '#242424', CINZA = '#9a9a9a';

export type Slot = 'capa' | 'capa2' | 'numeros' | 'competicoes' | 'conquistas' | 'lista' | 'momentos' | 'construimos' | 'fim';
export interface Foto { src: string; recortada: boolean }

export interface Retro {
  time: string; escudo?: string | null; cor?: string | null; ano: number;
  cabecalho: string;                       // linha pequena no topo (ex.: MAGNUS FUTSAL BRASÍLIA)
  rodape: string;                          // ex.: TEMPORADA 2026 • BALANÇO ESPORTIVO
  capa: { topo: string; linha1: string; linha2: string; sub: string };
  numeros: { titulo: string; sub: string; grandes: [string, string][]; pequenos: [string, string][]; nota: string[] };
  competicoes: { titulo: string; sub: string; colunas: string[]; legenda: string; linhas: { nome: string; trofeu: boolean; valores: (string | number)[] }[] };
  conquistas: { titulo: string; sub: string; itens: { selo: string; nome: string; resumo: string }[] };
  lista: { titulo: string; sub: string; itens: { nome: string; valor: string; detalhe?: string }[] };
  construimos: { titulo: string; sub: string; itens: { titulo: string; texto: string }[] };
  /** Melhores momentos: só textos do diário que a família marcou, um por um (nunca sentimento ou bem-estar). */
  momentos?: { titulo: string; sub: string; itens: { titulo: string; texto: string }[] };
  fim: { titulo: string; linhas: [string, string, string]; obrigado: string };
  fotos: Partial<Record<Slot, Foto>>;
}

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];

export function rgb(hex: string | null | undefined): RGB {
  const h = (hex || '#FFC20E').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return Number.isNaN(n) ? [255, 194, 14] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const luz = (c: RGB) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
/** Cor de destaque legível no fundo escuro: cores muito escuras do time ficam mais claras. */
function destaque(c: RGB): string {
  let k = 0; while (luz(c.map((v) => v + (255 - v) * k) as RGB) < 0.45 && k < 0.8) k += 0.1;
  return `rgb(${c.map((v) => Math.round(v + (255 - v) * k)).join(',')})`;
}
const rgba = (c: RGB, a: number) => `rgba(${c.join(',')},${a})`;

const cacheImg = new Map<string, Promise<HTMLImageElement | null>>();
export function abrir(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  if (!cacheImg.has(src)) cacheImg.set(src, (async () => {
    try { const i = new Image(); if (!src.startsWith('blob:') && !src.startsWith('data:')) i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); return i; } catch { return null; }
  })());
  return cacheImg.get(src)!;
}

function caber(x: Ctx, t: string, max: number, fonte: (n: number) => string, n: number, min = 14) {
  x.font = fonte(n);
  while (x.measureText(t).width > max && n > min) { n -= 2; x.font = fonte(n); }
  return n;
}
function cortar(x: Ctx, t: string, max: number) {
  if (x.measureText(t).width <= max) return t;
  while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}
function quebrar(x: Ctx, t: string, max: number): string[] {
  const out: string[] = []; let l = '';
  for (const p of t.split(/\s+/)) { const n = l ? `${l} ${p}` : p; if (x.measureText(n).width > max && l) { out.push(l); l = p; } else l = n; }
  if (l) out.push(l);
  return out;
}

/* ---------- ícones desenhados (sem emoji, para sair igual em qualquer celular) ---------- */
function trofeu(x: Ctx, cx: number, cy: number, s: number, cor: string) {
  x.save(); x.fillStyle = cor; x.strokeStyle = cor; x.lineWidth = s * 0.09; x.lineCap = 'round';
  x.beginPath(); x.moveTo(cx - s * 0.32, cy - s * 0.42); x.lineTo(cx + s * 0.32, cy - s * 0.42);
  x.quadraticCurveTo(cx + s * 0.3, cy + s * 0.08, cx, cy + s * 0.12); x.quadraticCurveTo(cx - s * 0.3, cy + s * 0.08, cx - s * 0.32, cy - s * 0.42); x.fill();
  x.beginPath(); x.arc(cx - s * 0.34, cy - s * 0.24, s * 0.14, Math.PI * 0.5, Math.PI * 1.5); x.stroke();
  x.beginPath(); x.arc(cx + s * 0.34, cy - s * 0.24, s * 0.14, -Math.PI * 0.5, Math.PI * 0.5); x.stroke();
  x.fillRect(cx - s * 0.05, cy + s * 0.1, s * 0.1, s * 0.18);
  x.beginPath(); x.roundRect(cx - s * 0.22, cy + s * 0.27, s * 0.44, s * 0.13, s * 0.03); x.fill();
  x.restore();
}
function medalha(x: Ctx, cx: number, cy: number, s: number, cor: string, texto: string) {
  x.save();
  x.fillStyle = '#2f6fd6'; x.beginPath(); x.moveTo(cx - s * 0.3, cy - s * 0.55); x.lineTo(cx - s * 0.08, cy - s * 0.55); x.lineTo(cx + s * 0.1, cy - s * 0.05); x.lineTo(cx - s * 0.1, cy - s * 0.05); x.fill();
  x.fillStyle = '#4b8bf0'; x.beginPath(); x.moveTo(cx + s * 0.3, cy - s * 0.55); x.lineTo(cx + s * 0.08, cy - s * 0.55); x.lineTo(cx - s * 0.1, cy - s * 0.05); x.lineTo(cx + s * 0.1, cy - s * 0.05); x.fill();
  x.fillStyle = cor; x.beginPath(); x.arc(cx, cy + s * 0.15, s * 0.3, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = s * 0.04; x.beginPath(); x.arc(cx, cy + s * 0.15, s * 0.22, 0, Math.PI * 2); x.stroke();
  x.fillStyle = 'rgba(0,0,0,.6)'; x.textAlign = 'center'; x.font = `900 ${s * 0.3}px ${TXT}`; x.fillText(texto, cx, cy + s * 0.26);
  x.restore();
}
function visto(x: Ctx, px: number, py: number, s: number) {
  x.save(); x.fillStyle = '#2bb24c'; x.beginPath(); x.roundRect(px, py, s, s, s * 0.18); x.fill();
  x.strokeStyle = '#fff'; x.lineWidth = s * 0.14; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(px + s * 0.24, py + s * 0.52); x.lineTo(px + s * 0.43, py + s * 0.7); x.lineTo(px + s * 0.77, py + s * 0.3); x.stroke();
  x.restore();
}

/* ---------- moldura comum ---------- */
interface Base { x: Ctx; r: Retro; cor: RGB; ac: string; escudo: HTMLImageElement | null; pagina: number }

function fundo(b: Base) {
  const { x, cor } = b;
  x.fillStyle = FUNDO; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W * 0.78, H * 0.55, 50, W * 0.78, H * 0.55, 800);
  g.addColorStop(0, rgba(cor, 0.16)); g.addColorStop(1, rgba(cor, 0));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = b.ac; x.fillRect(0, 0, W, 16);
}
function topo(b: Base, titulo: string, sub: string, escudo = true): number {
  const { x } = b;
  x.textAlign = 'left'; x.fillStyle = b.ac; x.font = `800 24px ${TXT}`; x.fillText(b.r.cabecalho.toUpperCase(), 74, 74);
  x.fillStyle = '#fff'; caber(x, titulo, 1050, (n) => `800 ${n}px ${TXT}`, 66, 40); x.fillText(titulo, 74, 158);
  const largura = x.measureText(titulo).width;
  if (sub) { x.fillStyle = CINZA; x.font = `400 25px ${TXT}`; x.fillText(sub, 76, 200); }
  if (escudo && b.escudo) { const e = b.escudo, k = Math.min(140 / e.width, 140 / e.height); x.drawImage(e, W - 74 - e.width * k, 40, e.width * k, e.height * k); }
  return largura;
}
async function rodape(b: Base) {
  const { x } = b;
  x.save(); x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 8;
  x.textAlign = 'left'; x.fillStyle = '#bdbdbd'; x.font = `500 18px ${TXT}`; x.fillText(b.r.rodape.toUpperCase(), 74, H - 40);
  x.textAlign = 'right'; x.fillStyle = '#fff'; x.font = `800 22px ${TXT}`; x.fillText(String(b.pagina).padStart(2, '0'), W - 74, H - 40);
  x.restore();
  await desenharLogo(x, W - 74 - 60 - 150, H - 78, 150, 0.9);
}
/** Foto do atleta apoiada no pé da página (recortada) ou num quadro (sem recorte). */
async function foto(b: Base, slot: Slot, cx: number, maxH: number, maxW: number) {
  const f = b.r.fotos[slot]; if (!f) return;
  const i = await abrir(f.src); if (!i) return;
  const { x } = b;
  if (f.recortada) {
    const k = Math.min(maxH / i.height, maxW / i.width), w = i.width * k, h = i.height * k;
    const halo = x.createRadialGradient(cx, H - h * 0.45, 30, cx, H - h * 0.45, Math.max(w, h) * 0.7);
    halo.addColorStop(0, rgba(b.cor, 0.28)); halo.addColorStop(1, rgba(b.cor, 0));
    x.fillStyle = halo; x.fillRect(cx - w, H - h * 1.2, w * 2, h * 1.2);
    x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 30;
    x.drawImage(i, cx - w / 2, H - h, w, h); x.restore();
  } else {
    const fh = Math.min(maxH * 0.82, 620), fw = Math.min(maxW, fh * 0.78);
    const k = Math.max(fw / i.width, fh / i.height), w = i.width * k, h = i.height * k;
    const px = cx - fw / 2, py = H - 90 - fh;
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 30;
    x.beginPath(); x.roundRect(px, py, fw, fh, 28); x.fillStyle = '#000'; x.fill(); x.shadowColor = 'transparent';
    x.clip(); x.drawImage(i, cx - w / 2, py + fh / 2 - h / 2, w, h); x.restore();
    x.save(); x.lineWidth = 6; x.strokeStyle = b.ac; x.beginPath(); x.roundRect(px, py, fw, fh, 28); x.stroke(); x.restore();
  }
}

/* ---------- páginas ---------- */
async function pgCapa(b: Base) {
  const { x, r } = b;
  fundo(b);
  x.textAlign = 'left'; x.fillStyle = b.ac; x.font = `800 26px ${TXT}`; x.fillText(r.cabecalho.toUpperCase(), 74, 80);
  x.fillStyle = '#fff'; caber(x, r.capa.topo.toUpperCase(), 820, (n) => `800 ${n}px ${TXT}`, 58, 30); x.fillText(r.capa.topo.toUpperCase(), 74, 168);
  const f1 = (n: number) => `900 ${n}px ${TXT}`;
  const n = Math.min(caber(x, r.capa.linha1.toUpperCase(), 860, f1, 92, 40), caber(x, r.capa.linha2.toUpperCase(), 860, f1, 92, 40));
  x.font = f1(n); x.fillStyle = '#fff'; x.fillText(r.capa.linha1.toUpperCase(), 74, 440);
  x.fillStyle = b.ac; x.fillText(r.capa.linha2.toUpperCase(), 74, 440 + n * 1.08);
  x.fillStyle = CINZA; x.font = `400 27px ${TXT}`; x.fillText(r.capa.sub, 78, 440 + n * 1.08 + 52);
  // escudo grande
  if (b.escudo) {
    const e = b.escudo, k = Math.min(300 / e.width, 300 / e.height), w = e.width * k, h = e.height * k;
    x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 30; x.beginPath(); x.roundRect(1240 - w / 2, 60, w, h, 30); x.clip(); x.drawImage(e, 1240 - w / 2, 60, w, h); x.restore();
  }
  const duas = r.fotos.capa && r.fotos.capa2;
  await foto(b, 'capa', duas ? 1040 : 1240, 520, 460);
  if (duas) await foto(b, 'capa2', 1440, 490, 420);
  await rodape(b);
}

async function pgNumeros(b: Base) {
  const { x, r } = b; const p = r.numeros;
  fundo(b); topo(b, p.titulo, p.sub);
  const cw = 336, gap = 24;
  p.grandes.slice(0, 3).forEach(([v, l], i) => {
    const px = 74 + i * (cw + gap), py = 290;
    x.fillStyle = CARTAO; x.beginPath(); x.roundRect(px, py, cw, 160, 6); x.fill();
    x.textAlign = 'left'; x.fillStyle = b.ac; caber(x, v, cw - 60, (n) => `900 ${n}px ${TXT}`, 80, 40); x.fillText(v, px + 26, py + 80);
    x.fillStyle = '#fff'; caber(x, l, cw - 52, (n) => `500 ${n}px ${TXT}`, 34, 18); x.fillText(l, px + 26, py + 130);
  });
  p.pequenos.slice(0, 3).forEach(([v, l], i) => {
    const px = 74 + i * (cw + gap), py = 500;
    x.fillStyle = CARTAO2; x.fillRect(px, py, cw, 170);
    x.textAlign = 'left'; x.fillStyle = b.ac; caber(x, v, cw - 50, (n) => `900 ${n}px ${TXT}`, 76, 30); x.fillText(v, px + 26, py + 88);
    x.fillStyle = '#fff'; x.font = `400 27px ${TXT}`; x.fillText(l, px + 26, py + 140);
  });
  x.fillStyle = '#bbb'; x.font = `italic 400 26px ${TXT}`;
  p.nota.forEach((t, i) => x.fillText(t, 76, 720 + i * 36));
  await foto(b, 'numeros', 1360, 640, 420);
  await rodape(b);
}

async function pgCompeticoes(b: Base) {
  const { x, r } = b; const p = r.competicoes;
  fundo(b); const tw = topo(b, p.titulo, p.sub);
  trofeu(x, 74 + tw + 60, 128, 80, b.ac);
  const L = 74, R = 1160, colX = (i: number) => 700 + i * 78;
  x.fillStyle = b.ac; x.fillRect(L, 268, R - L, 60);
  const escuro = luz(rgb(r.cor)) > 0.55 ? '#111' : '#fff';
  x.fillStyle = escuro; x.font = `800 24px ${TXT}`; x.textAlign = 'left'; x.fillText('COMPETIÇÃO', L + 18, 307);
  x.textAlign = 'center'; p.colunas.forEach((c, i) => x.fillText(c, colX(i), 307));
  const linhas = p.linhas.slice(0, 6), rh = linhas.length > 4 ? 60 : 70;
  linhas.forEach((l, k) => {
    const py = 346 + k * (rh + 12);
    x.fillStyle = CARTAO2; x.fillRect(L, py, R - L, rh);
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `500 28px ${TXT}`;
    const nome = cortar(x, l.nome, l.trofeu ? 470 : 540); x.fillText(nome, L + 22, py + rh / 2 + 10);
    if (l.trofeu) trofeu(x, L + 22 + x.measureText(nome).width + 40, py + rh / 2, 44, b.ac);
    x.textAlign = 'center'; x.font = `500 28px ${TXT}`; l.valores.forEach((v, i) => x.fillText(String(v), colX(i), py + rh / 2 + 10));
  });
  x.textAlign = 'right'; x.fillStyle = '#aaa'; x.font = `400 20px ${TXT}`;
  x.fillText(p.legenda, R, 346 + linhas.length * (rh + 12) + 32);
  await foto(b, 'competicoes', 1370, 640, 400);
  await rodape(b);
}

async function pgConquistas(b: Base) {
  const { x, r } = b; const p = r.conquistas;
  fundo(b); const tw = topo(b, p.titulo, p.sub);
  trofeu(x, 74 + tw + 60, 128, 80, b.ac);
  const itens = p.itens.slice(0, 4), cw = 520, ch = itens.length > 2 ? 210 : 300;
  itens.forEach((it, i) => {
    const px = 74 + (i % 2) * (cw + 26), py = 270 + Math.floor(i / 2) * (ch + 22);
    x.fillStyle = CARTAO2; x.fillRect(px, py, cw, ch);
    x.textAlign = 'left'; x.fillStyle = b.ac; caber(x, it.selo, cw - 130, (n) => `900 ${n}px ${TXT}`, 50, 28); x.fillText(it.selo, px + 30, py + 70);
    medalha(x, px + 30 + x.measureText(it.selo).width + 52, py + 58, 70, '#f5c542', it.selo.startsWith('CAMP') ? '1' : it.selo.startsWith('VICE') ? '2' : '3');
    x.fillStyle = '#fff'; caber(x, it.nome.toUpperCase(), cw - 60, (n) => `700 ${n}px ${TXT}`, 32, 18); x.fillText(it.nome.toUpperCase(), px + 30, py + (ch > 250 ? 160 : 128));
    x.fillStyle = '#ddd'; caber(x, it.resumo, cw - 60, (n) => `400 ${n}px ${TXT}`, 25, 16); x.fillText(cortar(x, it.resumo, cw - 60), px + 30, py + (ch > 250 ? 230 : 178));
  });
  await foto(b, 'conquistas', 1370, 640, 400);
  await rodape(b);
}

async function pgLista(b: Base) {
  const { x, r } = b; const p = r.lista;
  fundo(b); topo(b, p.titulo, p.sub);
  const itens = p.itens.slice(0, 14), porCol = Math.max(5, Math.ceil(itens.length / 2));
  const rh = porCol > 6 ? 50 : 62, cw = 545;
  itens.forEach((it, i) => {
    const col = Math.floor(i / porCol), k = i % porCol;
    const px = 74 + col * (cw + 26), py = 260 + k * (rh + 12);
    x.fillStyle = CARTAO2; x.fillRect(px, py, cw, rh);
    x.textAlign = 'right'; x.fillStyle = b.ac; x.font = `800 ${rh > 55 ? 30 : 26}px ${TXT}`; x.fillText(it.valor, px + cw - 24, py + rh / 2 + 10);
    const vw = x.measureText(it.valor).width;
    x.textAlign = 'left'; x.fillStyle = '#fff';
    if (it.detalhe) {
      x.font = `600 ${rh > 55 ? 22 : 20}px ${TXT}`; x.fillText(cortar(x, it.nome, cw - vw - 70), px + 20, py + rh / 2 - 3);
      x.fillStyle = '#aaa'; x.font = `400 17px ${TXT}`; x.fillText(cortar(x, it.detalhe, cw - vw - 70), px + 20, py + rh / 2 + 19);
    } else { x.font = `400 ${rh > 55 ? 23 : 21}px ${TXT}`; x.fillText(cortar(x, it.nome, cw - vw - 70), px + 20, py + rh / 2 + 8); }
  });
  await foto(b, 'lista', 1390, 640, 380);
  await rodape(b);
}

async function pgMomentos(b: Base) {
  const { x, r } = b; const p = r.momentos!;
  fundo(b); topo(b, p.titulo, p.sub);
  let y = 290;
  for (const it of p.itens.slice(0, 3)) {
    x.textAlign = 'left'; x.fillStyle = b.ac; caber(x, it.titulo, 1100, (n) => `800 ${n}px ${TXT}`, 30, 20); x.fillText(it.titulo, 74, y);
    x.fillStyle = '#fff'; x.font = `italic 400 26px ${TXT}`;
    const ls = quebrar(x, `“${it.texto}”`, 1440);
    const mostra = ls.slice(0, 2); if (ls.length > 2) mostra[1] = cortar(x, mostra[1] + '…', 1440);
    mostra.forEach((l, i) => x.fillText(l, 74, y + 42 + i * 34));
    y += 70 + mostra.length * 34 + 24;
  }
  await rodape(b);
}

async function pgConstruimos(b: Base) {
  const { x, r } = b; const p = r.construimos;
  fundo(b); topo(b, p.titulo, p.sub);
  let y = 300;
  for (const it of p.itens.slice(0, 3)) {
    x.textAlign = 'left'; x.fillStyle = b.ac; caber(x, it.titulo, 820, (n) => `800 ${n}px ${TXT}`, 38, 24); x.fillText(it.titulo, 74, y);
    visto(x, 74 + x.measureText(it.titulo).width + 24, y - 44, 58);
    x.fillStyle = '#fff'; x.font = `400 27px ${TXT}`;
    const ls = quebrar(x, it.texto, 880).slice(0, 2);
    ls.forEach((l, i) => x.fillText(l, 74, y + 46 + i * 36));
    y += 90 + ls.length * 36 + 20;
  }
  await foto(b, 'construimos', 1260, 600, 520);
  await rodape(b);
}

async function pgFim(b: Base) {
  const { x, r } = b; const p = r.fim;
  fundo(b);
  x.textAlign = 'left'; x.fillStyle = b.ac; x.font = `800 24px ${TXT}`; x.fillText(r.cabecalho.toUpperCase(), 74, 74);
  x.fillStyle = '#fff'; x.font = `800 54px ${TXT}`; x.fillText(p.titulo, 74, 132);
  if (b.escudo) { const e = b.escudo, k = Math.min(140 / e.width, 140 / e.height); x.drawImage(e, W - 74 - e.width * k, 40, e.width * k, e.height * k); }
  const f = (n: number) => `900 ${n}px ${TXT}`;
  const n = Math.min(...p.linhas.map((l) => caber(x, l.toUpperCase(), 880, f, 66, 34)));
  x.font = f(n);
  p.linhas.forEach((l, i) => { x.fillStyle = i === 2 ? b.ac : '#fff'; x.fillText(l.toUpperCase(), 74, 380 + i * n * 1.15); });
  x.fillStyle = CINZA; x.font = `400 30px ${TXT}`;
  quebrar(x, p.obrigado, 880).slice(0, 2).forEach((l, i) => x.fillText(l, 76, 380 + 3 * n * 1.15 + i * 40));
  await foto(b, 'fim', 1200, 640, 480);
  await rodape(b);
}

/** Lista das páginas que vão sair (algumas só aparecem quando há o que mostrar). */
export function paginas(r: Retro): Slot[] {
  return (['capa', 'numeros', 'competicoes', 'conquistas', 'lista', 'momentos', 'construimos', 'fim'] as Slot[]).filter((s) =>
    (s !== 'momentos' || (r.momentos?.itens.length ?? 0) > 0) &&
    (s !== 'competicoes' || r.competicoes.linhas.length > 0) &&
    (s !== 'conquistas' || r.conquistas.itens.length > 0) &&
    (s !== 'lista' || r.lista.itens.length > 0) &&
    (s !== 'construimos' || r.construimos.itens.some((i) => i.titulo.trim())));
}

const DESENHO: Record<Exclude<Slot, 'capa2'>, (b: Base) => Promise<void>> = {
  capa: pgCapa, numeros: pgNumeros, competicoes: pgCompeticoes, conquistas: pgConquistas, lista: pgLista, momentos: pgMomentos, construimos: pgConstruimos, fim: pgFim,
};

/** Desenha uma página (a de número `pagina`, contando de 1). */
export async function desenharPagina(r: Retro, slot: Exclude<Slot, 'capa2'>, pagina: number, escala = 1): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(`900 60px ${TXT}`), document.fonts.load(`400 20px ${TXT}`)]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W * escala; c.height = H * escala;
  const x = c.getContext('2d')!; x.scale(escala, escala);
  const cor = rgb(r.cor);
  await DESENHO[slot]({ x, r, cor, ac: destaque(cor), escudo: await abrir(r.escudo), pagina });
  return c;
}

const blob = (c: HTMLCanvasElement, tipo: string, q?: number) =>
  new Promise<Blob>((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a página.'))), tipo, q));

/** Todas as páginas em JPEG (para o PDF e para mandar como imagens). */
export async function gerarPaginas(r: Retro, aoAvancar?: (feitas: number, total: number) => void): Promise<Blob[]> {
  const lista = paginas(r) as Exclude<Slot, 'capa2'>[];
  const out: Blob[] = [];
  for (const [i, s] of lista.entries()) { out.push(await blob(await desenharPagina(r, s, i + 1), 'image/jpeg', 0.9)); aoAvancar?.(i + 1, lista.length); }
  return out;
}

/** Monta um PDF simples (uma imagem por página, 16:9) direto no celular, sem biblioteca extra. */
/** Junta as páginas (JPEG) num PDF. Por padrão, páginas da apresentação (16:9); `pag` muda o tamanho (ex.: A4). */
export async function montarPdf(jpegs: Blob[], pag: { pw: number; ph: number; w: number; h: number } = { pw: 960, ph: 540, w: W, h: H }): Promise<Blob> {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = []; const offsets: number[] = []; let tam = 0;
  const add = (p: Uint8Array | string) => { const u = typeof p === 'string' ? enc.encode(p) : p; partes.push(u); tam += u.length; };
  const obj = (n: number, corpo: () => void) => { offsets[n] = tam; add(`${n} 0 obj\n`); corpo(); add('\nendobj\n'); };
  const { pw, ph } = pag, n = jpegs.length;
  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  const kids = jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(2, () => add(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  for (const [i, j] of jpegs.entries()) {
    const p = 3 + i * 3, im = p + 1, ct = p + 2;
    const bytes = new Uint8Array(await j.arrayBuffer());
    const conteudo = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(p, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
    obj(im, () => { add(`<< /Type /XObject /Subtype /Image /Width ${pag.w} /Height ${pag.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); add(bytes); add('\nendstream'); });
    obj(ct, () => add(`<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`));
  }
  const total = 3 + n * 3, xref = tam;
  add(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let k = 1; k < total; k++) add(`${String(offsets[k]).padStart(10, '0')} 00000 n \n`);
  add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(partes as BlobPart[], { type: 'application/pdf' });
}
