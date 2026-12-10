/** Cartazes de jogo no estilo "dia de jogo": atleta recortado sobre cenário com as cores do time. */
import { desenharLogo } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const CORPO = 'Inter, Arial, sans-serif';

export type EstiloCartaz = 'impacto' | 'dourado' | 'duelo' | 'mono' | 'nome' | 'energia';
export interface DadosCartaz {
  recorte: Blob; apelido: string; numero?: number | null; time: string; escudoTime?: string | null; corTime?: string | null;
  adversario: string; escudoAdversario?: string | null; corAdversario?: string | null; dataHora: string; local?: string | null;
  campeonato?: string | null; fase?: string | null; categoria?: string | null;
}

async function img(src: Blob | string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try {
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.src = typeof src === 'string' ? src : URL.createObjectURL(src);
    await i.decode(); return i;
  } catch { return null; }
}
function fonte(x: CanvasRenderingContext2D, peso: number, tam: number, fam = DISPLAY) { x.font = `${peso} ${tam}px ${fam}`; }
function caber(x: CanvasRenderingContext2D, t: string, max: number, peso: number, tam: number, fam = DISPLAY) {
  let n = tam; fonte(x, peso, n, fam);
  while (x.measureText(t).width > max && n > 20) { n -= 4; fonte(x, peso, n, fam); }
  return n;
}
function rgba(hex: string, a: number) {
  const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function quandoTexto(iso: string) {
  const d = new Date(iso);
  return {
    semana: d.toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0].toUpperCase(),
    dia: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    hora: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'H'),
  };
}
const nomeFase = (f?: string | null) => (f === 'final' ? 'FINAL' : f === 'semifinal' ? 'SEMIFINAL' : f === 'quartas' ? 'QUARTAS' : f === 'oitavas' ? 'OITAVAS' : f === 'terceiro' ? 'DISPUTA DE 3º' : 'DIA DE JOGO');

function escudo(x: CanvasRenderingContext2D, i: HTMLImageElement | null, nome: string, cx: number, cy: number, r: number, cor: string) {
  x.save(); x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 24;
  x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.restore();
  x.strokeStyle = cor; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
  if (i) { const k = Math.min((r * 1.45) / i.width, (r * 1.45) / i.height); x.drawImage(i, cx - (i.width * k) / 2, cy - (i.height * k) / 2, i.width * k, i.height * k); }
  else { x.fillStyle = cor; fonte(x, 800, r * 0.8); x.textAlign = 'center'; x.fillText(nome.slice(0, 2).toUpperCase(), cx, cy + r * 0.28); }
}

/** Desenha o atleta recortado (parte de cima do corpo), com brilho de contorno. */
function atleta(x: CanvasRenderingContext2D, r: HTMLImageElement, cx: number, base: number, altura: number, brilho: string, fracao = 0.68) {
  const sh = r.height * fracao; const k = altura / sh; const w = r.width * k;
  const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(altura);
  const cc = c.getContext('2d')!; cc.drawImage(r, 0, 0, r.width, sh, 0, 0, w, altura);
  // some embaixo (o corpo "sai" do cartaz)
  cc.globalCompositeOperation = 'destination-out';
  const g = cc.createLinearGradient(0, altura * 0.72, 0, altura); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  cc.fillStyle = g; cc.fillRect(0, 0, w, altura);
  x.save(); x.shadowColor = brilho; x.shadowBlur = 40; x.drawImage(c, cx - w / 2, base - altura); x.restore();
  x.drawImage(c, cx - w / 2, base - altura);
}

function raios(x: CanvasRenderingContext2D, cx: number, cy: number, cor: string, n = 18, alcance = 1400) {
  x.save(); x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; const l = 0.05;
    x.fillStyle = rgba(cor, i % 2 ? 0.05 : 0.1);
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a - l) * alcance, cy + Math.sin(a - l) * alcance); x.lineTo(cx + Math.cos(a + l) * alcance, cy + Math.sin(a + l) * alcance); x.fill();
  }
  x.restore();
}
function pontinhos(x: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, cor: string) {
  x.save(); x.fillStyle = cor;
  for (let yy = y0; yy < y0 + h; yy += 18) for (let xx = x0; xx < x0 + w; xx += 18) {
    const t = (xx - x0) / w; const r = 1 + t * 4; x.beginPath(); x.arc(xx + ((yy / 18) % 2) * 9, yy, r, 0, Math.PI * 2); x.fill();
  }
  x.restore();
}

