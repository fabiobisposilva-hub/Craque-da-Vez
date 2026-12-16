import { desenharLogo } from './artes';

/** Card do craque (Modo Pro): cartão dourado com borda branca, exportado em PNG. */
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const CORPO = 'Inter, Arial, sans-serif';
const OURO = '#F2C94C';
const TEXTO = '#3D2E00';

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
  try { await document.fonts?.ready; } catch { /* sem fontes */ }

  // borda branca + cartão dourado
  x.fillStyle = '#FFFFFF'; cantos(x, 0, 0, W, H, 48); x.fill();
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#F7DC82'); g.addColorStop(0.5, OURO); g.addColorStop(1, '#D9A92E');
  x.fillStyle = g; cantos(x, 18, 18, W - 36, H - 36, 36); x.fill();

  // número e posição (canto esquerdo), símbolo do app (canto direito)
  x.fillStyle = TEXTO; x.textAlign = 'left';
  x.font = `800 104px ${DISPLAY}`; x.fillText(d.numero != null ? String(d.numero) : '—', 60, 150);
  x.font = `800 34px ${CORPO}`; x.fillText((d.posicao ?? '').toUpperCase().slice(0, 14), 64, 196);
  await desenharLogo(x, W - 200, 52, 140, 0.95);

  // área da imagem
  const ix = 150, iy = 230, iw = W - 300, ih = 400;
  x.save(); cantos(x, ix, iy, iw, ih, 28); x.clip();
  x.fillStyle = 'rgba(61,46,0,0.12)'; x.fillRect(ix, iy, iw, ih);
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
  x.fillStyle = 'rgba(61,46,0,0.35)'; x.fillRect(90, 810, W - 180, 3);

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
