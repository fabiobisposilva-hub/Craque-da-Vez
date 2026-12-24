/**
 * Arte do convite oficial do time (1080×1350), com a cara do time:
 * escudo grande no fundo, cores do time e a logo do Craque da Vez visível.
 * Funciona para qualquer escolinha: a paleta sai da cor cadastrada no time.
 */
import { desenharLogo } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TEXTO = 'Inter, system-ui, sans-serif';
const PADRAO = '#E8000B';

export interface DadosConvite { time: string; escudo?: string | null; cor?: string | null; categoria?: string | null; modalidade?: string | null; codigo: string; temporada?: number }

async function img(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); return i; } catch { return null; }
}
function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return Number.isNaN(n) ? [232, 0, 11] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mistura = (c: [number, number, number], alvo: number, k: number) => `rgb(${c.map((v) => Math.round(v + (alvo - v) * k)).join(',')})`;
const rgba = (c: [number, number, number], a: number) => `rgba(${c.join(',')},${a})`;
/** Cor clara (amarelo, branco…) pede texto escuro em cima. */
const clara = (c: [number, number, number]) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.72;

function caber(x: CanvasRenderingContext2D, t: string, max: number, fonte: (n: number) => string, n: number, min = 18) {
  x.font = fonte(n);
  while (x.measureText(t).width > max && n > min) { n -= 2; x.font = fonte(n); }
}

