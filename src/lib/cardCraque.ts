import { desenharLogo } from './artes';

/**
 * Card do craque (Modo Pro): pôster no estilo "foto de atleta" — fundo escuro com fumaça/efeito,
 * escudo do time grande, nome em letras metálicas, o atleta na frente e os números embaixo.
 * A foto só entra quando quem gera é da família; senão vai uma silhueta com o número.
 */
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const CORPO = 'Inter, Arial, sans-serif';
const CURSIVA = '"Ms Madi", "Brush Script MT", cursive';

type Efeito = 'fumaca' | 'raios' | 'faiscas' | 'estrelas' | 'eletrico' | 'chamas';
export interface ModeloCard {
  id: string; nome: string;
  base: [string, string];           // fundo escuro (centro, borda)
  cor: [string, string];            // cor da fumaça/efeito (forte, suave)
  metal: [string, string, string];  // letras: claro, meio, escuro
  efeito: Efeito;
}
export const MODELOS_CARD: ModeloCard[] = [
  { id: 'fogo', nome: 'Fogo', base: ['#2a1409', '#0a0503'], cor: ['#ff9a4a', '#b8481c'], metal: ['#fff1d6', '#ffc46b', '#a35a1c'], efeito: 'fumaca' },
  { id: 'chamas', nome: 'Chamas', base: ['#2b0b06', '#0a0201'], cor: ['#ff6a2e', '#ffad3c'], metal: ['#fff3dc', '#ffc14d', '#b2441a'], efeito: 'chamas' },
  { id: 'gelo', nome: 'Gelo', base: ['#0a2236', '#03080f'], cor: ['#86d6ff', '#2a77b8'], metal: ['#ffffff', '#d6efff', '#5f93ba'], efeito: 'fumaca' },
  { id: 'raio', nome: 'Raio', base: ['#1a0f33', '#05030c'], cor: ['#b69bff', '#5a34c9'], metal: ['#ffffff', '#ddd0ff', '#7558c4'], efeito: 'eletrico' },
  { id: 'esmeralda', nome: 'Esmeralda', base: ['#0a2a1e', '#020a07'], cor: ['#5ae3a6', '#138a5a'], metal: ['#f3fff8', '#a8f0cc', '#2f8a5f'], efeito: 'faiscas' },
  { id: 'rubi', nome: 'Rubi', base: ['#2e0610', '#0b0104'], cor: ['#ff5a74', '#a10f2b'], metal: ['#fff1f2', '#ffb8c3', '#a8213a'], efeito: 'raios' },
  { id: 'ouro', nome: 'Ouro', base: ['#2a1f08', '#0a0702'], cor: ['#f5cf5a', '#a97a12'], metal: ['#fffbea', '#f3cd5b', '#8c6411'], efeito: 'raios' },
  { id: 'noite', nome: 'Noite estrelada', base: ['#0f1733', '#03050f'], cor: ['#8096ff', '#2c3d94'], metal: ['#ffffff', '#f3d27a', '#9a7420'], efeito: 'estrelas' },
  { id: 'prata', nome: 'Prata', base: ['#23272d', '#08090b'], cor: ['#c3ccd6', '#5d6772'], metal: ['#ffffff', '#dfe4ea', '#7b8692'], efeito: 'fumaca' },
  { id: 'time', nome: 'Cor do time', base: ['#0f2350', '#030817'], cor: ['#3b82f6', '#1d4ed8'], metal: ['#ffffff', '#f2c94c', '#9a6a12'], efeito: 'fumaca' },
];

export interface DadosCard {
  apelido: string;
  numero: number | null;
  posicao: string | null;
  time: string | null;
  categoria: string | null;
  temporada: number;
  jogos: number;
  gols: number;
  assistencias: number;
  craque: number;
  /** Só quando quem gera o card é da família. Senão, vai a silhueta. */
  fotoUrl?: string | null;
  /** Atleta já recortado (sem fundo, PNG transparente). Tem prioridade sobre a foto. */
  recorteUrl?: string | null;
  /** Posição escolhida pela família: deslocamento (em pixels do card) e tamanho (1 = padrão). */
  ajuste?: { x: number; y: number; zoom: number };
  /** Escudo do time (imagem) — sem ele, um escudo com as iniciais na cor do time. */
  escudoUrl?: string | null;
  modelo?: string;
  /** Cor do time, usada no escudo sem imagem e no modelo "Cor do time". */
  corTime?: string | null;
}

