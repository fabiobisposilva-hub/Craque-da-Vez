/**
 * Recorta a pessoa da foto (tira o fundo) com a IA RMBG-1.4, rodando no próprio celular.
 * A foto não sai do aparelho e nada fica guardado: ao fechar, `limparRecorte` apaga a ferramenta
 * baixada (~65 MB) e libera a memória.
 */
const MODELO = 'briaai/RMBG-1.4';
const CACHE_IA = 'transformers-cache';
type Saida = { toCanvas: () => HTMLCanvasElement | OffscreenCanvas };
type Pipe = ((u: string) => Promise<Saida[]>) & { dispose?: () => Promise<unknown> };
let carregando: Promise<Pipe> | null = null;

function abrir(progresso?: (pct: number) => void): Promise<Pipe> {
  if (carregando) return carregando;
  carregando = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    const onnx = env.backends.onnx as { wasm?: { wasmPaths?: string } };
    if (onnx.wasm) onnx.wasm.wasmPaths = '/ort/';
    const tamanhos: Record<string, [number, number]> = {};
    const cb = (e: { status?: string; file?: string; loaded?: number; total?: number }) => {
      if (e.status !== 'progress' || !e.file) return;
      tamanhos[e.file] = [e.loaded ?? 0, e.total ?? 0];
      const [a, b] = Object.values(tamanhos).reduce(([x, y], [l, t]) => [x + l, y + t], [0, 0]);
      if (b > 0) progresso?.(Math.round((a / b) * 100));
    };
    // roda no processador (wasm): na placa de vídeo do celular (WebGPU) o modelo compacto erra o recorte
    return pipeline('background-removal', MODELO, { dtype: 'q8', device: 'wasm', progress_callback: cb }) as unknown as Promise<Pipe>;
  })();
  carregando.catch(() => { carregando = null; });
  return carregando;
}

/** Apaga a ferramenta de recorte do celular e libera a memória. */
export async function limparRecorte() {
  const p = carregando; carregando = null;
  try { await (await p)?.dispose?.(); } catch { /* já estava fechada */ }
  try { await caches.delete(CACHE_IA); } catch { /* navegador sem cache */ }
}

/** Abre a foto do jeito que o celular conseguir (alguns formatos, como HEIC, só abrem por um dos caminhos). */
async function abrirFoto(foto: Blob): Promise<{ desenho: CanvasImageSource; w: number; h: number; fim: () => void }> {
  const url = URL.createObjectURL(foto);
  try {
    const i = new Image(); i.src = url; await i.decode();
    return { desenho: i, w: i.naturalWidth, h: i.naturalHeight, fim: () => URL.revokeObjectURL(url) };
  } catch { URL.revokeObjectURL(url); }
  try {
    const b = await createImageBitmap(foto);
    return { desenho: b, w: b.width, h: b.height, fim: () => b.close() };
  } catch {
    throw new Error('Não consegui abrir essa foto (o formato dela não é aceito pelo navegador). Escolha outra foto, ou tire um print dela e use o print.');
  }
}

/** Diminui a foto (fotos de celular são enormes) antes de recortar. */
async function reduzir(foto: Blob, max = 1600): Promise<string> {
  const f = await abrirFoto(foto);
  try {
    const k = Math.min(1, max / Math.max(f.w, f.h));
    const c = document.createElement('canvas'); c.width = Math.round(f.w * k); c.height = Math.round(f.h * k);
    c.getContext('2d')!.drawImage(f.desenho, 0, 0, c.width, c.height);
    const b: Blob = await new Promise((ok, erro) => c.toBlob((x) => (x ? ok(x) : erro(new Error('Não consegui abrir a foto.'))), 'image/jpeg', 0.95));
    return URL.createObjectURL(b);
  } finally { f.fim(); }
}

/**
 * Fica só com a maior "mancha" do recorte (o atleta) e apaga as outras
 * (outro jogador separado dele, pedaços soltos do fundo). Quem estiver encostado no atleta
 * continua e pode ser apagado com o dedo na conferência.
 */