export async function gerarConvite(o: DadosConvite): Promise<Blob> {
  await Promise.all([document.fonts.load(`900 100px ${DISPLAY}`), document.fonts.load(`700 30px ${TEXTO}`)]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const cor = rgb(o.cor || PADRAO);
  const escura = mistura(cor, 0, 0.86), media = mistura(cor, 0, 0.55);
  const e = await img(o.escudo);

  // 1. Fundo: degradê na cor do time
  const fundo = x.createLinearGradient(0, 0, 0, H);
  fundo.addColorStop(0, media); fundo.addColorStop(0.45, escura); fundo.addColorStop(1, '#050505');
  x.fillStyle = fundo; x.fillRect(0, 0, W, H);

  // 2. Escudo gigante de fundo (marca-d'água)
  if (e) {
    const t = 1250, k = Math.min(t / e.width, t / e.height);
    x.save(); x.globalAlpha = 0.13;
    try { x.filter = 'grayscale(0.2) blur(2px)'; } catch { /* navegador sem filtro */ }
    x.drawImage(e, W / 2 - (e.width * k) / 2, 560 - (e.height * k) / 2, e.width * k, e.height * k);
    x.restore();
  }
  // vinheta + faixas diagonais na cor do time
  const vin = x.createRadialGradient(W / 2, 560, 200, W / 2, 560, 900);
  vin.addColorStop(0, 'rgba(0,0,0,0)'); vin.addColorStop(1, 'rgba(0,0,0,.65)');
  x.fillStyle = vin; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = 0.9; x.fillStyle = rgba(cor, 0.95);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(380, 0); x.lineTo(0, 300); x.fill();
  x.fillStyle = '#fff'; x.globalAlpha = 0.9;
  x.beginPath(); x.moveTo(380, 0); x.lineTo(410, 0); x.lineTo(0, 324); x.lineTo(0, 300); x.fill();
  x.restore();

  // 3. Topo: logo do Craque da Vez (sempre visível) e selo
  await desenharLogo(x, W - 250, 34, 200, 1);
  x.textAlign = 'left'; x.fillStyle = clara(cor) ? '#111' : '#fff';
  x.font = `900 40px ${DISPLAY}`; x.fillText('CONVITE', 48, 86);
  x.font = `900 40px ${DISPLAY}`; x.fillText('OFICIAL', 48, 128);

  // 4. Escudo em destaque com aro na cor do time
  const cy = 520, t = 340;
  const halo = x.createRadialGradient(W / 2, cy, 60, W / 2, cy, 330);
  halo.addColorStop(0, rgba(cor, 0.55)); halo.addColorStop(1, rgba(cor, 0));
  x.fillStyle = halo; x.fillRect(0, cy - 340, W, 680);
  x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 40; x.shadowOffsetY = 14;
  if (e) {
    const k = Math.min(t / e.width, t / e.height), w = e.width * k, h = e.height * k;
    x.beginPath(); x.roundRect(W / 2 - w / 2, cy - h / 2, w, h, 36); x.fillStyle = '#000'; x.fill();
    x.shadowColor = 'transparent'; x.clip(); x.drawImage(e, W / 2 - w / 2, cy - h / 2, w, h);
  } else {
    x.beginPath(); x.arc(W / 2, cy, t / 2, 0, Math.PI * 2); x.fillStyle = rgba(cor, 1); x.fill();
    x.shadowColor = 'transparent'; x.fillStyle = clara(cor) ? '#111' : '#fff'; x.textAlign = 'center';
    x.font = `900 ${t * 0.42}px ${DISPLAY}`; x.fillText(o.time.trim().slice(0, 2).toUpperCase(), W / 2, cy + t * 0.15);
  }
  x.restore();

  // 5. Nome do time, categoria e temporada
  x.textAlign = 'center';
  x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
  x.fillStyle = '#fff'; caber(x, o.time.toUpperCase(), W - 120, (n) => `900 ${n}px ${DISPLAY}`, 140, 60);
  x.fillText(o.time.toUpperCase(), W / 2, 845);
  x.restore();
  const cat = (o.categoria || 'Todas as categorias').toUpperCase();
  x.font = `900 60px ${DISPLAY}`;
  const cw = x.measureText(cat).width + 100;
  x.beginPath(); x.roundRect(W / 2 - cw / 2, 878, cw, 92, 46); x.fillStyle = rgba(cor, 1); x.fill();
  x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke();
  x.fillStyle = clara(cor) ? '#111' : '#fff'; x.fillText(cat, W / 2, 945);
  const sub = [o.modalidade && o.modalidade.toUpperCase(), `TEMPORADA ${o.temporada ?? new Date().getFullYear()}`].filter(Boolean).join('   •   ');
  x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `800 30px ${DISPLAY}`; x.fillText(sub, W / 2, 1018);

  // 6. Painel inferior: passos + código
  const py = 1060, ph = 250;
  x.beginPath(); x.roundRect(40, py, W - 80, ph, 30); x.fillStyle = 'rgba(0,0,0,.55)'; x.fill();
  x.lineWidth = 2; x.strokeStyle = rgba(cor, 0.8); x.stroke();
  const passos = [['TOQUE NO LINK', 'da mensagem'], ['CADASTRE', 'o atleta'], ['ACOMPANHE', 'jogos, gols e diário']];
  const colW = (W - 80 - 300) / 3;
  passos.forEach(([a, b], i) => {
    const px = 40 + colW / 2 + i * colW;
    x.beginPath(); x.arc(px, py + 70, 32, 0, Math.PI * 2); x.fillStyle = rgba(cor, 1); x.fill();
    x.fillStyle = clara(cor) ? '#111' : '#fff'; x.font = `900 40px ${DISPLAY}`; x.fillText(String(i + 1), px, py + 84);
    x.fillStyle = '#fff'; x.font = `900 28px ${DISPLAY}`; x.fillText(a, px, py + 150);
    x.fillStyle = 'rgba(255,255,255,.75)'; x.font = `600 21px ${TEXTO}`; x.fillText(b, px, py + 182);
  });
  // código
  const cx0 = W - 40 - 300;
  x.fillStyle = rgba(cor, 0.25); x.fillRect(cx0, py + 30, 2, ph - 60);
  x.fillStyle = 'rgba(255,255,255,.75)'; x.font = `700 20px ${TEXTO}`; x.fillText('CÓDIGO DO TIME', cx0 + 150, py + 92);
  x.fillStyle = '#fff'; caber(x, o.codigo, 250, (n) => `900 ${n}px ${DISPLAY}`, 66, 36); x.fillText(o.codigo, cx0 + 150, py + 160);
  x.fillStyle = rgba(cor, 1); x.fillRect(cx0 + 100, py + 182, 100, 6);

  // faixa final na cor do time
  x.fillStyle = rgba(cor, 1); x.fillRect(0, H - 12, W, 12);
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/png'));
}
