/**
 * Arte da convocação (1080×1350) nas cores do time: confronto, data, horário do jogo e de chegada,
 * local e a lista de convocados (camisa + apelido). Logo do Craque da Vez sempre visível.
 */
import { desenharLogo } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TEXTO = 'Inter, system-ui, sans-serif';

export interface DadosConvocacao {
  time: string; escudo?: string | null; cor?: string | null; adversario: string; escudoAdversario?: string | null;
  categoria?: string | null; competicao?: string | null; data: string; horaJogo: string; chegada?: string | null; local?: string | null;
  convocados: { nome: string; numero: number | null }[]; observacao?: string | null;
}

async function img(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); return i; } catch { return null; }
}
function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return Number.isNaN(n) ? [232, 0, 11] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mistura = (c: number[], alvo: number, k: number) => `rgb(${c.map((v) => Math.round(v + (alvo - v) * k)).join(',')})`;
const rgba = (c: number[], a: number) => `rgba(${c.join(',')},${a})`;
const clara = (c: number[]) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.72;
function caber(x: CanvasRenderingContext2D, t: string, max: number, fonte: (n: number) => string, n: number, min = 16) {
  x.font = fonte(n);
  while (x.measureText(t).width > max && n > min) { n -= 2; x.font = fonte(n); }
}
function encurtar(x: CanvasRenderingContext2D, t: string, max: number) {
  if (x.measureText(t).width <= max) return t;
  while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
function escudo(x: CanvasRenderingContext2D, e: HTMLImageElement | null, nome: string, cor: number[], cx: number, cy: number, t: number) {
  x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 24; x.shadowOffsetY = 8;
  if (e) {
    const k = Math.min(t / e.width, t / e.height), w = e.width * k, h = e.height * k;
    x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, 22); x.fillStyle = '#000'; x.fill();
    x.shadowColor = 'transparent'; x.clip(); x.drawImage(e, cx - w / 2, cy - h / 2, w, h);
  } else {
    x.beginPath(); x.arc(cx, cy, t / 2, 0, Math.PI * 2); x.fillStyle = rgba(cor, 1); x.fill();
    x.shadowColor = 'transparent'; x.fillStyle = clara(cor) ? '#111' : '#fff'; x.textAlign = 'center';
    x.font = `900 ${t * 0.4}px ${DISPLAY}`; x.fillText(nome.trim().slice(0, 2).toUpperCase(), cx, cy + t * 0.14);
  }
  x.restore();
}