async function abrir(url: string): Promise<HTMLImageElement | null> {
  try { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url; await img.decode(); return img; } catch { return null; }
}

/** Sorteio repetível: o mesmo card sai sempre igual. */
function sorteio(semente: number) {
  let s = semente >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function tom(hex: string, p: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(p >= 0 ? v + (255 - v) * p : v * (1 + p)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

function cantos(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
}

function fundo(x: CanvasRenderingContext2D, m: ModeloCard, W: number, H: number, r: () => number) {
  const g = x.createRadialGradient(W * 0.55, H * 0.45, 60, W * 0.5, H * 0.5, H * 0.8);
  g.addColorStop(0, m.base[0]); g.addColorStop(1, m.base[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  // foco de luz atrás do atleta: dá profundidade sem espalhar cor pelo card todo
  const foco = x.createRadialGradient(W * 0.6, H * 0.5, 40, W * 0.6, H * 0.52, H * 0.55);
  foco.addColorStop(0, rgba(m.cor[1], 0.42)); foco.addColorStop(0.55, rgba(m.cor[1], 0.12)); foco.addColorStop(1, rgba(m.cor[1], 0));
  x.fillStyle = foco; x.fillRect(0, 0, W, H);

  // nuvens de fumaça: manchas suaves + fios curvos com brilho
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) {
    const cx = r() * W, cy = r() * H, rad = 120 + r() * 260;
    const gg = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    gg.addColorStop(0, rgba(i % 2 ? m.cor[0] : m.cor[1], 0.04 + r() * 0.05)); gg.addColorStop(1, rgba(m.cor[1], 0));
    x.fillStyle = gg; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  if (m.efeito === 'fumaca' || m.efeito === 'chamas') {
    x.lineCap = 'round';
    for (let i = 0; i < 60; i++) {
      const sx = W * (0.15 + r() * 0.85), sy = H * (0.35 + r() * 0.7);
      x.strokeStyle = rgba(r() > 0.4 ? m.cor[0] : tom(m.cor[0], 0.35), 0.025 + r() * 0.07);
      x.lineWidth = 1 + r() * 6; x.shadowColor = m.cor[0]; x.shadowBlur = 18;
      x.beginPath(); x.moveTo(sx, sy);
      let px = sx, py = sy;
      for (let k = 0; k < 4; k++) {
        const nx = px + (r() - 0.5) * 220, ny = py - 60 - r() * 160;
        x.bezierCurveTo(px + (r() - 0.5) * 200, py - 60, nx + (r() - 0.5) * 200, ny + 60, nx, ny);
        px = nx; py = ny;
      }
      x.stroke();
    }
  }
  if (m.efeito === 'chamas') {
    x.shadowBlur = 30; x.shadowColor = m.cor[0];
    for (let i = 0; i < 18; i++) {
      const bx = r() * W, alt = 260 + r() * 420, larg = 60 + r() * 90;
      const gg = x.createLinearGradient(bx, H, bx, H - alt);
      gg.addColorStop(0, rgba(m.cor[1], 0.38)); gg.addColorStop(0.5, rgba(m.cor[0], 0.18)); gg.addColorStop(1, rgba(m.cor[0], 0));
      x.fillStyle = gg; x.beginPath(); x.moveTo(bx - larg, H);
      x.quadraticCurveTo(bx - larg * 0.2, H - alt * 0.6, bx + (r() - 0.5) * 40, H - alt);
      x.quadraticCurveTo(bx + larg * 0.3, H - alt * 0.5, bx + larg, H); x.fill();
    }
  }
  if (m.efeito === 'raios') {
    x.shadowBlur = 0;
    for (let a = 0; a < 28; a++) {
      const ang = (a / 28) * Math.PI * 2, larg = 0.035 + r() * 0.03;
      const gg = x.createRadialGradient(W * 0.62, H * 0.42, 0, W * 0.62, H * 0.42, H);
      gg.addColorStop(0, rgba(m.cor[0], 0.11)); gg.addColorStop(1, rgba(m.cor[0], 0));
      x.fillStyle = gg; x.beginPath(); x.moveTo(W * 0.62, H * 0.42);
      x.arc(W * 0.62, H * 0.42, H * 1.2, ang, ang + larg); x.closePath(); x.fill();
    }
  }
  if (m.efeito === 'faiscas' || m.efeito === 'estrelas') {
    x.shadowColor = m.efeito === 'estrelas' ? '#ffffff' : m.cor[0];
    for (let i = 0; i < (m.efeito === 'estrelas' ? 150 : 60); i++) {
      const px = r() * W, py = r() * H, t = m.efeito === 'estrelas' ? 0.6 + r() * 2 : 1.2 + r() * 3;
      x.shadowBlur = t * 4; x.fillStyle = m.efeito === 'estrelas' ? rgba('#ffffff', 0.35 + r() * 0.5) : rgba(tom(m.cor[0], 0.45), 0.35 + r() * 0.4);
      x.beginPath(); x.arc(px, py, t, 0, Math.PI * 2); x.fill();
    }
  }
  if (m.efeito === 'eletrico') {
    x.shadowColor = m.cor[0]; x.shadowBlur = 24; x.lineJoin = 'round';
    for (let i = 0; i < 5; i++) {
      x.strokeStyle = rgba(tom(m.cor[0], 0.4), 0.28 + r() * 0.3); x.lineWidth = 1.5 + r() * 2.5;
      let px = r() * W, py = 0; x.beginPath(); x.moveTo(px, py);
      while (py < H) { px += (r() - 0.5) * 120; py += 40 + r() * 70; x.lineTo(px, py); }
      x.stroke();
    }
  }
  x.restore();

  // vinheta para escurecer as bordas
  const v = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.8);
  v.addColorStop(0, rgba(m.base[1], 0)); v.addColorStop(0.7, rgba(m.base[1], 0.35)); v.addColorStop(1, rgba(m.base[1], 0.85));
  x.fillStyle = v; x.fillRect(0, 0, W, H);
}

/** Recorte: tira as bordas transparentes em volta do atleta. */
export function aparar(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d')!; x.drawImage(img, 0, 0);
  let p: Uint8ClampedArray;
  try { p = x.getImageData(0, 0, c.width, c.height).data; } catch { return c; }
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y += 2) for (let k = 0; k < c.width; k += 2) {
    if (p[(y * c.width + k) * 4 + 3] > 20) { if (k < x0) x0 = k; if (k > x1) x1 = k; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 <= x0 || y1 <= y0) return c;
  const o = document.createElement('canvas'); o.width = x1 - x0 + 2; o.height = y1 - y0 + 2;
  o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

/** Escudo com fundo de uma cor só (quadrado): deixa esse fundo transparente, a partir dos cantos. */
function semFundoLiso(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d')!; x.drawImage(img, 0, 0);
  let dados: ImageData;
  try { dados = x.getImageData(0, 0, c.width, c.height); } catch { return c; }
  const p = dados.data, w = c.width, h = c.height;
  const i0 = 0; if (p[i0 + 3] < 250) return c; // já é transparente
  const [r0, g0, b0] = [p[0], p[1], p[2]];
  const perto = (i: number) => p[i + 3] > 0 && Math.abs(p[i] - r0) + Math.abs(p[i + 1] - g0) + Math.abs(p[i + 2] - b0) < 60;
  const visto = new Uint8Array(w * h); const pilha = [0, w - 1, (h - 1) * w, h * w - 1];
  while (pilha.length) {
    const k = pilha.pop()!; if (visto[k]) continue; visto[k] = 1;
    if (!perto(k * 4)) continue;
    p[k * 4 + 3] = 0;
    const px = k % w, py = (k / w) | 0;
    if (px > 0) pilha.push(k - 1); if (px < w - 1) pilha.push(k + 1); if (py > 0) pilha.push(k - w); if (py < h - 1) pilha.push(k + w);
  }
  x.putImageData(dados, 0, 0);
  return c;
}

/** Escudo sem imagem: forma de escudo na cor do time com as iniciais. */
function escudoDesenhado(x: CanvasRenderingContext2D, nome: string, cor: string, m: ModeloCard, px: number, py: number, w: number) {
  const h = w * 1.18;
  x.save();
  x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 30;
  const forma = (k: number) => {
    x.beginPath();
    x.moveTo(px + k, py + k); x.lineTo(px + w - k, py + k); x.lineTo(px + w - k, py + h * 0.55);
    x.quadraticCurveTo(px + w - k, py + h * 0.85, px + w / 2, py + h - k);
    x.quadraticCurveTo(px + k, py + h * 0.85, px + k, py + h * 0.55); x.closePath();
  };
  const gm = x.createLinearGradient(px, py, px + w, py + h);
  gm.addColorStop(0, m.metal[0]); gm.addColorStop(0.5, m.metal[1]); gm.addColorStop(1, m.metal[2]);
  forma(0); x.fillStyle = gm; x.fill();
  x.shadowBlur = 0;
  forma(14); x.fillStyle = cor; x.fill();
  x.fillStyle = '#ffffff'; x.textAlign = 'center';
  x.font = `800 ${w * 0.36}px ${DISPLAY}`;
  x.fillText(nome.trim().split(/\s+/).map((p) => p[0]).join('').slice(0, 3).toUpperCase(), px + w / 2, py + h * 0.6);
  x.restore();
}

/** Silhueta de jogador (quando não há foto da família). */
function silhueta(x: CanvasRenderingContext2D, cx: number, base: number, alt: number, m: ModeloCard, numero: number | null) {
  const s = alt / 1000;
  x.save();
  const g = x.createLinearGradient(0, base - alt, 0, base);
  g.addColorStop(0, tom(m.base[0], 0.1)); g.addColorStop(0.6, m.base[0]); g.addColorStop(1, m.base[1]);
  x.fillStyle = g; x.shadowColor = rgba(m.cor[0], 0.55); x.shadowBlur = 36;
  // cabeça
  x.beginPath(); x.ellipse(cx, base - 820 * s, 120 * s, 145 * s, 0, 0, Math.PI * 2); x.fill();
  // pescoço + tronco com braços cruzados
  x.beginPath();
  x.moveTo(cx - 60 * s, base - 690 * s); x.lineTo(cx + 60 * s, base - 690 * s);
  x.quadraticCurveTo(cx + 300 * s, base - 640 * s, cx + 330 * s, base - 520 * s);
  x.lineTo(cx + 360 * s, base - 260 * s); x.lineTo(cx + 300 * s, base);
  x.lineTo(cx - 300 * s, base); x.lineTo(cx - 360 * s, base - 260 * s);
  x.lineTo(cx - 330 * s, base - 520 * s);
  x.quadraticCurveTo(cx - 300 * s, base - 640 * s, cx - 60 * s, base - 690 * s);
  x.fill();
  x.shadowBlur = 0;
  if (numero != null) {
    x.fillStyle = rgba(m.metal[1], 0.3); x.textAlign = 'center';
    x.font = `800 ${220 * s}px ${DISPLAY}`; x.fillText(String(numero), cx, base - 80 * s);
  }
  x.restore();
}

/** Texto no estilo do card do campeão: letra cheia com sombra (nome em branco, números na cor do modelo). */
function textoMetal(x: CanvasRenderingContext2D, t: string, px: number, py: number, maxW: number, tam: number, m: ModeloCard, alinhar: CanvasTextAlign = 'right', cor = '#FFFFFF') {
  x.save();
  x.textAlign = alinhar;
  x.font = `800 ${tam}px ${DISPLAY}`;
  while (x.measureText(t).width > maxW && tam > 40) { tam -= 4; x.font = `800 ${tam}px ${DISPLAY}`; }
  void m;
  x.shadowColor = 'rgba(0,0,0,0.65)'; x.shadowBlur = 18; x.shadowOffsetY = 3;
  x.fillStyle = cor; x.fillText(t, px, py);
  x.restore();
  return tam;
}

/** Onde o atleta recortado fica no card (1080×1350): usado no desenho e na prévia do arrasto. */
export function caixaDoAtleta(largura: number, altura: number, aj: { x: number; y: number; zoom: number }) {
  const W = 1080, H = 1350, topo = 300, visivel = 0.6;
  const k = Math.min((H - topo) / (altura * visivel), (W * 1.05) / largura) * aj.zoom;
  const w = largura * k, h = altura * k;
  return { x: W * 0.6 - w / 2 + aj.x, y: topo + aj.y, w, h };
}

export async function gerarCard(d: DadosCard): Promise<Blob> {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  try { await Promise.all([document.fonts?.load(`800 96px ${DISPLAY}`), document.fonts?.load(`600 28px ${CORPO}`), document.fonts?.load(`300px ${CURSIVA}`)]); await document.fonts?.ready; } catch { /* sem fontes */ }

  let m = MODELOS_CARD.find((k) => k.id === d.modelo) ?? MODELOS_CARD[0];
  const corTime = d.corTime && /^#[0-9a-f]{6}$/i.test(d.corTime) ? d.corTime : '#1D4ED8';
  if (m.id === 'time') m = { ...m, base: [tom(corTime, -0.55), tom(corTime, -0.88)], cor: [tom(corTime, 0.25), corTime] };
  const r = sorteio([...(d.apelido + m.id)].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));

  fundo(x, m, W, H, r);

  // número gigante, apagado, atrás do atleta
  if (d.numero != null) {
    x.save(); x.globalAlpha = 0.06; x.fillStyle = m.metal[1]; x.textAlign = 'center';
    x.font = `800 760px ${DISPLAY}`; x.fillText(String(d.numero), W * 0.6, H * 0.78); x.restore();
  }

  // atleta: foto (família) com as bordas sumindo no fundo, ou a silhueta
  const baseAtleta = H - 330;
  const rec = d.recorteUrl ? await abrir(d.recorteUrl) : null;
  const foto = !rec && d.fotoUrl ? await abrir(d.fotoUrl) : null;
  if (rec) {
    // só o atleta: corta as sobras transparentes e põe de corpo inteiro, com brilho na cor do modelo
    const corpo = aparar(rec);
    // como pôster de atleta: grande, do peito/cintura para cima, saindo por baixo do card
    const cx = caixaDoAtleta(corpo.width, corpo.height, d.ajuste ?? { x: 0, y: 0, zoom: 1 });
    x.save(); x.shadowColor = m.cor[0]; x.shadowBlur = 45;
    x.drawImage(corpo, cx.x, cx.y, cx.w, cx.h); x.restore();
  } else if (foto) {
    const aw = 820, ah = 980, ax = W * 0.58 - aw / 2, ay = baseAtleta - ah + 120;
    const o = document.createElement('canvas'); o.width = aw; o.height = ah;
    const ox = o.getContext('2d')!;
    const s = Math.max(aw / foto.width, ah / foto.height);
    ox.drawImage(foto, (aw - foto.width * s) / 2, (ah - foto.height * s) / 4, foto.width * s, foto.height * s);
    // a foto vai sumindo em volta do atleta (elipse), e as bordas ganham a cor do modelo
    ox.globalCompositeOperation = 'source-atop';
    const tinta = ox.createRadialGradient(aw / 2, ah * 0.48, aw * 0.18, aw / 2, ah * 0.5, aw * 0.62);
    tinta.addColorStop(0, 'rgba(0,0,0,0)'); tinta.addColorStop(1, rgba(m.base[1], 0.85));
    ox.fillStyle = tinta; ox.fillRect(0, 0, aw, ah);
    ox.globalCompositeOperation = 'destination-in';
    ox.save(); ox.translate(aw / 2, ah * 0.5); ox.scale(1, ah / aw);
    const mk = ox.createRadialGradient(0, 0, aw * 0.22, 0, 0, aw * 0.5);
    mk.addColorStop(0, '#000'); mk.addColorStop(1, 'rgba(0,0,0,0)');
    ox.fillStyle = mk; ox.fillRect(-aw, -aw, aw * 2, aw * 2); ox.restore();
    x.save(); x.shadowColor = m.cor[0]; x.shadowBlur = 50; x.drawImage(o, ax, ay); x.restore();
  } else silhueta(x, W * 0.58, baseAtleta + 40, 780, m, d.numero);

  // escudo do time (esquerda, em cima)
  const escImg = d.escudoUrl ? await abrir(d.escudoUrl) : null;
  const esc = escImg ? semFundoLiso(escImg) : null;
  if (esc) {
    const w = 400, h = w * (esc.height / esc.width);
    x.save(); x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 30; x.drawImage(esc, 30, 150, w, Math.min(h, 480)); x.restore();
  } else escudoDesenhado(x, d.time ?? 'Time', corTime, m, 50, 150, 340);

  // nome como assinatura (a mesma letra da arte de campeão), à direita, em cima
  const palavras = d.apelido.trim().split(/\s+/);
  const linhas = palavras.length > 1 ? [palavras[0], palavras.slice(1).join(' ')] : [d.apelido.trim()];
  const larg = 600;
  let tn = linhas.length > 1 ? 230 : 300; x.font = `${tn}px ${CURSIVA}`;
  const maior = () => Math.max(...linhas.map((l) => x.measureText(l).width));
  while (maior() > larg && tn > 90) { tn -= 6; x.font = `${tn}px ${CURSIVA}`; }
  const passoN = tn * 0.62;
  {
    const nx = W - 50 - larg / 2, ny = (linhas.length > 1 ? 230 : 290);
    x.save(); x.translate(nx, ny); x.rotate(-0.12); x.textAlign = 'center';
    const ouro = x.createLinearGradient(0, -tn * 0.7, 0, tn * 0.3 + passoN * (linhas.length - 1));
    ouro.addColorStop(0, m.metal[0]); ouro.addColorStop(0.55, m.metal[1]); ouro.addColorStop(1, m.metal[2]);
    x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 22; x.fillStyle = ouro;
    linhas.forEach((l, i) => x.fillText(l, i && linhas.length > 1 ? tn * 0.12 : 0, i * passoN));
    const lw = maior(), base = passoN * (linhas.length - 1);
    x.lineCap = 'round'; x.strokeStyle = ouro;
    x.lineWidth = 7; x.beginPath(); x.moveTo(-lw * 0.42, base + tn * 0.2); x.quadraticCurveTo(0, base + tn * 0.08, lw * 0.38, base + tn * 0.24); x.stroke();
    x.lineWidth = 4; x.beginPath(); x.moveTo(lw * 0.36, base + tn * 0.23); x.quadraticCurveTo(lw * 0.42, base + tn * 0.25, lw * 0.44, base + tn * 0.21); x.stroke();
    x.restore();
  }
  const py = (linhas.length > 1 ? 230 : 290) + passoN * (linhas.length - 1) + tn * 0.45 + 40;
  if (d.posicao) {
    x.save(); x.fillStyle = rgba(m.metal[0], 0.9); x.textAlign = 'right'; x.font = `700 34px ${CORPO}`;
    x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 10;
    x.fillText(`${d.posicao.toUpperCase()}${d.numero != null ? '  ·  #' + d.numero : ''}`, W - 56, py - 40); x.restore();
  }

  // faixa de baixo: números da temporada
  const fy = H - 240;
  const gf = x.createLinearGradient(0, fy - 80, 0, H);
  gf.addColorStop(0, rgba(m.base[1], 0)); gf.addColorStop(0.35, rgba(m.base[1], 0.82)); gf.addColorStop(1, rgba(m.base[1], 0.96));
  x.fillStyle = gf; x.fillRect(0, fy - 80, W, H - fy + 80);
  const gl = x.createLinearGradient(80, 0, W - 80, 0);
  gl.addColorStop(0, rgba(m.metal[1], 0)); gl.addColorStop(0.5, m.metal[1]); gl.addColorStop(1, rgba(m.metal[1], 0));
  x.fillStyle = gl; x.fillRect(80, fy + 6, W - 160, 3);

  const itens: [string, number][] = [['JOGOS', d.jogos], ['GOLS', d.gols], ['ASSIST.', d.assistencias], ['CRAQUE', d.craque]];
  const passo = (W - 120) / 4;
  itens.forEach(([rot, n], i) => {
    const cx = 60 + passo * i + passo / 2;
    const gn = x.createLinearGradient(0, fy + 40, 0, fy + 116);
    gn.addColorStop(0, m.metal[0]); gn.addColorStop(1, m.metal[1]);
    textoMetal(x, String(n), cx, fy + 112, passo - 20, 96, m, 'center', gn as unknown as string);
    x.fillStyle = rgba(m.metal[0], 0.72); x.textAlign = 'center'; x.font = `800 24px ${CORPO}`; x.fillText(rot, cx, fy + 148);
  });
  x.fillStyle = rgba(m.metal[0], 0.62); x.textAlign = 'left'; x.font = `600 26px ${CORPO}`;
  x.fillText([d.time, d.categoria, `Temporada ${d.temporada}`].filter(Boolean).join(' · '), 60, H - 44);
  await desenharLogo(x, W - 130, H - 96, 80, 0.9);

  // moldura metálica fina
  const gm = x.createLinearGradient(0, 0, W, H);
  gm.addColorStop(0, m.metal[0]); gm.addColorStop(0.5, m.metal[2]); gm.addColorStop(1, m.metal[1]);
  x.strokeStyle = gm; x.lineWidth = 7; cantos(x, 14, 14, W - 28, H - 28, 30); x.stroke();
  x.strokeStyle = rgba(m.metal[1], 0.28); x.lineWidth = 2; cantos(x, 30, 30, W - 60, H - 60, 20); x.stroke();

  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/png'));
}
