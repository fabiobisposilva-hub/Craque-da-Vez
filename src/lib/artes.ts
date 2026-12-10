/** Artes para compartilhar (campeão e convite), montadas no próprio celular: a foto escolhida não vai para o servidor. */

const W = 1080, H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const CORPO = 'Inter, Arial, sans-serif';
const CORES = {
  campeao: { forte: '#E9C46A', escuro: '#B8892A', texto: '#1A1300', titulo: 'CAMPEÃO' },
  vice: { forte: '#DCE3EC', escuro: '#9AA6B6', texto: '#121821', titulo: 'VICE-CAMPEÃO' },
  terceiro: { forte: '#D9A27A', escuro: '#A0653D', texto: '#1E0F04', titulo: '3º LUGAR' },
} as const;
export type Colocacao = keyof typeof CORES;

async function abrirImagem(foto: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(foto);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

type Rosto = { cx: number; cy: number; h: number };

/**
 * Acha o rosto principal da foto (o maior), no próprio celular: a foto não sai do aparelho.
 * Se não conseguir (sem rosto, celular sem suporte), devolve null e a arte usa o corte padrão.
 */
export async function acharRosto(img: HTMLImageElement): Promise<Rosto | null> {
  try {
    const faceapi = await import('@vladmandic/face-api');
    if (!faceapi.nets.tinyFaceDetector.isLoaded) await faceapi.nets.tinyFaceDetector.loadFromUri('/modelos');
    // reduz para analisar rápido
    const k = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const achados = await faceapi.detectAllFaces(c, new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.4 }));
    if (!achados.length) return null;
    const b = achados.map((a) => a.box).sort((p, q) => q.width * q.height - p.width * p.height)[0];
    return { cx: (b.x + b.width / 2) / k, cy: (b.y + b.height / 2) / k, h: b.height / k };
  } catch {
    return null;
  }
}

/**
 * Desenha a foto cobrindo a área (como object-fit: cover) e um pouco mais clara.
 * Com o rosto achado, aproxima e posiciona para o rosto ficar no ponto (alvoX, alvoY) da área, com a altura pedida.
 */
function cobrir(x: CanvasRenderingContext2D, img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number,
  foco?: { rosto: Rosto | null; alvoX: number; alvoY: number; altura: number }) {
  const cobre = Math.max(dw / img.width, dh / img.height);
  let sx: number, sy: number, sw: number, sh: number;
  const r = foco?.rosto;
  if (r && foco) {
    const precisa = Math.max(
      foco.altura / r.h, // tamanho do rosto
      (dh - foco.alvoY) / (img.height - r.cy), r.cy > 0 ? foco.alvoY / r.cy : 0, // dá para levar o rosto até a altura certa
      (dw - foco.alvoX) / (img.width - r.cx), r.cx > 0 ? foco.alvoX / r.cx : 0, // e para o meio
    );
    const esc = Math.max(cobre, Math.min(cobre * 2.6, precisa));
    sw = dw / esc; sh = dh / esc;
    sx = Math.min(Math.max(0, r.cx - foco.alvoX / esc), img.width - sw);
    sy = Math.min(Math.max(0, r.cy - foco.alvoY / esc), img.height - sh);
  } else {
    sw = dw / cobre; sh = dh / cobre;
    sx = (img.width - sw) / 2; sy = Math.max(0, (img.height - sh) * 0.03);
  }
  x.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  // clareia (funciona em todos os celulares, inclusive iPhone)
  x.save();
  x.globalCompositeOperation = 'screen';
  x.fillStyle = 'rgba(255,255,255,0.10)';
  x.fillRect(dx, dy, dw, dh);
  x.restore();
}

function textoComSombra(x: CanvasRenderingContext2D, t: string, px: number, py: number) {
  x.save();
  x.shadowColor = 'rgba(0,0,0,0.65)'; x.shadowBlur = 18; x.shadowOffsetY = 3;
  x.fillText(t, px, py);
  x.restore();
}