export async function gerarConvocacao(o: DadosConvocacao): Promise<Blob> {
  await Promise.all([document.fonts.load(`900 100px ${DISPLAY}`), document.fonts.load(`700 30px ${TEXTO}`)]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const cor = rgb(o.cor || '#E8000B'), txtCor = clara(cor) ? '#111' : '#fff';
  const [e1, e2] = await Promise.all([img(o.escudo), img(o.escudoAdversario)]);

  // fundo nas cores do time + escudo de marca-d'água
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mistura(cor, 0, 0.5)); g.addColorStop(0.4, mistura(cor, 0, 0.85)); g.addColorStop(1, '#050505');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (e1) {
    const t = 1100, k = Math.min(t / e1.width, t / e1.height);
    x.save(); x.globalAlpha = 0.08; x.drawImage(e1, W / 2 - (e1.width * k) / 2, 420 - (e1.height * k) / 2, e1.width * k, e1.height * k); x.restore();
  }
  x.save(); x.fillStyle = rgba(cor, 1);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(470, 0); x.lineTo(410, 150); x.lineTo(0, 150); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(470, 0); x.lineTo(492, 0); x.lineTo(432, 150); x.lineTo(410, 150); x.fill();
  x.restore();
  x.textAlign = 'left'; x.fillStyle = txtCor;
  x.font = `900 66px ${DISPLAY}`; x.fillText('CONVOCAÇÃO', 46, 92);
  x.font = `800 26px ${DISPLAY}`; x.fillText([o.categoria, o.competicao].filter(Boolean).join(' · ').toUpperCase(), 48, 128);
  await desenharLogo(x, W - 210, 24, 170, 1);

  // confronto
  const cy = 300;
  escudo(x, e1, o.time, cor, 230, cy, 170); escudo(x, e2, o.adversario, [60, 70, 85], W - 230, cy, 170);
  x.textAlign = 'center'; x.fillStyle = '#fff';
  for (const [n, cx] of [[o.time, 230], [o.adversario, W - 230]] as const) { caber(x, n.toUpperCase(), 330, (k) => `900 ${k}px ${DISPLAY}`, 44, 24); x.fillText(encurtar(x, n.toUpperCase(), 330), cx, cy + 135); }
  x.font = `900 90px ${DISPLAY}`; x.fillStyle = rgba(cor, 1); x.fillText('VS', W / 2, cy + 30);

  // infos
  const iy = 480, gap = 16, bw = (W - 80 - gap * 2) / 3;
  ([['DATA', o.data], ['JOGO', o.horaJogo], ['CHEGADA', o.chegada || '—']] as const).forEach(([r, v], i) => {
    const bx = 40 + i * (bw + gap);
    x.beginPath(); x.roundRect(bx, iy, bw, 118, 20); x.fillStyle = i === 2 ? rgba(cor, 1) : 'rgba(0,0,0,.5)'; x.fill();
    x.textAlign = 'center'; x.fillStyle = i === 2 ? txtCor : 'rgba(255,255,255,.7)'; x.font = `800 24px ${DISPLAY}`; x.fillText(r, bx + bw / 2, iy + 38);
    x.fillStyle = i === 2 ? txtCor : '#fff'; caber(x, v.toUpperCase(), bw - 24, (k) => `900 ${k}px ${DISPLAY}`, 54, 26); x.fillText(v.toUpperCase(), bx + bw / 2, iy + 96);
  });
  let y = iy + 140;
  if (o.local) {
    x.beginPath(); x.roundRect(40, y, W - 80, 64, 18); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill();
    x.textAlign = 'left'; x.fillStyle = rgba(cor, 1); x.font = `900 28px ${DISPLAY}`; x.fillText('LOCAL', 66, y + 42);
    x.fillStyle = '#fff'; x.font = `600 28px ${TEXTO}`; x.fillText(encurtar(x, o.local, W - 260), 160, y + 42);
    y += 84;
  }

  // convocados
  const n = o.convocados.length, cols = 2, linhas = Math.ceil(n / cols);
  const fim = H - (o.observacao ? 140 : 90);
  const lh = Math.min(86, (fim - y - 80) / Math.max(1, linhas));
  x.beginPath(); x.roundRect(40, y, W - 80, 64 + linhas * lh + 10, 24); x.fillStyle = 'rgba(0,0,0,.55)'; x.fill();
  x.lineWidth = 2; x.strokeStyle = rgba(cor, 0.7); x.stroke();
  x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `900 38px ${DISPLAY}`; x.fillText(`CONVOCADOS (${n})`, 70, y + 50);
  const cw = (W - 80 - 60) / cols;
  o.convocados.forEach((a, i) => {
    const col = Math.floor(i / linhas), lin = i % linhas;
    const ax = 70 + col * cw, ay = y + 64 + lin * lh + lh / 2;
    const r = Math.min(30, lh * 0.38);
    x.beginPath(); x.arc(ax + r, ay, r, 0, Math.PI * 2); x.fillStyle = rgba(cor, 1); x.fill();
    x.textAlign = 'center'; x.fillStyle = txtCor; x.font = `900 ${r * 1.15}px ${DISPLAY}`; x.fillText(a.numero != null ? String(a.numero) : '•', ax + r, ay + r * 0.4);
    x.textAlign = 'left'; x.fillStyle = '#fff'; caber(x, a.nome.toUpperCase(), cw - r * 2 - 30, (k) => `800 ${k}px ${DISPLAY}`, Math.min(46, lh * 0.58), 18);
    x.fillText(encurtar(x, a.nome.toUpperCase(), cw - r * 2 - 30), ax + r * 2 + 16, ay + lh * 0.18);
  });

  // observação + rodapé
  if (o.observacao) {
    x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.9)'; x.font = `600 26px ${TEXTO}`;
    x.fillText(encurtar(x, '📌 ' + o.observacao, W - 100), W / 2, H - 70);
  }
  x.fillStyle = rgba(cor, 1); x.fillRect(0, H - 12, W, 12);
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/png'));
}
