/**
 * Arte de campeão no estilo "pôster de clube": atleta recortado na frente, nome em letra cursiva atrás,
 * escudo do time como papel de parede. Tudo é montado no celular.
 */
import { desenharLogo, type Colocacao } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const CURSIVA = '"Ms Madi", "Brush Script MT", cursive';

const TITULOS: Record<Colocacao, { texto: string; cores: [string, string, string] }> = {
  campeao: { texto: 'CAMPEÃO', cores: ['#FFF4C9', '#F2C14E', '#B07A16'] },
  vice: { texto: 'VICE-CAMPEÃO', cores: ['#FFFFFF', '#DCE3EC', '#8E9AAB'] },
  terceiro: { texto: '3º LUGAR', cores: ['#FFE6D2', '#D9A27A', '#8F5430'] },
};

async function img(src: Blob | string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try {
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.src = typeof src === 'string' ? src : URL.createObjectURL(src);
    await i.decode(); return i;
  } catch { return null; }
}
function rgb(hex: string) {
  const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mistura(hex: string, alvo: number, f: number) {
  return `rgb(${rgb(hex).map((v) => Math.round(v + (alvo - v) * f)).join(',')})`;
}
function sorteio(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** Faixa vertical do atleta (frações da altura), na altura pedida, sumindo embaixo. */
function pedaco(r: HTMLImageElement, y0: number, y1: number, altura: number, some = 1) {
  const sy = r.height * y0, sh = r.height * (y1 - y0); const k = altura / sh; const w = r.width * k;
  const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(altura);
  const cc = c.getContext('2d')!; cc.drawImage(r, 0, sy, r.width, sh, 0, 0, w, altura);
  if (some < 1) {
    cc.globalCompositeOperation = 'destination-out';
    const g = cc.createLinearGradient(0, altura * some, 0, altura); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    cc.fillStyle = g; cc.fillRect(0, 0, w, altura);
  }
  return c;
}

export async function gerarArteCampeaoRecorte(o: {
  recorte: Blob; apelido: string; time: string; categoria?: string | null; campeonato: string; temporada: number;
  colocacao: Colocacao; escudoTime?: string | null; corTime?: string | null;
}): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`900 230px ${DISPLAY}`), document.fonts.load(`800 60px ${DISPLAY}`), document.fonts.load(`300px ${CURSIVA}`),
  ]).catch(() => {});
  const cor = /^#[0-9a-f]{3,6}$/i.test(o.corTime ?? '') ? o.corTime! : '#FF7A00';
  const [rec, esc] = await Promise.all([img(o.recorte), img(o.escudoTime)]);
  if (!rec) throw new Error('Não consegui abrir o recorte da foto.');
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;

  // fundo na cor do time
  const g = x.createRadialGradient(W * 0.55, H * 0.35, 40, W * 0.5, H * 0.45, 1100);
  g.addColorStop(0, mistura(cor, 255, 0.18)); g.addColorStop(0.45, mistura(cor, 0, 0.25)); g.addColorStop(1, mistura(cor, 0, 0.85));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = sorteio(5);
  x.save(); x.globalAlpha = 0.07; x.strokeStyle = '#fff';
  for (let i = 0; i < 140; i++) {
    x.lineWidth = 1 + r() * 2; x.beginPath(); const px = r() * W, py = r() * H; x.moveTo(px, py);
    x.bezierCurveTo(px + r() * 200 - 100, py + r() * 200 - 100, px + r() * 300 - 150, py + r() * 300 - 150, px + r() * 400 - 200, py + r() * 400 - 200); x.stroke();
  }
  x.restore();

  // escudo do time cobrindo o fundo, como papel de parede
  if (esc) {
    x.save(); x.globalAlpha = 0.2; x.imageSmoothingQuality = 'high';
    const k = Math.max((W * 1.25) / esc.width, (H * 1.08) / esc.height);
    x.drawImage(esc, W / 2 - (esc.width * k) / 2, H * 0.5 - (esc.height * k) / 2, esc.width * k, esc.height * k);
    x.restore();
  }

  // rosto grande, clarinho, ao fundo
  // nunca amplia o rosto do fundo além do que a foto aguenta (senão ele borra)
  const f = pedaco(rec, 0, 0.58, Math.min(900, rec.height * 0.58 * 1.25), 0.55);
  x.save(); x.globalAlpha = 0.32; x.globalCompositeOperation = 'luminosity'; x.drawImage(f, W * 0.68 - f.width / 2, 150); x.restore();
  x.save(); x.globalAlpha = 0.18; x.drawImage(f, W * 0.68 - f.width / 2, 150); x.restore();

  // título + campeonato
  const tit = TITULOS[o.colocacao];
  x.textAlign = 'center';
  let t = 230; x.font = `900 ${t}px ${DISPLAY}`;
  while (x.measureText(tit.texto).width > W - 80 && t > 80) { t -= 6; x.font = `900 ${t}px ${DISPLAY}`; }
  const gt = x.createLinearGradient(0, 225 - t * 0.8, 0, 225);
  gt.addColorStop(0, tit.cores[0]); gt.addColorStop(0.5, tit.cores[1]); gt.addColorStop(1, tit.cores[2]);
  x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 26; x.fillStyle = gt; x.fillText(tit.texto, W / 2, 225); x.restore();
  const camp = `${o.campeonato} ${o.temporada}`.toUpperCase();
  let tc = 58; x.font = `800 ${tc}px ${DISPLAY}`;
  while (x.measureText(camp).width > W - 100 && tc > 28) { tc -= 3; x.font = `800 ${tc}px ${DISPLAY}`; }
  x.save(); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 12; x.fillText(camp, W / 2, 292); x.restore();

  // nome em letra cursiva, inclinado, atrás do atleta
  const nome = o.apelido.trim().split(/\s+/).map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
  // nome de duas palavras vai em duas linhas, para o atleta não cobrir metade dele
  const palavras = nome.split(' ');
  const linhas = palavras.length > 1 ? [palavras[0], palavras.slice(1).join(' ')] : [nome];
  const larg = linhas.length > 1 ? W * 0.7 : W * 0.84;
  let tn = linhas.length > 1 ? 380 : 560; x.font = `${tn}px ${CURSIVA}`;
  const maior = () => Math.max(...linhas.map((l) => x.measureText(l).width));
  while (maior() > larg && tn > 120) { tn -= 8; x.font = `${tn}px ${CURSIVA}`; }
  const passo = tn * 0.62;
  // foto de grupo (mais larga): as crianças ficam grandes no meio e o nome vai na frente, embaixo
  const grupo = rec.width / rec.height > 0.62;
  const assinatura = (nx: number, ny: number) => {
  x.save(); x.translate(nx, ny - passo * (linhas.length - 1) * 0.6); x.rotate(-0.16);
  x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 22; x.fillStyle = '#FFF6EA';
  linhas.forEach((l, i) => x.fillText(l, i && linhas.length > 1 ? tn * 0.12 : 0, i * passo));
  const lw = maior(), base = passo * (linhas.length - 1);
  x.lineCap = 'round'; x.strokeStyle = '#FFF6EA';
  x.lineWidth = 9; x.beginPath(); x.moveTo(-lw * 0.42, base + tn * 0.2); x.quadraticCurveTo(0, base + tn * 0.08, lw * 0.38, base + tn * 0.24); x.stroke();
  x.lineWidth = 5; x.beginPath(); x.moveTo(lw * 0.36, base + tn * 0.23); x.quadraticCurveTo(lw * 0.42, base + tn * 0.25, lw * 0.44, base + tn * 0.21); x.stroke();
  x.restore();
  };
  if (!grupo) assinatura(linhas.length > 1 ? W * 0.62 : W * 0.56, 880);

  // atleta de corpo inteiro, na frente do nome
  const alto = grupo ? Math.min(1000, (rec.height / rec.width) * W * 0.9) : Math.min(1000, (rec.height / rec.width) * 620);
  const corpo = pedaco(rec, 0, 1, alto);
  const cx = grupo ? W / 2 : Math.max(corpo.width / 2 + 10, W * 0.3);
  x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 35; x.drawImage(corpo, cx - corpo.width / 2, H - 20 - corpo.height); x.restore();
  if (grupo) { x.font = `${tn}px ${CURSIVA}`; assinatura(W * 0.5, H - 230); }

  // time que jogou
  x.textAlign = 'right'; const bx = W - 46, by = H - 290;
  if (esc) {
    const k = Math.min(150 / esc.width, 110 / esc.height);
    x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 14; x.imageSmoothingQuality = 'high';
    x.drawImage(esc, bx - esc.width * k, by + 110 - esc.height * k, esc.width * k, esc.height * k); x.restore();
  }
  const time = o.time.toUpperCase();
  let tt = 78; x.font = `900 ${tt}px ${DISPLAY}`;
  while (x.measureText(time).width > 460 && tt > 36) { tt -= 4; x.font = `900 ${tt}px ${DISPLAY}`; }
  x.save(); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 14; x.fillText(time, bx, by + 190);
  if (o.categoria) { x.font = `800 44px ${DISPLAY}`; x.fillStyle = mistura(cor, 255, 0.75); x.fillText(o.categoria.toUpperCase(), bx, by + 238); }
  x.restore();

  await desenharLogo(x, 40, H - 24 - 114, 130, 0.85);

  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/jpeg', 0.92));
}
