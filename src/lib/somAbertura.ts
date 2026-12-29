/** Som da torcida na abertura: ligado por padrão; a pessoa desliga em Conta. Fica guardado só neste aparelho. */
const CHAVE = 'craque:som-abertura';

export function somAberturaLigado(): boolean {
  try { return localStorage.getItem(CHAVE) !== '0'; } catch { return true; }
}
export function ligarSomAbertura(ligar: boolean) {
  try { localStorage.setItem(CHAVE, ligar ? '1' : '0'); } catch { /* sem armazenamento */ }
}

let audio: HTMLAudioElement | null = null;
/**
 * Toca a torcida. Devolve false se o celular não deixar tocar sem um toque na tela
 * (iPhone sempre; Android quando o app não está instalado).
 */
export async function tocarTorcida(): Promise<boolean> {
  try {
    audio ??= new Audio('/abertura/torcida.mp3');
    audio.volume = 0.7;
    audio.currentTime = 0;
    await audio.play();
    return true;
  } catch { return false; }
}