/** Recorta uma faixa vertical do atleta (frações da altura), escala para `altura` e apaga o pé da imagem. */
function pedaco(r: HTMLImageElement, y0: number, y1: number, altura: number, some = 0.75) {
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
function tingir(c: HTMLCanvasElement, cor: string, a: number) {
  const cc = c.getContext('2d')!; cc.globalCompositeOperation = 'source-atop'; cc.fillStyle = rgba(cor, a); cc.fillRect(0, 0, c.width, c.height); return c;
}
function sorteio(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function clarear(hex: string, f: number) {
  const h = hex.replace('#', ''); const n = parseInt(h, 16); const m = (v: number) => Math.round(v + (255 - v) * f);
  return `rgb(${m((n >> 16) & 255)},${m((n >> 8) & 255)},${m(n & 255)})`;
}
function escurecer(hex: string, f: number) {
  const h = hex.replace('#', ''); const n = parseInt(h, 16); const m = (v: number) => Math.round(v * (1 - f));
  return `rgb(${m((n >> 16) & 255)},${m((n >> 8) & 255)},${m(n & 255)})`;
}
/** Escudo "solto" (sem fundo), como nos cartazes de clube. */
function escudoLivre(x: CanvasRenderingContext2D, i: HTMLImageElement | null, nome: string, cx: number, cy: number, tam: number) {
  x.save(); x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 16; x.imageSmoothingQuality = 'high';
  // logos largos (ex.: 400×150) ganham mais largura para não ficarem miúdos
  if (i) { const k = Math.min((tam * 1.45) / i.width, tam / i.height); x.drawImage(i, cx - (i.width * k) / 2, cy - (i.height * k) / 2, i.width * k, i.height * k); }
  else { x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, tam / 2, 0, Math.PI * 2); x.fill(); x.fillStyle = '#222'; fonte(x, 800, tam * 0.4); x.textAlign = 'center'; x.fillText(nome.slice(0, 2).toUpperCase(), cx, cy + tam * 0.14); }
  x.restore();
}
function mesExtenso(iso: string) { return new Date(iso).toLocaleDateString('pt-BR', { month: 'long' }).toUpperCase(); }

function blob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/jpeg', 0.92));
}

