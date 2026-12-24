/** PDF do Relatório da temporada, em folha A4, desenhado no próprio celular. Só números: sem diário e sem bem-estar. */
import { abrir, montarPdf, rgb } from './retrospectiva';
import type { Relatorio } from './relatorio';

const LW = 1240, LH = 1754; // A4 a 150 dpi
const M = 90, TXT = 'Inter, system-ui, sans-serif';
const sinal = (n: number) => (n > 0 ? `+${n}` : String(n));
type Ctx = CanvasRenderingContext2D;

function cortar(x: Ctx, t: string, max: number) {
  if (x.measureText(t).width <= max) return t;
  while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

interface Pagina { c: HTMLCanvasElement; x: Ctx; y: number }

/** Monta as páginas e devolve os JPEGs (um por página). */
export async function paginasDoRelatorio(r: Relatorio, escala = 1): Promise<HTMLCanvasElement[]> {
  const cor = rgb(r.time.cor), ac = `rgb(${cor.join(',')})`, acTexto = escurecer(cor);
  const escudo = await abrir(r.time.escudo_url);
  const logo = await abrir('/logo-marca.png');
  const cat = r.categoria && r.categoria !== 'Todas' ? r.categoria : 'Todas as categorias';
  const paginas: Pagina[] = [];

  const nova = (): Pagina => {
    const c = document.createElement('canvas'); c.width = LW * escala; c.height = LH * escala;
    const x = c.getContext('2d')!; x.scale(escala, escala);
    x.fillStyle = '#fff'; x.fillRect(0, 0, LW, LH);
    x.fillStyle = ac; x.fillRect(0, 0, LW, 14);
    // cabeçalho
    let tx = M;
    if (escudo) { x.drawImage(escudo, M, 50, 96, 96); tx = M + 120; }
    x.fillStyle = '#111'; x.textAlign = 'left'; x.font = `800 40px ${TXT}`; x.fillText(cortar(x, r.time.nome, LW - tx - M), tx, 92);
    x.fillStyle = '#555'; x.font = `500 24px ${TXT}`;
    x.fillText(`Relatório da temporada ${r.ano} · ${cat}${r.soCampeonatos ? ' · só campeonatos' : ''}`, tx, 132);
    x.fillStyle = '#e2e2e2'; x.fillRect(M, 176, LW - 2 * M, 2);
    const p = { c, x, y: 220 }; paginas.push(p); return p;
  };
  let p = nova();
  const titulo = (t: string) => {
    if (p.y > LH - 260) p = nova();
    p.x.fillStyle = acTexto; p.x.font = `800 30px ${TXT}`; p.x.textAlign = 'left'; p.x.fillText(t.toUpperCase(), M, p.y); p.y += 26;
  };

  // 1. Campanha
  titulo('Campanha');
  const k = r.campanha;
  const kpis: [string, string][] = [[String(k.j), 'Jogos'], [String(k.v), 'Vitórias'], [String(k.e), 'Empates'], [String(k.d), 'Derrotas'],
    [String(k.gp), 'Gols pró'], [String(k.gc), 'Gols sofridos'], [sinal(k.saldo), 'Saldo'], [`${k.aprov}%`, 'Aproveitamento']];
  const cw = (LW - 2 * M - 3 * 20) / 4;
  kpis.forEach(([v, l], i) => {
    const px = M + (i % 4) * (cw + 20), py = p.y + Math.floor(i / 4) * 150;
    p.x.fillStyle = '#f4f5f7'; p.x.beginPath(); p.x.roundRect(px, py, cw, 130, 16); p.x.fill();
    p.x.textAlign = 'center'; p.x.fillStyle = '#111'; p.x.font = `800 52px ${TXT}`; p.x.fillText(v, px + cw / 2, py + 70);
    p.x.fillStyle = '#666'; p.x.font = `600 21px ${TXT}`; p.x.fillText(l, px + cw / 2, py + 108);
  });
  p.y += 350;

  // tabela genérica, que continua na página seguinte quando precisa
  const tabela = (cols: { t: string; w: number; dir?: boolean }[], linhas: string[][]) => {
    const cab = () => {
      p.x.fillStyle = ac; p.x.fillRect(M, p.y, LW - 2 * M, 50);
      p.x.fillStyle = luz(cor) > 0.6 ? '#111' : '#fff'; p.x.font = `700 21px ${TXT}`;
      let cx = M;
      for (const c of cols) { p.x.textAlign = c.dir ? 'right' : 'left'; p.x.fillText(c.t, c.dir ? cx + c.w - 18 : cx + 18, p.y + 33); cx += c.w; }
      p.y += 50;
    };
    cab();
    linhas.forEach((l, i) => {
      if (p.y > LH - 170) { p = nova(); cab(); }
      if (i % 2 === 0) { p.x.fillStyle = '#f4f5f7'; p.x.fillRect(M, p.y, LW - 2 * M, 46); }
      p.x.fillStyle = '#222'; p.x.font = `500 22px ${TXT}`;
      let cx = M;
      cols.forEach((c, j) => { p.x.textAlign = c.dir ? 'right' : 'left'; p.x.fillText(c.dir ? l[j] : cortar(p.x, l[j], c.w - 36), c.dir ? cx + c.w - 18 : cx + 18, p.y + 31); cx += c.w; });
      p.y += 46;
    });
    p.y += 60;
  };

  // 2. Resultado por campeonato
  if (r.porCampeonato.length) {
    titulo('Resultado por campeonato'); p.y += 10;
    const n = 70, resto = LW - 2 * M - 7 * n - 36;
    tabela([{ t: 'Competição', w: resto }, ...['J', 'V', 'E', 'D', 'GP', 'GC', 'SG'].map((t) => ({ t, w: n, dir: true })), { t: '', w: 36 }],
      r.porCampeonato.map((c) => [c.colocacao ? `${c.nome} (${c.colocacao})` : c.nome, ...[c.c.j, c.c.v, c.c.e, c.c.d, c.c.gp, c.c.gc].map(String), sinal(c.c.saldo), '']));
  }

  // 3. Atletas (ordem alfabética, sem ranking)
  if (r.atletas.length) {
    titulo('Atletas'); p.x.fillStyle = '#777'; p.x.font = `400 20px ${TXT}`; p.x.textAlign = 'left';
    p.x.fillText('Em ordem alfabética. Participação em jogos, gols, assistências e vezes craque do jogo.', M, p.y + 8); p.y += 34;
    const n = 130, resto = LW - 2 * M - 4 * n;
    tabela([{ t: 'Atleta', w: resto }, { t: 'Jogos', w: n, dir: true }, { t: 'Gols', w: n, dir: true }, { t: 'Assist.', w: n, dir: true }, { t: 'Craque', w: n, dir: true }],
      r.atletas.map((a) => [a.nome, String(a.jogos), String(a.gols), String(a.assist), String(a.craque)]));
  }
  if (!r.jogos.length) { p.x.fillStyle = '#666'; p.x.font = `500 26px ${TXT}`; p.x.textAlign = 'left'; p.x.fillText('Nenhum jogo lançado nesta temporada.', M, p.y + 20); }

  // rodapé em todas as páginas
  const hoje = new Date().toLocaleDateString('pt-BR');
  paginas.forEach((pg, i) => {
    pg.x.fillStyle = '#e2e2e2'; pg.x.fillRect(M, LH - 100, LW - 2 * M, 2);
    pg.x.fillStyle = '#888'; pg.x.font = `400 19px ${TXT}`; pg.x.textAlign = 'left';
    pg.x.fillText(`Craque da Vez · gerado em ${hoje} · conforme os jogos lançados no app`, M, LH - 60);
    pg.x.textAlign = 'right'; pg.x.fillText(`${i + 1} / ${paginas.length}`, LW - M, LH - 60);
    if (logo) pg.x.drawImage(logo, LW - M - 130, LH - 92, 52, 52 * (logo.height / logo.width || 1));
  });
  return paginas.map((pg) => pg.c);
}

const luz = (c: number[]) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
/** Cor do time legível sobre o branco (cores muito claras, como amarelo, ficam mais escuras). */
function escurecer(c: [number, number, number]): string {
  let k = 0; while (luz(c.map((v) => v * (1 - k))) > 0.5 && k < 0.7) k += 0.1;
  return `rgb(${c.map((v) => Math.round(v * (1 - k))).join(',')})`;
}

export async function pdfDoRelatorio(r: Relatorio): Promise<Blob> {
  const cs = await paginasDoRelatorio(r, 1);
  const jpgs = await Promise.all(cs.map((c) => new Promise<Blob>((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não foi possível montar a página.'))), 'image/jpeg', 0.9))));
  return montarPdf(jpgs, { pw: 595, ph: 842, w: LW, h: LH });
}