function caixa(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath();
  x.roundRect(px, py, w, h, r);
}

function cabe(x: CanvasRenderingContext2D, t: string, max: number, fonte: (n: number) => string, tamanho: number) {
  let n = tamanho;
  x.font = fonte(n);
  while (x.measureText(t).width > max && n > 30) { n -= 4; x.font = fonte(n); }
}

async function prontoParaDesenhar() {
  await Promise.all([document.fonts.load(`800 120px ${DISPLAY}`), document.fonts.load(`700 40px ${CORPO}`)]).catch(() => {});
}

let logoCache: Promise<HTMLImageElement | null> | null = null;
function abrirLogo() {
  logoCache ??= (async () => {
    try { const img = new Image(); img.src = '/logo.webp'; await img.decode(); return img; } catch { logoCache = null; return null; }
  })();
  return logoCache;
}

/** A logo oficial (com o fundo azul dela, cantos arredondados) em (px, py) com a largura pedida. */
export async function desenharLogo(x: CanvasRenderingContext2D, px: number, py: number, largura: number) {
  const img = await abrirLogo();
  if (!img) return;
  const alt = largura * (img.height / img.width);
  x.save();
  x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = 16; x.shadowOffsetY = 4;
  x.fillStyle = '#01152D'; caixa(x, px, py, largura, alt, largura * 0.09); x.fill();
  x.shadowBlur = 0; x.shadowOffsetY = 0;
  caixa(x, px, py, largura, alt, largura * 0.09); x.clip();
  x.drawImage(img, px, py, largura, alt);
  x.restore();
}

function marca(x: CanvasRenderingContext2D, y: number) {
  x.textAlign = 'center';
  x.fillStyle = '#E5202E'; x.fillRect(W / 2 - 50, y - 44, 100, 5);
  x.fillStyle = '#EEF2F7'; x.font = `800 40px ${DISPLAY}`; x.fillText('CRAQUE DA VEZ', W / 2, y);
  x.fillStyle = '#8797AC'; x.font = `600 24px ${CORPO}`; x.fillText('Hoje o destaque é você', W / 2, y + 34);
}

function paraBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/jpeg', 0.92));
}

