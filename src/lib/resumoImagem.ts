/**
 * Artes de envio no formato dashboard (resultado do jogo, resumo da categoria e "Meu jogo").
 * Só apelidos, sem posições. Na arte do atleta nunca aparecem nomes de outras crianças.
 */
import { desenharLogo } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TEXTO = 'Inter, system-ui, sans-serif';
const NAVY = '#01162C', CARTAO = '#0B2340', CARTAO2 = '#102C50', BORDA = 'rgba(255,255,255,.12)', MUTED = '#9FB3C8';
const VERMELHO = '#E8000B', OURO = '#F5C518';
const COR_RES = { V: '#2EAD5B', E: '#8A97A8', D: '#E0524F' } as const;

export interface Placar { time: string; escudoTime?: string | null; corTime?: string | null; adversario: string; escudoAdversario?: string | null; pro: number; contra: number; resultado: 'V' | 'E' | 'D'; extra?: string | null }
export interface Lista { titulo: string; itens: [string, string][] }
export interface DadosResumo {
  etiqueta: string; titulo: string; subtitulo?: string | null;
  placar?: Placar; kpis: [string, string][]; listas: Lista[]; rodape?: string;
  bolas?: ('V' | 'E' | 'D')[];
}

async function img(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); return i; } catch { return null; }
}
function caber(x: CanvasRenderingContext2D, t: string, max: number, fonte: (n: number) => string, n: number, min = 18) {
  x.font = fonte(n);
  while (x.measureText(t).width > max && n > min) { n -= 2; x.font = fonte(n); }
  return n;
}
function encurtar(x: CanvasRenderingContext2D, t: string, max: number) {
  if (x.measureText(t).width <= max) return t;
  while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
function caixa(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, cor = CARTAO, r = 22) {
  x.beginPath(); x.roundRect(px, py, w, h, r); x.fillStyle = cor; x.fill();
  x.lineWidth = 2; x.strokeStyle = BORDA; x.stroke();
}
function escudo(x: CanvasRenderingContext2D, e: HTMLImageElement | null, nome: string, cor: string | null | undefined, cx: number, cy: number, t: number) {
  if (e) { const k = Math.min(t / e.width, t / e.height); x.drawImage(e, cx - (e.width * k) / 2, cy - (e.height * k) / 2, e.width * k, e.height * k); return; }
  x.beginPath(); x.arc(cx, cy, t / 2, 0, Math.PI * 2); x.fillStyle = cor || CARTAO2; x.fill();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `900 ${t * 0.42}px ${DISPLAY}`; x.fillText(nome.trim().slice(0, 2).toUpperCase(), cx, cy + t * 0.15);
}

export async function gerarResumo(o: DadosResumo): Promise<Blob> {
  await Promise.all([document.fonts.load(`900 100px ${DISPLAY}`), document.fonts.load(`700 30px ${TEXTO}`)]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  // fundo
  x.fillStyle = NAVY; x.fillRect(0, 0, W, H);
  const brilho = x.createRadialGradient(W / 2, 0, 50, W / 2, 0, 900); brilho.addColorStop(0, 'rgba(232,0,11,.28)'); brilho.addColorStop(1, 'rgba(232,0,11,0)');
  x.fillStyle = brilho; x.fillRect(0, 0, W, H);
  x.fillStyle = VERMELHO; x.fillRect(0, 0, W, 10);

  // cabeçalho
  let y = 70;
  x.textAlign = 'left'; x.fillStyle = OURO; x.font = `800 30px ${DISPLAY}`; x.fillText(o.etiqueta.toUpperCase(), 60, y);
  y += 70; x.fillStyle = '#fff';
  const nt = caber(x, o.titulo.toUpperCase(), W - 120, (k) => `900 ${k}px ${DISPLAY}`, 76, 40); x.fillText(encurtar(x, o.titulo.toUpperCase(), W - 120), 60, y);
  void nt;
  if (o.subtitulo) { y += 46; x.fillStyle = MUTED; x.font = `600 30px ${TEXTO}`; x.fillText(encurtar(x, o.subtitulo, W - 120), 60, y); }
  y += 34;

  // placar
  if (o.placar) {
    const p = o.placar, ph = p.extra ? 300 : 270;
    caixa(x, 40, y, W - 80, ph);
    const [e1, e2] = await Promise.all([img(p.escudoTime), img(p.escudoAdversario)]);
    escudo(x, e1, p.time, p.corTime, 230, y + 100, 120); escudo(x, e2, p.adversario, null, W - 230, y + 100, 120);
    x.textAlign = 'center'; x.fillStyle = '#fff';
    for (const [nome, cx] of [[p.time, 230], [p.adversario, W - 230]] as const) {
      caber(x, nome, 300, (k) => `700 ${k}px ${TEXTO}`, 30, 18); x.fillText(encurtar(x, nome, 300), cx, y + 200);
    }
    x.font = `900 150px ${DISPLAY}`; x.fillText(`${p.pro}×${p.contra}`, W / 2, y + 150);
    x.beginPath(); x.roundRect(W / 2 - 70, y + 180, 140, 48, 24); x.fillStyle = COR_RES[p.resultado]; x.fill();
    x.fillStyle = '#fff'; x.font = `800 28px ${TEXTO}`; x.fillText({ V: 'VITÓRIA', E: 'EMPATE', D: 'DERROTA' }[p.resultado], W / 2, y + 214);
    if (p.extra) { x.fillStyle = OURO; x.font = `700 26px ${TEXTO}`; x.fillText(p.extra, W / 2, y + 270); }
    y += ph + 24;
  }

  // KPIs
  if (o.kpis.length) {
    const n = o.kpis.length, gap = 18, kw = (W - 80 - gap * (n - 1)) / n, kh = 140;
    o.kpis.forEach(([v, r], i) => {
      const kx = 40 + i * (kw + gap); caixa(x, kx, y, kw, kh);
      x.textAlign = 'center'; x.fillStyle = '#fff'; caber(x, v, kw - 20, (k) => `900 ${k}px ${DISPLAY}`, 70, 30); x.fillText(v, kx + kw / 2, y + 80);
      x.fillStyle = MUTED; x.font = `700 22px ${TEXTO}`; x.fillText(r.toUpperCase(), kx + kw / 2, y + 118);
    });
    y += kh + 24;
  }

  // últimos jogos (bolinhas)
  if (o.bolas?.length) {
    caixa(x, 40, y, W - 80, 120);
    x.textAlign = 'left'; x.fillStyle = MUTED; x.font = `800 24px ${DISPLAY}`; x.fillText('ÚLTIMOS JOGOS', 70, y + 68);
    o.bolas.slice(-5).forEach((r, i) => {
      const cx = 400 + i * 120; x.beginPath(); x.arc(cx, y + 60, 40, 0, Math.PI * 2); x.fillStyle = COR_RES[r]; x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `900 40px ${DISPLAY}`; x.fillText(r, cx, y + 74);
    });
    y += 144;
  }

  // listas (uma ou duas colunas)
  const listas = o.listas.filter((l) => l.itens.length);
  const fim = H - 150;
  if (listas.length) {
    const col = listas.length > 1 ? 2 : 1, gap = 18, lw = (W - 80 - gap * (col - 1)) / col;
    const linhas = Math.max(...listas.map((l) => l.itens.length));
    const alturaLinha = Math.min(76, (fim - y - 90) / Math.max(1, Math.ceil(listas.length / col) * linhas));
    let ly = y;
    for (let i = 0; i < listas.length; i += col) {
      const grupo = listas.slice(i, i + col);
      const lh = 80 + Math.max(...grupo.map((l) => l.itens.length)) * alturaLinha;
      grupo.forEach((l, k) => {
        const lx = 40 + k * (lw + gap); caixa(x, lx, ly, lw, lh);
        x.textAlign = 'left'; x.fillStyle = OURO; x.font = `800 28px ${DISPLAY}`; x.fillText(l.titulo.toUpperCase(), lx + 28, ly + 50);
        l.itens.forEach(([t, v], j) => {
          const iy = ly + 80 + j * alturaLinha + alturaLinha * 0.62;
          x.textAlign = 'left'; x.fillStyle = '#fff'; caber(x, t, lw - 130, (n) => `600 ${n}px ${TEXTO}`, Math.min(32, Math.round(alturaLinha * 0.6)), 14);
          x.fillText(encurtar(x, t, lw - 130), lx + 28, iy);
          x.textAlign = 'right'; x.font = `900 ${Math.min(40, Math.round(alturaLinha * 0.72))}px ${DISPLAY}`; x.fillText(v, lx + lw - 28, iy);
        });
      });
      ly += lh + 18;
    }
  }

  // rodapé
  x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `800 34px ${DISPLAY}`;
  x.fillText(o.rodape ?? 'PARABÉNS A TODOS OS ATLETAS! 💪', 60, H - 70);
  await desenharLogo(x, W - 120, H - 115, 90, 0.9);
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/png'));
}
