/**
 * Arte do convite oficial do time (1080×1350), no padrão das artes do app:
 * logo do Craque da Vez, escudo do time, categoria e código.
 */
import { desenharLogo } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TEXTO = 'Inter, system-ui, sans-serif';
const NAVY = '#01162C', CARTAO = '#0B2340', BORDA = 'rgba(255,255,255,.12)', MUTED = '#9FB3C8';
const VERMELHO = '#E8000B', OURO = '#F5C518';

export interface DadosConvite { time: string; escudo?: string | null; cor?: string | null; categoria?: string | null; modalidade?: string | null; codigo: string; temporada?: number }

async function img(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); return i; } catch { return null; }
}
function caber(x: CanvasRenderingContext2D, t: string, max: number, fonte: (n: number) => string, n: number, min = 18) {
  x.font = fonte(n);
  while (x.measureText(t).width > max && n > min) { n -= 2; x.font = fonte(n); }
}
function caixa(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r = 26) {
  x.beginPath(); x.roundRect(px, py, w, h, r); x.fillStyle = CARTAO; x.fill();
  x.lineWidth = 2; x.strokeStyle = BORDA; x.stroke();
}

export async function gerarConvite(o: DadosConvite): Promise<Blob> {
  await Promise.all([document.fonts.load(`900 100px ${DISPLAY}`), document.fonts.load(`700 30px ${TEXTO}`)]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.fillStyle = NAVY; x.fillRect(0, 0, W, H);
  const brilho = x.createRadialGradient(W / 2, 430, 60, W / 2, 430, 760);
  brilho.addColorStop(0, (o.cor || VERMELHO) + '55'); brilho.addColorStop(1, 'rgba(1,22,44,0)');
  x.fillStyle = brilho; x.fillRect(0, 0, W, H);
  // listras diagonais discretas
  x.save(); x.globalAlpha = 0.05; x.fillStyle = '#fff';
  for (let i = -H; i < W; i += 90) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + 40, H); x.lineTo(i + 40 + H * 0.6, 0); x.lineTo(i + H * 0.6, 0); x.fill(); }
  x.restore();
  x.fillStyle = VERMELHO; x.fillRect(0, 0, W, 12);

  // logo do app
  await desenharLogo(x, W / 2 - 130, 44, 260, 1);

  // selo
  x.textAlign = 'center';
  x.fillStyle = OURO; x.font = `800 34px ${DISPLAY}`; x.fillText('★  CONVITE OFICIAL  ★', W / 2, 362);

  // escudo do time
  const e = await img(o.escudo);
  const cy = 520, t = 260;
  x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 30;
  if (e) {
    const k = Math.min(t / e.width, t / e.height), w = e.width * k, h = e.height * k;
    x.beginPath(); x.roundRect(W / 2 - w / 2, cy - h / 2, w, h, 28); x.fillStyle = NAVY; x.fill();
    x.shadowBlur = 0; x.clip(); x.drawImage(e, W / 2 - w / 2, cy - h / 2, w, h);
  }
  else {
    x.beginPath(); x.arc(W / 2, cy, t / 2, 0, Math.PI * 2); x.fillStyle = o.cor || VERMELHO; x.fill();
    x.shadowBlur = 0; x.fillStyle = '#fff'; x.font = `900 ${t * 0.42}px ${DISPLAY}`; x.fillText(o.time.trim().slice(0, 2).toUpperCase(), W / 2, cy + t * 0.15);
  }
  x.restore();

  // nome + categoria
  x.fillStyle = '#fff'; caber(x, o.time.toUpperCase(), W - 140, (n) => `900 ${n}px ${DISPLAY}`, 104, 50);
  x.fillText(o.time.toUpperCase(), W / 2, 770);
  const cat = (o.categoria || 'Todas as categorias').toUpperCase();
  x.font = `900 56px ${DISPLAY}`;
  const cw = x.measureText(cat).width + 90;
  x.beginPath(); x.roundRect(W / 2 - cw / 2, 805, cw, 86, 43); x.fillStyle = o.cor || VERMELHO; x.fill();
  x.fillStyle = '#fff'; x.fillText(cat, W / 2, 868);
  const sub = o.modalidade ? o.modalidade[0].toUpperCase() + o.modalidade.slice(1) : '';
  x.fillStyle = MUTED; x.font = `600 30px ${TEXTO}`; x.fillText(sub, W / 2, 940);

  // como entrar
  caixa(x, 60, 985, W - 120, 200);
  const passos = [['Toque no link', 'da mensagem'], ['Cadastre', 'o atleta'], ['Jogos, gols e', 'diário no app']];
  passos.forEach(([l1, l2], i) => {
    const px = 60 + (W - 120) / 6 + i * ((W - 120) / 3);
    x.beginPath(); x.arc(px, 1045, 30, 0, Math.PI * 2); x.fillStyle = VERMELHO; x.fill();
    x.fillStyle = '#fff'; x.font = `900 38px ${DISPLAY}`; x.fillText(String(i + 1), px, 1058);
    x.font = `600 26px ${TEXTO}`; x.fillText(l1, px, 1115); x.fillText(l2, px, 1148);
  });

  // código
  x.textAlign = 'left'; x.fillStyle = MUTED; x.font = `700 24px ${TEXTO}`; x.fillText('CÓDIGO DO TIME', 60, 1250);
  x.fillStyle = '#fff'; x.font = `900 64px ${DISPLAY}`; x.fillText(o.codigo.split('').join(' '), 60, 1310);
  x.textAlign = 'right'; x.fillStyle = '#fff'; x.font = `800 34px ${DISPLAY}`; x.fillText(`TEMPORADA ${o.temporada ?? new Date().getFullYear()}`, W - 60, 1300);
  x.fillStyle = VERMELHO; x.fillRect(W - 200, 1318, 140, 6);
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/png'));
}
