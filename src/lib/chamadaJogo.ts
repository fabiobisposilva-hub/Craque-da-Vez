/**
 * Chamada do jogo no estilo "noite de estádio": sem foto, com a taça, o campeonato, os escudos e o dia/horário.
 */
import { desenharLogo } from './artes';

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const OURO = '#F5C518';

export interface DadosChamada {
  time: string; escudoTime?: string | null; corTime?: string | null;
  adversario: string; escudoAdversario?: string | null;
  dataHora: string; local?: string | null; campeonato?: string | null; fase?: string | null; categoria?: string | null;
  /** futsal = ginásio com quadra; campo/society = estádio */
  modalidade?: string | null;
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

const FASES: Record<string, string> = {
  final: 'GRANDE FINAL', semifinal: 'SEMIFINAL', quartas: 'QUARTAS DE FINAL', oitavas: 'OITAVAS DE FINAL', terceiro: 'DISPUTA DE 3º LUGAR',
};

/** Texto "metálico" (prata ou ouro) com contorno escuro e brilho. */
function metal(x: CanvasRenderingContext2D, t: string, cx: number, y: number, n: number, ouro: boolean, italico = false) {
  x.save(); x.textAlign = 'center'; x.font = `${italico ? 'italic ' : ''}900 ${n}px ${DISPLAY}`;
  x.lineJoin = 'round';
  x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 20; x.shadowOffsetY = 6;
  x.lineWidth = n * 0.14; x.strokeStyle = '#1A1206'; x.strokeText(t, cx, y);
  x.shadowColor = 'transparent';
  x.lineWidth = n * 0.06; x.strokeStyle = ouro ? '#7A4E00' : '#3A3F4A'; x.strokeText(t, cx, y);
  const g = x.createLinearGradient(0, y - n * 0.78, 0, y);
  if (ouro) { g.addColorStop(0, '#FFF6C8'); g.addColorStop(0.45, '#F5C518'); g.addColorStop(0.55, '#C98A06'); g.addColorStop(1, '#FFE07A'); }
  else { g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.48, '#E4E7EC'); g.addColorStop(0.55, '#9DA3AE'); g.addColorStop(1, '#F2F3F5'); }
  x.fillStyle = g; x.fillText(t, cx, y); x.restore();
}

