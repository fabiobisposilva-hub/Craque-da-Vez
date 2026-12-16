import { desenharLogo } from './artes';

/** Card do craque (Modo Pro): cartão dourado com borda branca, exportado em PNG. */
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const CORPO = 'Inter, Arial, sans-serif';

/** Os modelos de card: cores do fundo, do texto e um desenho de fundo. */
export interface ModeloCard { id: string; nome: string; fundo: [string, string, string]; texto: string; borda: string; desenho: 'liso' | 'listras' | 'diagonal' | 'pontos' | 'raios' | 'ondas' }
export const MODELOS_CARD: ModeloCard[] = [
  { id: 'ouro', nome: 'Ouro', fundo: ['#F7DC82', '#F2C94C', '#D9A92E'], texto: '#3D2E00', borda: '#FFFFFF', desenho: 'liso' },
  { id: 'prata', nome: 'Prata', fundo: ['#F4F6F8', '#C9D1DA', '#9AA6B2'], texto: '#1F2933', borda: '#FFFFFF', desenho: 'diagonal' },
  { id: 'bronze', nome: 'Bronze', fundo: ['#F0C29A', '#C9814B', '#8A4F2A'], texto: '#2B1607', borda: '#FFFFFF', desenho: 'liso' },
  { id: 'noite', nome: 'Noite', fundo: ['#1B2B4B', '#0E1A33', '#050B18'], texto: '#F2C94C', borda: '#F2C94C', desenho: 'pontos' },
  { id: 'vermelho', nome: 'Vermelho craque', fundo: ['#FF5A63', '#E5202E', '#9E0F1A'], texto: '#FFFFFF', borda: '#FFFFFF', desenho: 'raios' },
  { id: 'time', nome: 'Cor do time', fundo: ['#5B8DEF', '#1D4ED8', '#0B2A7A'], texto: '#FFFFFF', borda: '#FFFFFF', desenho: 'listras' },
  { id: 'neon', nome: 'Neon', fundo: ['#111111', '#0A0A0A', '#000000'], texto: '#39FF88', borda: '#39FF88', desenho: 'diagonal' },
  { id: 'retro', nome: 'Retrô', fundo: ['#F6EBD2', '#EAD8B1', '#D4BC8A'], texto: '#4A2E12', borda: '#4A2E12', desenho: 'listras' },
  { id: 'gelo', nome: 'Gelo', fundo: ['#FFFFFF', '#DDF1FF', '#9CD3F5'], texto: '#0B3B5C', borda: '#FFFFFF', desenho: 'ondas' },
  { id: 'diamante', nome: 'Diamante', fundo: ['#7F5AF0', '#4C2BB5', '#16C2B5'], texto: '#FFFFFF', borda: '#FFFFFF', desenho: 'raios' },
];

/** Um tom de cor misturado com branco (p > 0) ou preto (p < 0). */
function tom(hex: string, p: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(p >= 0 ? v + (255 - v) * p : v * (1 + p)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function desenharFundo(x: CanvasRenderingContext2D, m: ModeloCard, W: number, H: number) {
  x.save();
  x.globalAlpha = 0.1; x.strokeStyle = m.texto; x.fillStyle = m.texto; x.lineWidth = 14;
  if (m.desenho === 'listras') for (let px = -40; px < W; px += 70) x.fillRect(px, 0, 28, H);
  if (m.desenho === 'diagonal') for (let k = -H; k < W; k += 60) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + H, H); x.stroke(); }
  if (m.desenho === 'pontos') for (let py = 30; py < H; py += 36) for (let px = 30; px < W; px += 36) { x.beginPath(); x.arc(px, py, 3, 0, Math.PI * 2); x.fill(); }
  if (m.desenho === 'raios') { x.globalAlpha = 0.08; for (let a = 0; a < 24; a += 2) { x.beginPath(); x.moveTo(W / 2, 430); x.arc(W / 2, 430, H, (a * Math.PI) / 12, ((a + 1) * Math.PI) / 12); x.closePath(); x.fill(); } }
  if (m.desenho === 'ondas') { x.lineWidth = 6; for (let py = 60; py < H; py += 70) { x.beginPath(); for (let px = 0; px <= W; px += 10) x.lineTo(px, py + Math.sin(px / 40) * 14); x.stroke(); } }
  x.restore();
}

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
  /** Só quando quem gera o card é da família. Senão, vai a inicial do apelido. */
  fotoUrl?: string | null;
  /** Modelo do card (padrão: ouro). */
  modelo?: string;
  /** Cor do time, usada no modelo "Cor do time". */
  corTime?: string | null;
}