export async function gerarCartaz(o: DadosCartaz, estilo: EstiloCartaz): Promise<Blob> {
  await Promise.all([document.fonts.load(`800 120px ${DISPLAY}`), document.fonts.load(`700 40px ${CORPO}`)]).catch(() => {});
  const [rec, eT, eA] = await Promise.all([img(o.recorte), img(o.escudoTime), img(o.escudoAdversario)]);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const cor = o.corTime ?? '#E5202E';
  const corAdv = o.corAdversario ?? '#1C6DD0';
  const q = quandoTexto(o.dataHora);
  const fase = nomeFase(o.fase);
  const nome = o.apelido.toUpperCase();

  if (estilo === 'impacto') {
    // fundo escuro com faixas diagonais na cor do time
    const g = x.createRadialGradient(W * 0.6, H * 0.35, 50, W * 0.5, H * 0.4, 1000); g.addColorStop(0, rgba(cor, 0.55)); g.addColorStop(0.5, '#0A1628'); g.addColorStop(1, '#03080F');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    raios(x, W * 0.58, H * 0.32, cor);
    x.save(); x.translate(W / 2, H / 2); x.rotate(-0.32);
    [[-520, 140, 0.9], [-330, 40, 0.5], [380, 90, 0.75], [520, 26, 0.4]].forEach(([px, lw, a]) => { x.fillStyle = rgba(cor, a); x.fillRect(px, -1200, lw, 2400); });
    x.fillStyle = 'rgba(229,32,46,0.85)'; x.fillRect(-420, -1200, 22, 2400);
    x.restore();
    pontinhos(x, 0, 0, W, 300, 'rgba(255,255,255,0.06)');
    // palavra gigante atrás
    x.save(); x.textAlign = 'center'; caber(x, fase, W - 40, 800, 380);
    x.globalAlpha = 0.18; x.fillStyle = '#fff'; x.fillText(fase, W / 2, 500);
    x.globalAlpha = 1; x.lineWidth = 3; x.strokeStyle = rgba('#FFFFFF', 0.55); x.strokeText(fase, W / 2, 500); x.restore();
    if (rec) atleta(x, rec, W * 0.6, 1000, 880, rgba(cor, 0.9));
    // nome e número na lateral
    x.save(); x.translate(110, 960); x.rotate(-Math.PI / 2); x.textAlign = 'left';
    fonte(x, 800, 150); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 20; x.fillText(nome, 0, 0);
    x.restore();
    if (o.numero != null) { x.textAlign = 'right'; fonte(x, 800, 200); x.fillStyle = rgba(cor, 0.95); x.fillText(String(o.numero), W - 50, 980); }
    // faixa inferior inclinada
    const fy = 1000;
    x.save(); x.beginPath(); x.moveTo(0, fy + 40); x.lineTo(W, fy - 30); x.lineTo(W, H); x.lineTo(0, H); x.closePath();
    const gf = x.createLinearGradient(0, fy, 0, H); gf.addColorStop(0, '#0B1B30'); gf.addColorStop(1, '#02060C'); x.fillStyle = gf; x.fill();
    x.strokeStyle = cor; x.lineWidth = 8; x.beginPath(); x.moveTo(0, fy + 40); x.lineTo(W, fy - 30); x.stroke(); x.restore();
    escudo(x, eT, o.time, 170, fy + 120, 82, cor);
    escudo(x, eA, o.adversario, W - 170, fy + 110, 82, corAdv);
    x.textAlign = 'center'; fonte(x, 800, 70); x.fillStyle = cor; x.fillText('X', W / 2, fy + 75);
    fonte(x, 800, 66); x.fillStyle = '#fff'; x.fillText(`${q.semana} ${q.dia}`, W / 2, fy + 155);
    fonte(x, 800, 96); x.fillStyle = cor; x.fillText(q.hora, W / 2, fy + 245);
    const inf = [o.campeonato, o.local].filter(Boolean).join('  ·  ').toUpperCase();
    caber(x, inf, W - 80, 600, 28, CORPO); x.fillStyle = '#C9D3E2'; x.fillText(inf, W / 2, H - 36);
    await desenharLogo(x, 40, 34, 150, 0.9);
  } else if (estilo === 'dourado') {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120D02'); g.addColorStop(0.5, '#1E1504'); g.addColorStop(1, '#050301');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // holofote
    const s = x.createRadialGradient(W * 0.66, 200, 20, W * 0.66, 520, 700); s.addColorStop(0, 'rgba(255,220,140,0.55)'); s.addColorStop(1, 'rgba(255,220,140,0)');
    x.fillStyle = s; x.fillRect(0, 0, W, H);
    raios(x, W * 0.66, 120, '#E9C46A', 22);
    // confete dourado
    for (let i = 0; i < 90; i++) { const px = (i * 97) % W, py = (i * 151) % 900; x.save(); x.translate(px, py); x.rotate(i); x.fillStyle = i % 3 ? 'rgba(233,196,106,0.7)' : 'rgba(255,255,255,0.6)'; x.fillRect(-6, -2, 12, 4); x.restore(); }
    if (rec) atleta(x, rec, W * 0.68, 1130, 1020, 'rgba(255,210,120,0.9)', 0.75);
    // texto à esquerda
    x.textAlign = 'left';
    const gt = x.createLinearGradient(0, 260, 0, 600); gt.addColorStop(0, '#FFF1C1'); gt.addColorStop(0.5, '#E9C46A'); gt.addColorStop(1, '#A8761E');
    fonte(x, 800, 70); x.fillStyle = '#fff'; x.fillText(o.fase === 'final' ? 'GRANDE' : 'É DIA DE', 60, 300);
    caber(x, fase, 560, 800, 230); x.fillStyle = gt; x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 20; x.fillText(fase, 52, 500); x.shadowBlur = 0;
    fonte(x, 800, 110); x.fillStyle = '#fff'; x.fillText(nome, 60, 640);
    fonte(x, 600, 30, CORPO); x.fillStyle = '#E9C46A'; x.fillText([o.time, o.categoria].filter(Boolean).join(' · ').toUpperCase(), 62, 690);
    escudo(x, eT, o.time, 130, 800, 66, '#E9C46A');
    fonte(x, 800, 54); x.fillStyle = '#E9C46A'; x.textAlign = 'center'; x.fillText('X', 250, 818);
    escudo(x, eA, o.adversario, 370, 800, 66, '#E9C46A');
    x.textAlign = 'left';
    // faixa de data
    x.fillStyle = 'rgba(233,196,106,0.95)'; x.beginPath(); x.moveTo(0, 1150); x.lineTo(W, 1110); x.lineTo(W, 1250); x.lineTo(0, 1290); x.fill();
    x.fillStyle = '#1A1300'; fonte(x, 800, 64); x.fillText(`${q.semana} · ${q.dia}`, 60, 1232);
    x.textAlign = 'right'; fonte(x, 800, 96); x.fillText(q.hora, W - 50, 1225);
    x.textAlign = 'center'; const inf = [o.campeonato, o.local].filter(Boolean).join('  ·  ').toUpperCase();
    caber(x, inf, W - 80, 600, 28, CORPO); x.fillStyle = '#E9C46A'; x.fillText(inf, W / 2, H - 22);
    await desenharLogo(x, W - 190, 30, 150, 0.85);
  } else if (estilo === 'duelo') {
    // duelo: metade de cada cor, corte diagonal
    x.fillStyle = cor; x.beginPath(); x.moveTo(0, 0); x.lineTo(W * 0.62, 0); x.lineTo(W * 0.38, H); x.lineTo(0, H); x.fill();
    x.fillStyle = corAdv; x.beginPath(); x.moveTo(W * 0.62, 0); x.lineTo(W, 0); x.lineTo(W, H); x.lineTo(W * 0.38, H); x.fill();
    const v = x.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(0,0,0,0.15)'); v.addColorStop(0.6, 'rgba(0,0,0,0.35)'); v.addColorStop(1, 'rgba(0,0,0,0.85)');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
    pontinhos(x, 0, 0, W, H, 'rgba(255,255,255,0.05)');
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(W * 0.62 - 6, 0); x.lineTo(W * 0.62 + 6, 0); x.lineTo(W * 0.38 + 6, H); x.lineTo(W * 0.38 - 6, H); x.fill();
    escudo(x, eT, o.time, 190, 210, 120, '#fff');
    escudo(x, eA, o.adversario, W - 190, 210, 120, '#fff');
    x.textAlign = 'center'; fonte(x, 800, 120); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 20; x.fillText('X', W / 2, 270); x.shadowBlur = 0;
    if (rec) atleta(x, rec, W / 2, 1060, 800, 'rgba(255,255,255,0.8)');
    caber(x, nome, W - 160, 800, 170); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,0.7)'; x.shadowBlur = 24; x.fillText(nome, W / 2, 1010); x.shadowBlur = 0;
    fonte(x, 800, 46); x.fillStyle = '#E9C46A'; x.fillText(`${fase} · ${(o.campeonato ?? '').toUpperCase()}`, W / 2, 1090);
    fonte(x, 800, 84); x.fillStyle = '#fff'; x.fillText(`${q.semana} ${q.dia} · ${q.hora}`, W / 2, 1190);
    if (o.local) { fonte(x, 600, 30, CORPO); x.fillStyle = '#E3E9F2'; x.fillText(o.local.toUpperCase(), W / 2, 1245); }
    await desenharLogo(x, W / 2 - 65, 30, 130, 0.9);
    x.textAlign = 'center';
    fonte(x, 800, 28); x.fillStyle = '#C9D3E2'; x.fillText('CRAQUE DA VEZ', W / 2, H - 28);
  } else if (estilo === 'mono') {
    // cor do time em tela cheia, arquibancada clara ao fundo, título no topo entre os escudos
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, clarear(cor, 0.25)); g.addColorStop(0.55, cor); g.addColorStop(1, escurecer(cor, 0.15));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // arquibancadas em perspectiva
    x.save(); x.globalAlpha = 0.16; x.strokeStyle = '#fff';
    for (let i = 0; i < 16; i++) { const y = 380 + i * 26; x.lineWidth = 3; x.beginPath(); x.moveTo(0, y - 120 + i * 6); x.lineTo(W * 0.36, y); x.stroke(); x.beginPath(); x.moveTo(W, y - 120 + i * 6); x.lineTo(W * 0.64, y); x.stroke(); }
    x.restore();
    [[W * 0.15, 330], [W * 0.85, 330]].forEach(([lx, ly]) => { const l = x.createRadialGradient(lx, ly, 5, lx, ly, 380); l.addColorStop(0, 'rgba(255,255,255,0.55)'); l.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = l; x.fillRect(0, 0, W, H); });
    if (rec) { const p = pedaco(rec, 0, 0.64, 1060, 0.7); x.save(); x.shadowColor = 'rgba(0,0,0,0.35)'; x.shadowBlur = 40; x.drawImage(p, W / 2 - p.width / 2 + 10, 1300 - p.height); x.restore(); }
    // névoa clara embaixo
    const n = x.createLinearGradient(0, 960, 0, H); n.addColorStop(0, rgba('#FFFFFF', 0)); n.addColorStop(0.6, rgba('#FFFFFF', 0.35)); n.addColorStop(1, rgba('#FFFFFF', 0.55));
    x.fillStyle = n; x.fillRect(0, 960, W, H - 960);
    escudoLivre(x, eT, o.time, 150, 175, 200);
    escudoLivre(x, eA, o.adversario, W - 150, 175, 200);
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,0.25)'; x.shadowBlur = 14;
    const titulo = o.fase === 'final' ? 'GRANDE FINAL' : fase;
    caber(x, titulo, 470, 800, 112); x.fillText(titulo, W / 2, 175);
    fonte(x, 700, 40); x.fillText(nome + (o.numero != null ? ` · ${o.numero}` : ''), W / 2, 235);
    x.fillStyle = escurecer(cor, 0.55); x.shadowColor = 'rgba(255,255,255,0.5)'; x.shadowBlur = 10;
    fonte(x, 800, 62); x.fillText(`${q.semana} · ${q.dia.slice(0, 2)} ${mesExtenso(o.dataHora)} · ${q.hora}`, W / 2, 1215);
    fonte(x, 700, 30, CORPO); x.fillText([o.campeonato, o.local].filter(Boolean).join('  ·  ').toUpperCase(), W / 2, 1262);
    x.shadowBlur = 0;
    await desenharLogo(x, W / 2 - 55, 1272, 110, 0.85);
  } else if (estilo === 'nome') {
    // fundo escuro, nome gigante atrás, rosto grande "fantasma" e o corpo inteiro na frente
    const g = x.createRadialGradient(W * 0.5, H * 0.35, 40, W * 0.5, H * 0.5, 1000); g.addColorStop(0, escurecer(cor, 0.35)); g.addColorStop(0.55, '#14110E'); g.addColorStop(1, '#050505');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const rnd = sorteio(7);
    x.save(); x.globalAlpha = 0.06; x.fillStyle = '#fff';
    for (let i = 0; i < 260; i++) x.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 40, 1 + rnd() * 3);
    x.restore();
    x.save(); x.textAlign = 'center'; caber(x, nome, W - 30, 800, 430);
    x.fillStyle = rgba(cor, 0.28); x.fillText(nome, W / 2, 470);
    x.lineWidth = 4; x.strokeStyle = rgba('#FFFFFF', 0.35); x.strokeText(nome, W / 2, 470); x.restore();
    if (rec) {
      const f = tingir(pedaco(rec, 0, rec.height / rec.width > 2.2 ? 0.6 : 0.85, 1100, 0.6), cor, 0.3);
      x.save(); x.globalAlpha = 0.7; x.drawImage(f, W / 2 - f.width / 2 - 60, 0); x.restore();
      if (o.numero != null) { x.textAlign = 'center'; fonte(x, 800, 300); x.lineWidth = 6; x.strokeStyle = rgba('#FFFFFF', 0.75); x.strokeText(String(o.numero), W * 0.82, 660); }
      const c2 = pedaco(rec, 0, 1, 640, 1);
      x.save(); x.shadowColor = rgba(cor, 0.9); x.shadowBlur = 35; x.drawImage(c2, W * 0.78 - c2.width / 2, H - 20 - c2.height); x.restore();
    }
    escudoLivre(x, eT, o.time, 150, 905, 180);
    fonte(x, 800, 60); x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 12; x.fillText('X', 300, 927); x.shadowBlur = 0;
    escudoLivre(x, eA, o.adversario, 450, 905, 180);
    // bloco de informação à esquerda
    x.textAlign = 'left'; x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 16;
    fonte(x, 700, 30, CORPO); x.fillStyle = rgba(cor, 1); x.fillText(`${o.fase === 'final' ? 'GRANDE FINAL' : fase} · ${(o.campeonato ?? '').toUpperCase()}`, 56, 1040);
    fonte(x, 800, 96); x.fillStyle = '#fff'; x.fillText(o.time.toUpperCase(), 52, 1130);
    fonte(x, 700, 52); x.fillText(`VS ${o.adversario.toUpperCase()}`, 56, 1190);
    fonte(x, 800, 44); x.fillStyle = rgba(cor, 1); x.fillText(`${q.semana} ${q.dia} · ${q.hora}`, 56, 1250);
    if (o.local) { fonte(x, 500, 26, CORPO); x.fillStyle = '#D6D6D6'; x.fillText(o.local.toUpperCase(), 56, 1292); }
    x.shadowBlur = 0;
    await desenharLogo(x, 44, 36, 130, 0.85);
  } else {
    // energia: fumaça, raios e brilho atrás; rosto grande em cima e o lance inteiro embaixo
    x.fillStyle = '#070303'; x.fillRect(0, 0, W, H);
    const rnd = sorteio(11);
    for (let i = 0; i < 40; i++) { const px = rnd() * W, py = rnd() * H, r = 120 + rnd() * 320; const f = x.createRadialGradient(px, py, 0, px, py, r); f.addColorStop(0, rgba(cor, 0.22 + rnd() * 0.15)); f.addColorStop(1, rgba(cor, 0)); x.fillStyle = f; x.fillRect(0, 0, W, H); }
    const luz = x.createRadialGradient(W * 0.55, 380, 10, W * 0.55, 420, 620); luz.addColorStop(0, 'rgba(255,240,200,0.7)'); luz.addColorStop(0.35, rgba(cor, 0.45)); luz.addColorStop(1, rgba(cor, 0)); x.fillStyle = luz; x.fillRect(0, 0, W, H);
    // raios
    x.save(); x.globalCompositeOperation = 'lighter'; x.strokeStyle = clarear(cor, 0.6); x.shadowColor = cor; x.shadowBlur = 25;
    for (let k = 0; k < 6; k++) { let px = rnd() * W, py = rnd() * 300; x.lineWidth = 2 + rnd() * 3; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 9; j++) { px += (rnd() - 0.5) * 120; py += 30 + rnd() * 50; x.lineTo(px, py); } x.stroke(); }
    x.restore();
    x.save(); x.fillStyle = clarear(cor, 0.7); for (let i = 0; i < 160; i++) { x.globalAlpha = rnd() * 0.8; x.beginPath(); x.arc(rnd() * W, rnd() * H, rnd() * 3, 0, Math.PI * 2); x.fill(); } x.restore();
    if (rec) {
      const f = pedaco(rec, 0, rec.height / rec.width > 2.2 ? 0.6 : 0.85, 1060, 0.65);
      x.save(); x.shadowColor = rgba(cor, 1); x.shadowBlur = 50; x.drawImage(f, W * 0.56 - f.width / 2, 0); x.restore();
      x.drawImage(f, W * 0.56 - f.width / 2, 0);
      const c2 = pedaco(rec, 0, 1, 560, 1);
      x.save(); x.shadowColor = 'rgba(255,230,180,0.9)'; x.shadowBlur = 30; x.drawImage(c2, 200 - c2.width / 2, H - 30 - c2.height); x.restore();
    }
    const base = x.createLinearGradient(0, 960, 0, H); base.addColorStop(0, 'rgba(0,0,0,0)'); base.addColorStop(1, 'rgba(0,0,0,0.85)'); x.fillStyle = base; x.fillRect(0, 960, W, H - 960);
    x.textAlign = 'center'; const cx = W * 0.64;
    const gt = x.createLinearGradient(0, 1000, 0, 1110); gt.addColorStop(0, '#FFF1C1'); gt.addColorStop(0.5, '#E9C46A'); gt.addColorStop(1, '#A8761E');
    x.shadowColor = 'rgba(0,0,0,0.7)'; x.shadowBlur = 18;
    caber(x, o.fase === 'final' ? 'GRANDE FINAL' : fase, 640, 800, 120); x.fillStyle = gt; x.fillText(o.fase === 'final' ? 'GRANDE FINAL' : fase, cx, 1065);
    escudoLivre(x, eT, o.time, cx - 175, 1158, 150); escudoLivre(x, eA, o.adversario, cx + 175, 1158, 150);
    fonte(x, 800, 64); x.fillStyle = '#fff'; x.fillText('X', cx, 1180);
    fonte(x, 800, 58); x.fillText(`${q.semana} ${q.dia} · ${q.hora}`, cx, 1290);
    fonte(x, 600, 26, CORPO); x.fillStyle = '#E6D3B0'; x.fillText([o.campeonato, o.local].filter(Boolean).join('  ·  ').toUpperCase(), cx, 1330);
    x.shadowBlur = 0;
    await desenharLogo(x, W - 180, 30, 140, 0.85);
    x.textAlign = 'left'; fonte(x, 800, 44); x.fillStyle = '#fff'; x.fillText(nome + (o.numero != null ? ` ${o.numero}` : ''), 40, 70);
  }
  return blob(c);
}