export async function gerarChamadaJogo(o: DadosChamada): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`900 100px ${DISPLAY}`), document.fonts.load(`italic 900 100px ${DISPLAY}`), document.fonts.load(`800 40px ${DISPLAY}`),
  ]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const rr = sorteio(11);
  const [e1, e2, foto] = await Promise.all([img(o.escudoTime), img(o.escudoAdversario), o.modalidade === 'futsal' ? null : img('/fundos/estadio.jpg')]);

  // ---- fundo: futsal = ginásio desenhado; campo = foto do estádio (sem ela, o estádio desenhado)
  if (o.modalidade === 'futsal') {
    quadra(x, rr);
  } else if (foto) {
    const k = Math.max(W / foto.width, H / foto.height);
    x.drawImage(foto, (W - foto.width * k) / 2, (H - foto.height * k) / 2, foto.width * k, foto.height * k);
    // escurece de leve o meio e as bordas para os textos e escudos aparecerem
    const v = x.createRadialGradient(W / 2, 650, 200, W / 2, 650, 900); v.addColorStop(0, 'rgba(2,6,26,.25)'); v.addColorStop(1, 'rgba(2,6,26,.55)');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
  } else {
  // estádio à noite
  const g = x.createRadialGradient(W / 2, 520, 50, W / 2, 600, 900);
  g.addColorStop(0, '#2A4FB8'); g.addColorStop(0.4, '#0E1F63'); g.addColorStop(1, '#02061A');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // arquibancada com a torcida (pontinhos de luz)
  for (let i = 0; i < 2600; i++) {
    const px = rr() * W, py = 430 + rr() * 520;
    const a = rr() * 0.5 * (1 - Math.abs(px - W / 2) / W);
    x.fillStyle = rr() < 0.2 ? `rgba(255,210,120,${a})` : `rgba(170,200,255,${a})`; x.fillRect(px, py, 2, 2);
  }
  // roxo nas laterais
  for (const lx of [0, W]) {
    const r = x.createRadialGradient(lx, 650, 20, lx, 650, 520); r.addColorStop(0, 'rgba(150,60,255,.35)'); r.addColorStop(1, 'rgba(150,60,255,0)');
    x.fillStyle = r; x.fillRect(0, 0, W, H);
  }
  // gramado
  x.save(); x.beginPath(); x.rect(0, 960, W, H - 960); x.clip();
  for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#2F8A2B' : '#3AA334'; x.fillRect(0, 960 + i * 34 + i * i * 1.5, W, 34 + i * 3 + 3); }
  const gg = x.createLinearGradient(0, 960, 0, H); gg.addColorStop(0, 'rgba(0,0,0,.55)'); gg.addColorStop(0.25, 'rgba(0,0,0,.05)'); gg.addColorStop(1, 'rgba(0,0,0,.45)');
  x.fillStyle = gg; x.fillRect(0, 960, W, H - 960); x.restore();
  // refletores com feixes
  x.save(); x.globalCompositeOperation = 'lighter';
  for (const [bx, by, dir] of [[110, 150, 1], [W - 110, 150, -1]] as const) {
    for (let i = 0; i < 7; i++) {
      x.fillStyle = `rgba(160,200,255,${0.03 + rr() * 0.04})`; x.beginPath(); x.moveTo(bx, by);
      const ang = (dir > 0 ? 0.25 : Math.PI - 0.25) + (rr() - 0.5) * 0.9 * dir; const len = 1400;
      x.lineTo(bx + Math.cos(ang - 0.05) * len, by + Math.sin(ang - 0.05) * len); x.lineTo(bx + Math.cos(ang + 0.05) * len, by + Math.sin(ang + 0.05) * len); x.fill();
    }
    const fe = x.createRadialGradient(bx, by, 5, bx, by, 300); fe.addColorStop(0, 'rgba(255,255,255,.95)'); fe.addColorStop(0.2, 'rgba(170,210,255,.45)'); fe.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = fe; x.fillRect(bx - 300, by - 300, 600, 600);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const px = bx - 60 + i * 40, py = by - 40 + j * 36;
      const l = x.createRadialGradient(px, py, 0, px, py, 24); l.addColorStop(0, 'rgba(255,255,255,1)'); l.addColorStop(1, 'rgba(200,230,255,0)');
      x.fillStyle = l; x.fillRect(px - 24, py - 24, 48, 48);
    }
  }
  // faíscas e riscos de luz
  for (let i = 0; i < 160; i++) {
    const px = rr() * W, py = 200 + rr() * 800, len = 10 + rr() * 60, a = rr() * Math.PI;
    x.strokeStyle = rr() < 0.5 ? `rgba(255,200,90,${rr() * 0.6})` : `rgba(140,190,255,${rr() * 0.6})`; x.lineWidth = 1 + rr() * 2;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
  }
  x.restore();
  // fumaça nas laterais de baixo
  for (let i = 0; i < 26; i++) {
    const lado = i % 2 ? rr() * 260 : W - rr() * 260, py = 900 + rr() * 450, r = 80 + rr() * 140;
    const s = x.createRadialGradient(lado, py, 0, lado, py, r); s.addColorStop(0, 'rgba(235,235,250,.22)'); s.addColorStop(1, 'rgba(235,235,250,0)');
    x.fillStyle = s; x.fillRect(lado - r, py - r, r * 2, r * 2);
  }

  }
  // ---- taça, louros e a placa do campeonato
  taca(x, W / 2, 38, 0.92);
  louro(x, W / 2 - 150, 120, -1); louro(x, W / 2 + 150, 120, 1);
  {
    const pw = 720, ph = 150, py = 160, px = W / 2 - pw / 2;
    const placa = () => { x.beginPath(); x.moveTo(px + 40, py); x.lineTo(px + pw - 40, py); x.lineTo(px + pw, py + ph / 2); x.lineTo(px + pw - 40, py + ph); x.lineTo(px + 40, py + ph); x.lineTo(px, py + ph / 2); x.closePath(); };
    x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 24; placa();
    const gp = x.createLinearGradient(0, py, 0, py + ph); gp.addColorStop(0, '#2A1A05'); gp.addColorStop(1, '#0B0702'); x.fillStyle = gp; x.fill(); x.restore();
    x.lineWidth = 8; const gb = x.createLinearGradient(0, py, 0, py + ph); gb.addColorStop(0, '#FFE58A'); gb.addColorStop(0.5, '#C98A06'); gb.addColorStop(1, '#FFE58A');
    x.strokeStyle = gb; placa(); x.stroke();
    const camp = (o.campeonato || 'Dia de jogo').toUpperCase();
    x.font = `900 80px ${DISPLAY}`; const n = caber(x, camp, pw - 120, (k) => `900 ${k}px ${DISPLAY}`, 80, 36);
    metal(x, camp, W / 2, py + 82, n, false);
    metal(x, `★ ${new Date(o.dataHora).getFullYear()} ★`, W / 2, py + 135, 46, true);
  }

  // ---- a fase
  const fase = FASES[o.fase ?? ''] ?? (o.categoria ? `${o.categoria} · DIA DE JOGO`.toUpperCase() : 'DIA DE JOGO');
  x.font = `900 110px ${DISPLAY}`; metal(x, fase, W / 2, 445, caber(x, fase, W - 140, (k) => `900 ${k}px ${DISPLAY}`, 110, 50), false);

  // ---- escudos e o X
  const escudo = (e: HTMLImageElement | null, nome: string, cx: number) => {
    const cy = 670;
    x.save(); x.globalCompositeOperation = 'lighter';
    const halo = x.createRadialGradient(cx, cy, 20, cx, cy, 230); halo.addColorStop(0, 'rgba(120,170,255,.35)'); halo.addColorStop(1, 'rgba(120,170,255,0)');
    x.fillStyle = halo; x.fillRect(cx - 230, cy - 230, 460, 460); x.restore();
    x.save(); x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 30; x.imageSmoothingQuality = 'high';
    if (e) { const k = Math.min(360 / e.width, 340 / e.height); x.drawImage(e, cx - (e.width * k) / 2, cy - (e.height * k) / 2, e.width * k, e.height * k); }
    else {
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, cy, 140, 0, Math.PI * 2); x.fill(); x.shadowBlur = 0;
      x.fillStyle = '#0E1F63'; x.textAlign = 'center'; x.font = `900 120px ${DISPLAY}`; x.fillText(nome.trim().slice(0, 2).toUpperCase(), cx, cy + 42);
    }
    x.restore();
  };
  escudo(e1, o.time, 255); escudo(e2, o.adversario, W - 255);
  x.save(); x.globalCompositeOperation = 'lighter';
  const brilho = x.createRadialGradient(W / 2, 680, 5, W / 2, 680, 200); brilho.addColorStop(0, 'rgba(255,220,120,.9)'); brilho.addColorStop(0.3, 'rgba(255,170,40,.35)'); brilho.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = brilho; x.fillRect(W / 2 - 200, 480, 400, 400);
  for (let i = 0; i < 40; i++) { const a = rr() * Math.PI * 2, l = 60 + rr() * 140; x.strokeStyle = `rgba(255,210,110,${0.2 + rr() * 0.5})`; x.lineWidth = 1 + rr() * 2; x.beginPath(); x.moveTo(W / 2 + Math.cos(a) * 30, 680 + Math.sin(a) * 30); x.lineTo(W / 2 + Math.cos(a) * l, 680 + Math.sin(a) * l); x.stroke(); }
  x.restore();
  metal(x, 'X', W / 2, 760, 230, true);

  // ---- faixas com o nome dos times
  const faixa = (nome: string, cx: number) => {
    const fw = 440, fh = 96, fy = 865, fx = cx - fw / 2;
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 18;
    x.beginPath(); x.moveTo(fx, fy + 10);
    for (let px = fx; px <= fx + fw; px += 14) x.lineTo(px, fy + rr() * 10);
    x.lineTo(fx + fw + 20, fy + fh / 2);
    for (let px = fx + fw; px >= fx; px -= 14) x.lineTo(px, fy + fh - rr() * 10);
    x.lineTo(fx - 20, fy + fh / 2); x.closePath();
    const gf = x.createLinearGradient(0, fy, 0, fy + fh); gf.addColorStop(0, '#FFFFFF'); gf.addColorStop(0.5, '#D9DCE2'); gf.addColorStop(1, '#F4F5F7');
    x.fillStyle = gf; x.fill(); x.restore();
    const t = nome.toUpperCase(); x.font = `900 70px ${DISPLAY}`;
    const n = caber(x, t, fw - 50, (k) => `900 ${k}px ${DISPLAY}`, 70, 32);
    x.save(); x.textAlign = 'center'; x.fillStyle = '#2B2F38'; x.shadowColor = 'rgba(255,255,255,.8)'; x.shadowOffsetY = 2;
    x.fillText(encurtar(x, t, fw - 50), cx, fy + fh / 2 + n * 0.35); x.restore();
  };
  faixa(o.time, 255); faixa(o.adversario, W - 255);

  // ---- data, horário e (se a família quiser) local
  const d = new Date(o.dataHora);
  const infos: [string, string, string][] = [
    ['dia', 'DATA:', d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })],
    ['hora', 'HORÁRIO:', d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'H')],
  ];
  if (o.local?.trim()) infos.push(['pino', 'LOCAL:', o.local.trim().toUpperCase()]);
  const gap = 18, bw = (W - 60 - gap * (infos.length - 1)) / infos.length, by = 995, bh = 110;
  infos.forEach(([ico, rot, val], i) => {
    const bx = 30 + i * (bw + gap);
    x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 16;
    x.beginPath(); x.roundRect(bx, by, bw, bh, 18); x.fillStyle = 'rgba(6,8,14,.88)'; x.fill(); x.restore();
    x.lineWidth = 4; x.strokeStyle = OURO; x.beginPath(); x.roundRect(bx, by, bw, bh, 18); x.stroke();
    icone(x, ico, bx + 58, by + bh / 2 + 2);
    const tx = bx + 105 + (bw - 105) / 2 - 8;
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = `800 30px ${DISPLAY}`; x.fillText(rot, tx, by + 40);
    caber(x, val, bw - 125, (k) => `900 ${k}px ${DISPLAY}`, 54, 26); x.fillText(encurtar(x, val, bw - 125), tx, by + 92);
  });

  // ---- chamada embaixo e bola
  bola(x, W / 2, H + 30, 120);
  x.save(); x.translate(W / 2 + 0.12 * 1230, 0); x.transform(1, 0, -0.12, 1, 0, 0);
  metal(x, 'VENHA PRESTIGIAR', 0, 1180, 78, false);
  metal(x, 'ESSE GRANDE JOGO!', 0, 1272, 104, true);
  x.restore();
  x.save(); x.strokeStyle = OURO; x.lineCap = 'round'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 8;
  x.lineWidth = 7; x.beginPath(); x.moveTo(170, 1298); x.quadraticCurveTo(W / 2, 1282, W - 150, 1296); x.stroke(); x.restore();
  await desenharLogo(x, W - 125, H - 112, 100, 0.9);

  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/jpeg', 0.92));
}