/** Arte de campeão/vice/3º: foto grande em cima, números do atleta no campeonato embaixo. */
export async function gerarArteCampeao(o: {
  foto: Blob | null; apelido: string; time: string; categoria?: string | null; campeonato: string; temporada: number;
  colocacao: Colocacao; jogos: number; gols: number; craque: number;
}): Promise<Blob> {
  await prontoParaDesenhar();
  const cor = CORES[o.colocacao];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.fillStyle = '#01162C'; x.fillRect(0, 0, W, H);

  if (o.foto) {
    // a foto vira o fundo da arte inteira (como papel de parede); escurece de leve só onde vai texto
    const img = await abrirImagem(o.foto);
    // rosto acima do nome (o nome começa perto de y=680)
    cobrir(x, img, 0, 0, W, H, { rosto: await acharRosto(img), alvoX: W / 2, alvoY: 330, altura: 190 });
    const topo = x.createLinearGradient(0, 0, 0, 200);
    topo.addColorStop(0, 'rgba(1,22,44,0.40)'); topo.addColorStop(1, 'rgba(1,22,44,0)');
    x.fillStyle = topo; x.fillRect(0, 0, W, 200);
    const base = x.createLinearGradient(0, 620, 0, H);
    base.addColorStop(0, 'rgba(1,22,44,0)'); base.addColorStop(0.45, 'rgba(1,22,44,0.38)'); base.addColorStop(1, 'rgba(1,22,44,0.72)');
    x.fillStyle = base; x.fillRect(0, 620, W, H - 620);
  } else {
    const g = x.createRadialGradient(W / 2, 0, 50, W / 2, 0, 900);
    g.addColorStop(0, cor.escuro + '88'); g.addColorStop(1, '#01162C');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }

  // selo no topo
  x.textAlign = 'center';
  const selo = `${cor.titulo} ${o.temporada}`;
  x.font = `800 38px ${CORPO}`;
  const ls = x.measureText(selo).width + 60;
  // no canto esquerdo; a logo fica no direito
  const sx = 48 + ls / 2;
  const grad2 = x.createLinearGradient(sx - ls / 2, 0, sx + ls / 2, 0);
  grad2.addColorStop(0, cor.escuro); grad2.addColorStop(1, cor.forte);
  x.fillStyle = grad2; caixa(x, sx - ls / 2, 48, ls, 70, 14); x.fill();
  x.fillStyle = cor.texto; x.fillText(selo, sx, 97);
  await desenharLogo(x, W - 48 - 170, 40, 170);
  x.textAlign = 'center';

  // apelido e time (por cima da foto)
  x.fillStyle = '#FFFFFF';
  cabe(x, o.apelido.toUpperCase(), W - 120, (n) => `800 ${n}px ${DISPLAY}`, 170);
  textoComSombra(x, o.apelido.toUpperCase(), W / 2, 830);
  x.fillStyle = '#E3E9F2'; x.font = `600 38px ${CORPO}`;
  textoComSombra(x, [o.time, o.categoria].filter(Boolean).join(' · '), W / 2, 890);

  // nome do campeonato
  const camp = o.campeonato.toUpperCase();
  cabe(x, camp, W - 200, (n) => `800 ${n}px ${DISPLAY}`, 72);
  const lc = x.measureText(camp).width + 80;
  const g2 = x.createLinearGradient(W / 2 - lc / 2, 0, W / 2 + lc / 2, 0);
  g2.addColorStop(0, cor.escuro); g2.addColorStop(0.5, cor.forte); g2.addColorStop(1, cor.escuro);
  x.globalAlpha = o.foto ? 0.88 : 1; x.fillStyle = g2; caixa(x, W / 2 - lc / 2, 925, lc, 100, 16); x.fill(); x.globalAlpha = 1;
  x.fillStyle = cor.texto; x.fillText(camp, W / 2, 1000);

  // números dele no campeonato
  if (o.foto) { x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 12; }
  const nums: [string, string][] = [[String(o.jogos), o.jogos === 1 ? 'Jogo' : 'Jogos'], [String(o.gols), o.gols === 1 ? 'Gol' : 'Gols']];
  if (o.craque > 0) nums.push([`${o.craque}×`, 'Craque do jogo']);
  const bw = 250, gap = 24, total = nums.length * bw + (nums.length - 1) * gap;
  nums.forEach(([n, r], i) => {
    const bx = W / 2 - total / 2 + i * (bw + gap);
    x.fillStyle = o.foto ? 'rgba(1,22,44,0.42)' : 'rgba(255,255,255,0.07)'; caixa(x, bx, 1060, bw, 150, 18); x.fill();
    x.strokeStyle = cor.forte + '66'; x.lineWidth = 2; x.stroke();
    x.fillStyle = cor.forte; x.font = `800 84px ${DISPLAY}`; x.fillText(n, bx + bw / 2, 1150);
    x.fillStyle = '#C9D3E2'; x.font = `600 26px ${CORPO}`; x.fillText(r, bx + bw / 2, 1190);
  });

  marca(x, 1285);
  x.shadowBlur = 0;
  return paraBlob(c);
}