async function abrir(url: string): Promise<HTMLImageElement | null> {
  try { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = url; await img.decode(); return img; } catch { return null; }
}

function cantos(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
}

export async function gerarCard(d: DadosCard): Promise<Blob> {
  const W = 720, H = 1000;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  try { await Promise.all([document.fonts?.load(`800 96px ${DISPLAY}`), document.fonts?.load(`600 28px ${CORPO}`)]); await document.fonts?.ready; } catch { /* sem fontes */ }

  let m = MODELOS_CARD.find((k) => k.id === d.modelo) ?? MODELOS_CARD[0];
  if (m.id === 'time' && d.corTime && /^#[0-9a-f]{6}$/i.test(d.corTime)) {
    const cor = d.corTime;
    const claro = ['#FFFFFF', '#FFC928'].includes(cor.toUpperCase()) || parseInt(cor.slice(1, 3), 16) * 0.3 + parseInt(cor.slice(3, 5), 16) * 0.59 + parseInt(cor.slice(5, 7), 16) * 0.11 > 170;
    m = { ...m, fundo: [tom(cor, 0.3), cor, tom(cor, -0.45)], texto: claro ? '#14213D' : '#FFFFFF' };
  }
  const OURO = m.fundo[1];
  const TEXTO = m.texto;

  // borda + cartão no modelo escolhido
  x.fillStyle = m.borda; cantos(x, 0, 0, W, H, 48); x.fill();
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, m.fundo[0]); g.addColorStop(0.5, OURO); g.addColorStop(1, m.fundo[2]);
  x.fillStyle = g; cantos(x, 18, 18, W - 36, H - 36, 36); x.fill();
  x.save(); cantos(x, 18, 18, W - 36, H - 36, 36); x.clip(); desenharFundo(x, m, W, H); x.restore();

  // número e posição (canto esquerdo), símbolo do app (canto direito)
  x.fillStyle = TEXTO; x.textAlign = 'left';
  x.font = `800 104px ${DISPLAY}`; x.fillText(d.numero != null ? String(d.numero) : '—', 60, 150);
  x.font = `800 34px ${CORPO}`; x.fillText((d.posicao ?? '').toUpperCase().slice(0, 14), 64, 196);
  await desenharLogo(x, W - 200, 52, 140, 0.95);

  // área da imagem
  const ix = 150, iy = 230, iw = W - 300, ih = 400;
  x.save(); cantos(x, ix, iy, iw, ih, 28); x.clip();
  x.globalAlpha = 0.14; x.fillStyle = TEXTO; x.fillRect(ix, iy, iw, ih); x.globalAlpha = 1;
  const foto = d.fotoUrl ? await abrir(d.fotoUrl) : null;
  if (foto) {
    const s = Math.max(iw / foto.width, ih / foto.height);
    const fw = foto.width * s, fh = foto.height * s;
    x.drawImage(foto, ix + (iw - fw) / 2, iy + (ih - fh) / 3, fw, fh);
  } else {
    x.fillStyle = TEXTO; x.textAlign = 'center';
    x.font = `800 240px ${DISPLAY}`; x.fillText((d.apelido.trim()[0] ?? '?').toUpperCase(), W / 2, iy + ih / 2 + 85);
  }
  x.restore();

  // apelido e linha do time
  x.fillStyle = TEXTO; x.textAlign = 'center';
  let tam = 96; x.font = `800 ${tam}px ${DISPLAY}`;
  const nome = d.apelido.toUpperCase();
  while (x.measureText(nome).width > W - 120 && tam > 48) { tam -= 4; x.font = `800 ${tam}px ${DISPLAY}`; }
  x.fillText(nome, W / 2, 730);
  x.font = `600 28px ${CORPO}`;
  x.fillText([d.time, d.categoria, String(d.temporada)].filter(Boolean).join(' · '), W / 2, 776);

  // separador
  x.globalAlpha = 0.4; x.fillStyle = TEXTO; x.fillRect(90, 810, W - 180, 3); x.globalAlpha = 1;

  // números
  const itens: [string, number][] = [['JOG', d.jogos], ['GOL', d.gols], ['AST', d.assistencias], ['CRQ', d.craque]];
  const passo = (W - 120) / 4;
  itens.forEach(([rot, n], i) => {
    const cx = 60 + passo * i + passo / 2;
    x.fillStyle = TEXTO; x.textAlign = 'center';
    x.font = `800 76px ${DISPLAY}`; x.fillText(String(n), cx, 900);
    x.font = `800 24px ${CORPO}`; x.fillText(rot, cx, 936);
  });

  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/png'));
}