/** Ginásio à noite: teto com refletores, arquibancada com torcida e a quadra de futsal em perspectiva. */
function quadra(x: CanvasRenderingContext2D, rr: () => number) {
  const HZ = 760; // linha do horizonte
  const P = (u: number, dist: number): [number, number] => { const z = 0.8 + (dist - 14) / 5; return [W / 2 + (u * 70) / z, HZ + 700 / z]; };
  const esc = (dist: number) => 70 / (0.8 + (dist - 14) / 5);
  const caminho = (pts: [number, number][]) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); };
  const fundoY = P(0, 46)[1];

  // parede e teto
  const g = x.createLinearGradient(0, 0, 0, fundoY); g.addColorStop(0, '#02040E'); g.addColorStop(0.55, '#0A1638'); g.addColorStop(1, '#14275A');
  x.fillStyle = g; x.fillRect(0, 0, W, fundoY);
  x.strokeStyle = 'rgba(120,150,210,.16)'; x.lineWidth = 3;
  for (let i = -6; i <= 6; i++) { x.beginPath(); x.moveTo(W / 2 + i * 40, 330); x.lineTo(W / 2 + i * 260, -40); x.stroke(); }
  for (let k = 0; k < 5; k++) { const y = 330 - k * k * 16 - k * 30; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  // refletores do teto (painéis de luz)
  x.save(); x.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 3; k++) for (let i = -2; i <= 2; i++) {
    const y = 300 - k * 95, cx = W / 2 + i * (150 + k * 70), lw = 60 + k * 28, lh = 12 + k * 6;
    const gl = x.createRadialGradient(cx, y, 2, cx, y, 150 + k * 40); gl.addColorStop(0, 'rgba(210,230,255,.55)'); gl.addColorStop(1, 'rgba(120,170,255,0)');
    x.fillStyle = gl; x.fillRect(cx - 200, y - 200, 400, 400);
    x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(cx - lw / 2, y - lh / 2, lw, lh);
  }
  x.restore();
  // arquibancadas laterais com a torcida
  for (const lado of [-1, 1]) {
    for (let r = 0; r < 9; r++) {
      const y0 = 430 + r * 42, inc = 120 + r * 34;
      const xa = lado < 0 ? 0 : W - inc, xb = lado < 0 ? inc : W;
      x.fillStyle = r % 2 ? '#0D1A40' : '#112152'; x.fillRect(xa, y0, xb - xa, 42);
      for (let i = 0; i < inc / 9; i++) {
        const px = xa + rr() * (xb - xa), py = y0 + 8 + rr() * 26;
        const cor = ['rgba(232,0,11,', 'rgba(255,255,255,', 'rgba(245,197,24,', 'rgba(120,170,255,'][Math.floor(rr() * 4)];
        x.fillStyle = cor + (0.25 + rr() * 0.5) + ')'; x.beginPath(); x.arc(px, py, 3 + rr() * 2, 0, Math.PI * 2); x.fill();
      }
    }
  }
  // placa de LED atrás do gol
  x.fillStyle = '#0B1330'; x.fillRect(0, fundoY - 46, W, 46);
  x.fillStyle = 'rgba(232,0,11,.85)'; x.fillRect(0, fundoY - 40, W, 6);
  x.fillStyle = 'rgba(245,197,24,.7)'; x.fillRect(0, fundoY - 12, W, 4);

  // piso de madeira
  const gm = x.createLinearGradient(0, fundoY, 0, H); gm.addColorStop(0, '#7A4A22'); gm.addColorStop(1, '#C88A4E');
  x.fillStyle = gm; x.fillRect(0, fundoY, W, H - fundoY);
  x.save(); x.beginPath(); x.rect(0, fundoY, W, H - fundoY); x.clip();
  x.strokeStyle = 'rgba(60,30,10,.35)'; x.lineWidth = 2;
  for (let u = -40; u <= 40; u += 1.2) { const [a1, b1] = P(u, 46), [a2, b2] = P(u, 12); x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); }
  // margem laranja e quadra azul
  x.fillStyle = '#D9692A'; caminho([P(-11.5, 12), P(11.5, 12), P(11.5, 41.5), P(-11.5, 41.5)]); x.fill();
  x.fillStyle = '#1F5FBF'; caminho([P(-10, 12), P(10, 12), P(10, 40), P(-10, 40)]); x.fill();
  // linhas brancas
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineCap = 'round';
  const linha = (pts: [number, number][], dist: number) => { x.lineWidth = Math.max(2, esc(dist) * 0.1); caminho(pts); x.stroke(); };
  linha([P(-10, 12), P(-10, 40), P(10, 40), P(10, 12)], 30);
  linha([P(-10, 20), P(10, 20)], 20);
  const circ: [number, number][] = []; for (let a = 0; a <= 64; a++) { const t = (a / 64) * Math.PI * 2; circ.push(P(3 * Math.cos(t), 20 + 3 * Math.sin(t))); }
  linha(circ, 20);
  const area: [number, number][] = [P(-7.5, 40)]; for (let a = 0; a <= 32; a++) { const t = Math.PI - (a / 32) * Math.PI; area.push(P(1.6 * Math.sign(Math.cos(t)) + 6 * Math.cos(t), 40 - 6 * Math.sin(t))); }
  area.push(P(7.5, 40)); linha(area, 36);
  x.fillStyle = '#fff'; for (const dd of [34, 30]) { const [a, b] = P(0, dd); x.beginPath(); x.ellipse(a, b, 5, 2.5, 0, 0, Math.PI * 2); x.fill(); }
  // brilho dos refletores no piso encerado
  x.globalCompositeOperation = 'lighter';
  for (let i = -2; i <= 2; i++) {
    const [a] = P(i * 4.5, 30); const gr = x.createLinearGradient(0, fundoY, 0, H);
    gr.addColorStop(0, 'rgba(200,225,255,.28)'); gr.addColorStop(0.5, 'rgba(200,225,255,.08)'); gr.addColorStop(1, 'rgba(200,225,255,0)');
    x.fillStyle = gr; x.beginPath(); x.moveTo(a - 10, fundoY); x.lineTo(a + 10, fundoY); x.lineTo(a + 70 + i * 60, H); x.lineTo(a - 70 + i * 60, H); x.fill();
  }
  x.restore();
  // o gol do fundo com a rede
  const [g1x, gy] = P(-1.5, 40), [g2x] = P(1.5, 40), alt = 2 * esc(40);
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1;
  for (let i = 1; i < 8; i++) { const px = g1x + ((g2x - g1x) * i) / 8; x.beginPath(); x.moveTo(px, gy - alt); x.lineTo(px, gy); x.stroke(); }
  for (let i = 1; i < 4; i++) { const py = gy - (alt * i) / 4; x.beginPath(); x.moveTo(g1x, py); x.lineTo(g2x, py); x.stroke(); }
  x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.moveTo(g1x, gy); x.lineTo(g1x, gy - alt); x.lineTo(g2x, gy - alt); x.lineTo(g2x, gy); x.stroke();
  // escurece o meio e as bordas para os textos e escudos
  const v = x.createRadialGradient(W / 2, 650, 200, W / 2, 650, 900); v.addColorStop(0, 'rgba(2,6,26,.2)'); v.addColorStop(1, 'rgba(2,6,26,.6)');
  x.fillStyle = v; x.fillRect(0, 0, W, H);
}