function manterMaior(img: ImageData) {
  const { width: w, height: h, data } = img; const n = w * h;
  const cheio = new Uint8Array(n); for (let i = 0; i < n; i++) cheio[i] = data[i * 4 + 3] > 64 ? 1 : 0;
  // 1) afina o recorte para cortar as "pontes" finas (sombra no chão, braço encostado de leve)
  const k = Math.max(3, Math.round(Math.max(w, h) / 160));
  const afinar = (m: Uint8Array) => { const r = m.slice(); for (let i = 0; i < n; i++) if (m[i]) { const x = i % w; if ((x > 0 && !m[i - 1]) || (x < w - 1 && !m[i + 1]) || (i >= w && !m[i - w]) || (i < n - w && !m[i + w])) r[i] = 0; } return r; };
  const engrossar = (m: Uint8Array) => { const r = m.slice(); for (let i = 0; i < n; i++) if (m[i]) { const x = i % w; if (x > 0) r[i - 1] = 1; if (x < w - 1) r[i + 1] = 1; if (i >= w) r[i - w] = 1; if (i < n - w) r[i + w] = 1; } return r; };
  let fino = cheio; for (let t = 0; t < k; t++) fino = afinar(fino);
  // 2) acha a maior mancha (o atleta)
  const rotulo = new Int32Array(n); const fila = new Int32Array(n);
  let melhor = 0, tamMelhor = 0, atual = 0;
  for (let i = 0; i < n; i++) {
    if (rotulo[i] || !fino[i]) continue;
    atual++; let ini = 0, fim = 0, tam = 0; fila[fim++] = i; rotulo[i] = atual;
    while (ini < fim) {
      const p = fila[ini++]; tam++; const x = p % w;
      if (x > 0 && !rotulo[p - 1] && fino[p - 1]) { rotulo[p - 1] = atual; fila[fim++] = p - 1; }
      if (x < w - 1 && !rotulo[p + 1] && fino[p + 1]) { rotulo[p + 1] = atual; fila[fim++] = p + 1; }
      if (p >= w && !rotulo[p - w] && fino[p - w]) { rotulo[p - w] = atual; fila[fim++] = p - w; }
      if (p < n - w && !rotulo[p + w] && fino[p + w]) { rotulo[p + w] = atual; fila[fim++] = p + w; }
    }
    if (tam > tamMelhor) { tamMelhor = tam; melhor = atual; }
  }
  if (!melhor) return;
  // 3) devolve a espessura do atleta (e a borda macia), sem trazer de volta os outros
  let manter = new Uint8Array(n); for (let i = 0; i < n; i++) if (rotulo[i] === melhor) manter[i] = 1;
  for (let t = 0; t < k + 4; t++) manter = engrossar(manter);
  for (let i = 0; i < n; i++) if (!manter[i]) data[i * 4 + 3] = 0;
}

/** Devolve um PNG transparente só com a pessoa, já cortado nas bordas. */
export async function recortarPessoa(foto: Blob, aviso?: (etapa: 'baixando' | 'recortando', pct?: number) => void): Promise<Blob> {
  // abre a foto antes de baixar a ferramenta: se o formato não for aceito, avisa na hora
  const url = await reduzir(foto);
  try {
    aviso?.('baixando', 0);
    const p = await abrir((pct) => aviso?.('baixando', pct));
    aviso?.('recortando');
    let saida: Saida;
    try { [saida] = await p(url); }
    catch { throw new Error('Não consegui recortar essa foto. Tente outra, com o atleta de corpo inteiro.'); }
    const src = saida.toCanvas() as HTMLCanvasElement;
    const w = src.width, h = src.height;
    const sx = src.getContext('2d')!;
    const imagem = sx.getImageData(0, 0, w, h);
    manterMaior(imagem); sx.putImageData(imagem, 0, 0);
    const px = imagem.data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, cheios = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = px[(y * w + x) * 4 + 3];
      if (a > 128) cheios++;
      if (a > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    // recorte que pegou quase nada ou quase a foto toda: não achou a pessoa direito
    const parte = cheios / (w * h);
    if (x1 <= x0 || y1 <= y0 || parte < 0.02 || parte > 0.85)
      throw new Error('Não consegui separar o atleta do fundo nessa foto. Tente outra, com ele de corpo inteiro e o fundo mais limpo.');
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
    c.getContext('2d')!.drawImage(src, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
    return await new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui recortar a foto.'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
