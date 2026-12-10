/**
 * Recorta a pessoa da foto (tira o fundo) com a IA BiRefNet, rodando no próprio celular.
 * A foto não sai do aparelho. A IA (~110 MB) é baixada na 1ª vez e fica guardada no celular.
 */
const modelo = () => (globalThis as unknown as { MOD?: string }).MOD ?? 'onnx-community/BiRefNet_lite';
type Pipe = ((u: string) => Promise<{ toCanvas: () => HTMLCanvasElement | OffscreenCanvas }[]>) & { processor?: { image_processor?: { size?: unknown } } };
let carregando: Promise<Pipe> | null = null;
const TAMANHOS = [1024, 768, 512];

async function temWebGPU() {
  try { const g = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu; return !!(g && (await g.requestAdapter())); }
  catch { return false; }
}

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
    const criar = (device: 'webgpu' | 'wasm') =>
      pipeline('background-removal', modelo(), { dtype: ((globalThis as unknown as { DT?: 'q8' }).DT ?? 'fp16'), device, progress_callback: cb }) as unknown as Promise<Pipe>;
    if (await temWebGPU()) { try { return await criar('webgpu'); } catch { /* usa o processador */ } }
    return criar('wasm');
  })();
  carregando.catch(() => { carregando = null; });
  return carregando;
}

/** Diminui a foto (fotos de celular são enormes) antes de recortar. */
async function reduzir(foto: Blob, max = 1600): Promise<string> {
  const bmp = await createImageBitmap(foto);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const b: Blob = await new Promise((ok, erro) => c.toBlob((x) => (x ? ok(x) : erro(new Error('Não consegui abrir a foto.'))), 'image/jpeg', 0.95));
  return URL.createObjectURL(b);
}

/** Devolve um PNG transparente só com a pessoa, já cortado nas bordas. */
export async function recortarPessoa(foto: Blob, aviso?: (etapa: 'baixando' | 'recortando', pct?: number) => void): Promise<Blob> {
  aviso?.('baixando', 0);
  const p = await abrir((pct) => aviso?.('baixando', pct));
  aviso?.('recortando');
  const url = await reduzir(foto);
  try {
    // sem placa de vídeo (WebGPU) a memória do navegador é curta: se faltar, tenta numa resolução menor
    let saida: { toCanvas: () => HTMLCanvasElement | OffscreenCanvas } | undefined;
    for (const lado of TAMANHOS) {
      if (p.processor?.image_processor) p.processor.image_processor.size = { width: lado, height: lado };
      try { [saida] = await p(url); console.info('recorte', lado); break; } catch (e) { if (lado === TAMANHOS[TAMANHOS.length - 1]) throw e; }
    }
    if (!saida) throw new Error('Não consegui recortar a foto.');
    const src = saida.toCanvas() as HTMLCanvasElement;
    const w = src.width, h = src.height;
    const px = src.getContext('2d')!.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) throw new Error('Não encontrei ninguém na foto. Tente uma foto com o atleta de corpo inteiro.');
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
    c.getContext('2d')!.drawImage(src, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
    return await new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui recortar a foto.'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