/** Taça dourada simples. */
function taca(x: CanvasRenderingContext2D, cx: number, y: number, k: number) {
  x.save(); x.translate(cx, y); x.scale(k, k);
  const g = x.createLinearGradient(-90, 0, 90, 0); g.addColorStop(0, '#8C5E00'); g.addColorStop(0.35, '#FFE58A'); g.addColorStop(0.6, '#D9A20E'); g.addColorStop(1, '#7A4E00');
  x.fillStyle = g; x.strokeStyle = g; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 16;
  x.beginPath(); x.moveTo(-80, 0); x.lineTo(80, 0); x.quadraticCurveTo(78, 80, 14, 100); x.lineTo(14, 120); x.lineTo(-14, 120); x.lineTo(-14, 100); x.quadraticCurveTo(-78, 80, -80, 0); x.fill();
  x.lineWidth = 10; x.beginPath(); x.arc(-84, 34, 28, Math.PI * 0.5, Math.PI * 1.5); x.stroke(); x.beginPath(); x.arc(84, 34, 28, -Math.PI * 0.5, Math.PI * 0.5); x.stroke();
  x.fillRect(-40, 118, 80, 14);
  x.restore();
}
/** Ramo de louro dourado. */
function louro(x: CanvasRenderingContext2D, cx: number, cy: number, lado: -1 | 1) {
  x.save(); x.translate(cx, cy); x.scale(lado, 1); x.fillStyle = '#E2B227'; x.strokeStyle = '#E2B227'; x.lineWidth = 5;
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 8;
  x.beginPath(); x.moveTo(0, 30); x.quadraticCurveTo(50, 0, 40, -90); x.stroke();
  for (let i = 0; i < 6; i++) {
    const t = i / 6, px = 8 + 40 * t, py = 22 - 110 * t;
    x.save(); x.translate(px, py); x.rotate(-0.9 + t * 0.4); x.beginPath(); x.ellipse(14, 0, 18, 7, 0, 0, Math.PI * 2); x.fill(); x.restore();
    x.save(); x.translate(px, py); x.rotate(-2.3 + t * 0.4); x.beginPath(); x.ellipse(14, 0, 18, 7, 0, 0, Math.PI * 2); x.fill(); x.restore();
  }
  x.restore();
}

function icone(x: CanvasRenderingContext2D, t: string, cx: number, cy: number) {
  x.save(); x.strokeStyle = OURO; x.fillStyle = OURO; x.lineWidth = 6; x.lineJoin = 'round';
  if (t === 'dia') {
    x.strokeRect(cx - 34, cy - 28, 68, 62); x.fillRect(cx - 34, cy - 28, 68, 16); x.fillRect(cx - 22, cy - 40, 8, 18); x.fillRect(cx + 14, cy - 40, 8, 18);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) x.fillRect(cx - 24 + i * 18, cy - 2 + j * 16, 10, 10);
  } else if (t === 'hora') {
    x.beginPath(); x.arc(cx, cy, 36, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - 22); x.lineTo(cx, cy); x.lineTo(cx + 16, cy + 10); x.stroke();
  } else if (t === 'pino') {
    x.beginPath(); x.arc(cx, cy - 12, 26, Math.PI * 0.85, Math.PI * 0.15); x.lineTo(cx, cy + 36); x.closePath(); x.fill();
    x.fillStyle = '#06080E'; x.beginPath(); x.arc(cx, cy - 12, 10, 0, Math.PI * 2); x.fill();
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