/** Arte do convite: foto em círculo, apelido, resumo e QR code do link. */
export async function gerarArteConvite(o: {
  foto: Blob | null; fundo?: Blob | null; apelido: string; time?: string | null; categoria?: string | null;
  gols: number; titulos: number; craque: number; link: string; chamada?: string;
}): Promise<Blob> {
  await prontoParaDesenhar();
  const chamada = `${o.chamada ?? 'ACOMPANHE O'} ${o.apelido.toUpperCase()}`;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const fundo = x.createLinearGradient(0, 0, W * 0.4, H);
  fundo.addColorStop(0, '#0B2038'); fundo.addColorStop(0.65, '#01162C'); fundo.addColorStop(1, '#22060A');
  x.fillStyle = fundo; x.fillRect(0, 0, W, H);
  if (o.fundo) {
    // o papel de parede do atleta, com a mesma camada escura do app para dar leitura
    cobrir(x, await abrirImagem(o.fundo), 0, 0, W, H);
    x.fillStyle = 'rgba(1,22,44,0.62)'; x.fillRect(0, 0, W, H);
  }
  x.textAlign = 'center';

  await desenharLogo(x, W / 2 - 95, 14, 190);
  x.textAlign = 'center';

  // foto em círculo com borda dourada
  const cx = W / 2, cy = 430, r = 210;
  x.fillStyle = 'rgba(233,196,106,0.18)'; x.beginPath(); x.arc(cx, cy, r + 26, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#E9C46A'; x.beginPath(); x.arc(cx, cy, r + 12, 0, Math.PI * 2); x.fill();
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
  if (o.foto) {
    const img = await abrirImagem(o.foto);
    cobrir(x, img, cx - r, cy - r, r * 2, r * 2, { rosto: await acharRosto(img), alvoX: r, alvoY: r * 0.85, altura: r * 0.75 });
  }
  else {
    x.fillStyle = '#122A47'; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    x.fillStyle = '#FFFFFF'; x.font = `800 200px ${DISPLAY}`; x.fillText(o.apelido.slice(0, 1).toUpperCase(), cx, cy + 70);
  }
  x.restore();

  x.fillStyle = '#FFFFFF';
  cabe(x, o.apelido.toUpperCase(), W - 120, (n) => `800 ${n}px ${DISPLAY}`, 150);
  x.fillText(o.apelido.toUpperCase(), W / 2, 815);
  const sub = [o.time, o.categoria].filter(Boolean).join(' · ');
  if (sub) { x.fillStyle = '#C9D3E2'; x.font = `600 38px ${CORPO}`; x.fillText(sub, W / 2, 868); }

  // resumo em pílulas
  const pilulas = [`${o.gols} ${o.gols === 1 ? 'gol' : 'gols'}`, o.titulos > 0 && `${o.titulos} ${o.titulos === 1 ? 'título' : 'títulos'}`, o.craque > 0 && `${o.craque}× craque`].filter(Boolean) as string[];
  x.font = `700 32px ${CORPO}`;
  const larg = pilulas.map((t) => x.measureText(t).width + 56);
  let px = W / 2 - (larg.reduce((a, b) => a + b, 0) + (pilulas.length - 1) * 16) / 2;
  pilulas.forEach((t, i) => {
    x.fillStyle = o.fundo ? 'rgba(1,22,44,0.75)' : 'rgba(255,255,255,0.08)'; caixa(x, px, 898, larg[i], 64, 32); x.fill();
    x.strokeStyle = '#1C3A63'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#E9C46A'; x.fillText(t, px + larg[i] / 2, 942);
    px += larg[i] + 16;
  });

  // cartão branco com QR
  const by = 1030, bh = 260;
  x.fillStyle = '#FFFFFF'; caixa(x, 70, by, W - 140, bh, 28); x.fill();
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'M'); qr.addData(o.link); qr.make();
  const n = qr.getModuleCount(), lado = 210, m = lado / n, qx = 105, qy = by + 25;
  x.fillStyle = '#01162C';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (qr.isDark(i, j)) x.fillRect(qx + j * m, qy + i * m, Math.ceil(m), Math.ceil(m));
  x.textAlign = 'left';
  x.fillStyle = '#01162C';
  cabe(x, chamada, 600, (k) => `800 ${k}px ${DISPLAY}`, 64);
  x.fillText(chamada, 350, by + 110);
  x.fillStyle = '#33465E'; x.font = `600 30px ${CORPO}`;
  x.fillText('Aponte a câmera ou toque', 350, by + 165);
  x.fillText('no link da mensagem', 350, by + 205);
  return paraBlob(c);
}
