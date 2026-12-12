/**
 * Chamada do jogo no estilo "estádio": sem foto, com os escudos, o campeonato e o dia/horário.
 * As cores vêm do time da criança e o escudo dele vira papel de parede.
 */
import { desenharLogo } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const CURSIVA = '"Ms Madi", "Brush Script MT", cursive';
const OURO = '#F5C518';

export interface DadosChamada {
  time: string; escudoTime?: string | null; corTime?: string | null;
  adversario: string; escudoAdversario?: string | null;
  dataHora: string; local?: string | null; campeonato?: string | null; fase?: string | null; categoria?: string | null;
}

async function img(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); return i; } catch { return null; }
}
function sorteio(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function caber(x: CanvasRenderingContext2D, t: string, max: number, fonte: (n: number) => string, n: number, min = 20) {
  x.font = fonte(n);
  while (x.measureText(t).width > max && n > min) { n -= 3; x.font = fonte(n); }
  return n;
}
function encurtar(x: CanvasRenderingContext2D, t: string, max: number) {
  if (x.measureText(t).width <= max) return t;
  while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

const FASES: Record<string, [string, string, string]> = {
  final: ['Dia de', 'Grande Final', 'FINAL'],
  semifinal: ['Dia de', 'Semifinal', 'SEMIFINAL'],
  quartas: ['Dia de', 'Quartas', 'QUARTAS DE FINAL'],
  oitavas: ['Dia de', 'Oitavas', 'OITAVAS DE FINAL'],
  terceiro: ['Disputa', 'de 3º lugar', 'DISPUTA DE 3º'],
};

export async function gerarChamadaJogo(o: DadosChamada): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`100px ${CURSIVA}`), document.fonts.load(`900 100px ${DISPLAY}`),
    document.fonts.load(`italic 900 100px ${DISPLAY}`), document.fonts.load(`800 40px ${DISPLAY}`),
  ]).catch(() => {});
  const cor = /^#[0-9a-f]{6}$/i.test(o.corTime ?? '') ? o.corTime! : /^#[0-9a-f]{3}$/i.test(o.corTime ?? '') ? '#' + o.corTime!.slice(1).split('').map((c) => c + c).join('') : '#FF7A00';
  const rgb = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  /** mistura a cor do time com preto (alvo 0) ou branco (alvo 255) */
  const mix = (f: number, alvo: number, a = 1) => {
    const c = rgb.map((v) => Math.round(v + (alvo - v) * f));
    return a < 1 ? `rgba(${c.join(',')},${a})` : `rgb(${c.join(',')})`;
  };
  const clara = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 > 170;

  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const rr = sorteio(7);
  const [e1, e2] = await Promise.all([img(o.escudoTime), img(o.escudoAdversario)]);

  // ---- estádio nas cores do time
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mix(0.72, 0)); g.addColorStop(0.55, mix(0.22, 0)); g.addColorStop(1, mix(0.7, 0));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.moveTo(0, 560); x.quadraticCurveTo(W / 2, 470, W, 560); x.lineTo(W, 900); x.lineTo(0, 900); x.fill();
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${rr() * 0.08})`; x.fillRect(rr() * W, 580 + rr() * 300, 2, 2); }
  for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? mix(0.38, 0) : mix(0.28, 0); x.fillRect(0, 880 + i * 50, W, 50); }
  const gv = x.createLinearGradient(0, 860, 0, H);
  gv.addColorStop(0, 'rgba(0,0,0,.55)'); gv.addColorStop(0.3, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,.7)');
  x.fillStyle = gv; x.fillRect(0, 860, W, H - 860);
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 4;
  x.beginPath(); x.ellipse(W / 2, 1000, 380, 70, 0, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(0, 1000); x.lineTo(W, 1000); x.stroke();
  // refletores
  for (const bx of [150, W - 150]) {
    const by = 420;
    x.save(); x.globalCompositeOperation = 'lighter';
    const fe = x.createRadialGradient(bx, by, 10, bx, by, 520);
    fe.addColorStop(0, mix(0.6, 255, 0.55)); fe.addColorStop(0.25, mix(0.2, 255, 0.18)); fe.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = fe; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
      const px = bx - 80 + i * 40, py = by - 50 + j * 34;
      const l = x.createRadialGradient(px, py, 0, px, py, 22);
      l.addColorStop(0, 'rgba(255,255,230,1)'); l.addColorStop(1, 'rgba(255,255,200,0)');
      x.fillStyle = l; x.fillRect(px - 22, py - 22, 44, 44);
    }
    x.restore();
  }
  x.save(); x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 10; i++) {
    x.fillStyle = mix(0.5, 255, 0.035 + rr() * 0.03); x.beginPath();
    const ox = rr() < 0.5 ? 0 : W, topo = W / 2 + rr() * 600 - 300;
    x.moveTo(ox, 300 + rr() * 200); x.lineTo(topo, 0); x.lineTo(topo + 80, 0); x.fill();
  }
  x.restore();
  for (let i = 0; i < 70; i++) {
    x.save(); x.translate(rr() * W, rr() * 700); x.rotate(rr() * 3);
    x.fillStyle = rr() < 0.7 ? OURO : '#FFFFFF'; x.globalAlpha = 0.6 + rr() * 0.4; x.fillRect(-6, -3, 12 + rr() * 8, 6); x.restore();
  }
  // escudo do time da criança como papel de parede
  if (e1) {
    x.save(); x.globalAlpha = 0.16; x.imageSmoothingQuality = 'high';
    const k = Math.max((W * 1.25) / e1.width, (H * 1.08) / e1.height);
    x.drawImage(e1, W / 2 - (e1.width * k) / 2, H * 0.5 - (e1.height * k) / 2, e1.width * k, e1.height * k);
    x.restore();
  }

  // ---- título na letra cursiva (a mesma do nome na arte de campeão)
  const [t1, t2, faixa] = FASES[o.fase ?? ''] ?? ['Dia de', 'Jogo', (o.categoria || 'DIA DE JOGO').toUpperCase()];
  const cursiva = (t: string, cx: number, y: number, max: number, n: number, c1: string, c2: string) => {
    n = caber(x, t, max, (k) => `${k}px ${CURSIVA}`, n);
    x.save(); x.translate(cx, y); x.rotate(-0.08); x.textAlign = 'center';
    x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
    const gt = x.createLinearGradient(0, -n * 0.7, 0, n * 0.1); gt.addColorStop(0, c1); gt.addColorStop(1, c2);
    x.fillStyle = gt; x.fillText(t, 0, 0); x.restore();
    return n;
  };
  cursiva(t1, W * 0.34, 175, W * 0.55, 220, '#FFE45C', '#F2A900');
  const n2 = cursiva(t2, W / 2 + 20, 345, W - 90, 260, '#FFFFFF', '#E2E2E2');
  // traço embaixo, como uma assinatura
  x.save(); x.translate(W / 2 + 20, 345); x.rotate(-0.08); x.lineCap = 'round'; x.strokeStyle = '#F5C518';
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 10;
  x.font = `${n2}px ${CURSIVA}`; const lw = Math.min(x.measureText(t2).width, W - 90);
  x.lineWidth = 7; x.beginPath(); x.moveTo(-lw * 0.42, n2 * 0.16); x.quadraticCurveTo(0, n2 * 0.06, lw * 0.4, n2 * 0.2); x.stroke();
  x.restore();

  // ---- escudo do campeonato no meio
  {
    const w = 360, h = 400, cx = W / 2, cy = 620;
    x.save(); x.translate(cx, cy);
    const forma = () => {
      x.beginPath(); x.moveTo(-w / 2, -h / 2 + 40); x.lineTo(-w / 2 + 50, -h / 2); x.lineTo(w / 2 - 50, -h / 2); x.lineTo(w / 2, -h / 2 + 40);
      x.lineTo(w / 2, h * 0.12); x.quadraticCurveTo(w / 2 - 20, h * 0.38, 0, h / 2); x.quadraticCurveTo(-w / 2 + 20, h * 0.38, -w / 2, h * 0.12); x.closePath();
    };
    x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 30; forma();
    const gb = x.createLinearGradient(0, -h / 2, 0, h / 2); gb.addColorStop(0, '#FFE27A'); gb.addColorStop(0.5, '#D9A20E'); gb.addColorStop(1, '#8C5E00');
    x.fillStyle = gb; x.fill(); x.shadowBlur = 0;
    x.scale(0.93, 0.93); forma();
    const gi = x.createLinearGradient(0, -h / 2, 0, h / 2); gi.addColorStop(0, mix(0.35, 0)); gi.addColorStop(1, mix(0.85, 0));
    x.fillStyle = gi; x.fill(); x.scale(1 / 0.93, 1 / 0.93);
    for (const k of [-1, 0, 1]) {
      const sx = k * 44, sy = -h / 2 - 26 + (k ? 6 : 0);
      x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 9 : 20; x.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); }
      x.fillStyle = OURO; x.fill();
    }
    x.textAlign = 'center';
    const camp = (o.campeonato || 'Dia de jogo').toUpperCase();
    const pal = camp.split(/\s+/);
    const [l1, l2] = pal.length > 2 ? [pal.slice(0, Math.ceil(pal.length / 2)).join(' '), pal.slice(Math.ceil(pal.length / 2)).join(' ')] : [camp, ''];
    x.fillStyle = '#fff'; caber(x, l1, w - 70, (k) => `900 ${k}px ${DISPLAY}`, 54); x.fillText(l1, 0, -h / 2 + 100);
    if (l2) { x.fillStyle = OURO; caber(x, l2, w - 70, (k) => `900 ${k}px ${DISPLAY}`, 54); x.fillText(l2, 0, -h / 2 + 150); }
    x.fillStyle = OURO; x.beginPath(); x.moveTo(-w / 2 - 30, -10); x.lineTo(w / 2 + 30, -10); x.lineTo(w / 2 + 10, 60); x.lineTo(-w / 2 - 10, 60); x.closePath();
    x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 14; x.fill(); x.shadowBlur = 0;
    x.fillStyle = mix(0.85, 0); caber(x, faixa, w, (k) => `900 ${k}px ${DISPLAY}`, 62); x.fillText(faixa, 0, 45);
    // bola
    bola(x, 0, 112, 46);
    x.fillStyle = OURO; x.font = `800 30px ${DISPLAY}`; x.fillText('EDIÇÃO ' + new Date(o.dataHora).getFullYear(), 0, h / 2 - 36);
    x.restore();
  }

  // ---- os dois times
  const timeLado = (esc: HTMLImageElement | null, nome: string, cx: number, lado: -1 | 1, fundo: string, texto: string) => {
    const cy = 700;
    x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 30; x.imageSmoothingQuality = 'high';
    if (esc) { const k = Math.min(300 / esc.width, 300 / esc.height); x.drawImage(esc, cx - (esc.width * k) / 2, cy - (esc.height * k) / 2, esc.width * k, esc.height * k); }
    else {
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, 130, 0, Math.PI * 2); x.fill(); x.shadowBlur = 0;
      x.fillStyle = '#222'; x.textAlign = 'center'; x.font = `900 110px ${DISPLAY}`; x.fillText(nome.trim().slice(0, 2).toUpperCase(), cx, cy + 38);
    }
    x.restore();
    const pw = 420, ph = 96;
    x.save(); x.translate(cx, cy + 190); x.beginPath();
    if (lado < 0) { x.moveTo(-pw / 2, 0); x.lineTo(pw / 2, 0); x.lineTo(pw / 2 - 40, ph); x.lineTo(-pw / 2, ph); }
    else { x.moveTo(-pw / 2 + 40, 0); x.lineTo(pw / 2, 0); x.lineTo(pw / 2, ph); x.lineTo(-pw / 2, ph); }
    x.closePath(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 20; x.fillStyle = fundo; x.fill(); x.shadowBlur = 0;
    x.lineWidth = 4; x.strokeStyle = OURO; x.stroke();
    x.textAlign = 'center'; x.fillStyle = texto;
    const t = nome.toUpperCase(); const n = caber(x, t, pw - 60, (k) => `900 ${k}px ${DISPLAY}`, 72, 34);
    x.fillText(encurtar(x, t, pw - 60), 0, ph / 2 + n * 0.34); x.restore();
  };
  timeLado(e1, o.time, 250, -1, cor, clara ? '#111' : '#fff');
  timeLado(e2, o.adversario, W - 250, 1, '#FFFFFF', '#0B3A8C');
  x.save(); x.textAlign = 'center'; x.font = `italic 900 170px ${DISPLAY}`; x.lineWidth = 14; x.strokeStyle = 'rgba(0,0,0,.8)'; x.strokeText('VS', W / 2, 1000);
  const gvs = x.createLinearGradient(0, 860, 0, 1000); gvs.addColorStop(0, '#FFE45C'); gvs.addColorStop(1, '#E69A00');
  x.fillStyle = gvs; x.fillText('VS', W / 2, 1000); x.restore();

  // ---- dia, horário e (se a família quiser) local
  const d = new Date(o.dataHora);
  const semana = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').toUpperCase();
  const infos: [string, string, string][] = [
    ['dia', 'DIA', `${semana} ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`],
    ['hora', 'HORÁRIO', d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })],
  ];
  if (o.local?.trim()) infos.push(['local', 'LOCAL', o.local.trim().toUpperCase()]);
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 1080, W, 150); x.fillStyle = OURO; x.fillRect(0, 1080, W, 4);
  const y = 1110, cw = (W - 80) / infos.length;
  infos.forEach(([ico, rot, val], i) => {
    const x0 = 40 + i * cw;
    if (i) { x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(x0, y - 10, 3, 110); }
    icone(x, ico, x0 + 60, y + 45);
    x.textAlign = 'left'; x.fillStyle = OURO; x.font = `800 32px ${DISPLAY}`; x.fillText(rot, x0 + 110, y + 22);
    x.fillStyle = '#fff'; caber(x, val, cw - 130, (k) => `900 ${k}px ${DISPLAY}`, 58, 26); x.fillText(encurtar(x, val, cw - 130), x0 + 110, y + 80);
  });

  // ---- rodapé com a marca
  x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(0, 1240, W, 110);
  await desenharLogo(x, W / 2 - 55, 1247, 110, 0.95);

  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/jpeg', 0.92));
}

function icone(x: CanvasRenderingContext2D, t: string, cx: number, cy: number) {
  x.save(); x.strokeStyle = OURO; x.fillStyle = OURO; x.lineWidth = 6; x.lineJoin = 'round';
  if (t === 'dia') {
    x.strokeRect(cx - 34, cy - 28, 68, 62); x.fillRect(cx - 34, cy - 28, 68, 16); x.fillRect(cx - 22, cy - 40, 8, 18); x.fillRect(cx + 14, cy - 40, 8, 18);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) x.fillRect(cx - 24 + i * 18, cy - 2 + j * 16, 10, 10);
  } else if (t === 'hora') {
    x.beginPath(); x.arc(cx, cy, 36, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - 22); x.lineTo(cx, cy); x.lineTo(cx + 16, cy + 10); x.stroke();
  } else {
    x.beginPath(); x.ellipse(cx, cy + 6, 40, 18, 0, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.ellipse(cx, cy - 8, 40, 18, 0, Math.PI, 0); x.stroke();
    x.beginPath(); x.moveTo(cx - 40, cy - 8); x.lineTo(cx - 40, cy + 6); x.moveTo(cx + 40, cy - 8); x.lineTo(cx + 40, cy + 6); x.stroke();
    for (const dx of [-24, 0, 24]) { x.beginPath(); x.moveTo(cx + dx, cy - 30); x.lineTo(cx + dx, cy - 44); x.stroke(); }
  }
  x.restore();
}

/** Bola de futebol desenhada (não depende de emoji do celular). */
function bola(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.save();
  x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 16;
  const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#BFC5CC');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.shadowBlur = 0;
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
  x.fillStyle = '#1A1A1A';
  const pent = (px: number, py: number, s: number) => {
    x.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; x.lineTo(px + Math.cos(a) * s, py + Math.sin(a) * s); } x.closePath(); x.fill();
  };
  pent(cx, cy, r * 0.34);
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; pent(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92, r * 0.3); }
  x.strokeStyle = '#1A1A1A'; x.lineWidth = r * 0.06;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.34, cy + Math.sin(a) * r * 0.34); x.lineTo(cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66); x.stroke();
  }
  x.restore(); x.restore();
}
