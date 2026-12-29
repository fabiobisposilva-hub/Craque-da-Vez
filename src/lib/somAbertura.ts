/** Som da torcida na abertura: ligado por padrão; a pessoa desliga em Conta. Fica guardado só neste aparelho. */
const CHAVE = 'craque:som-abertura';

export function somAberturaLigado(): boolean {
  try { return localStorage.getItem(CHAVE) !== '0'; } catch { return true; }
}
export function ligarSomAbertura(ligar: boolean) {
  try { localStorage.setItem(CHAVE, ligar ? '1' : '0'); } catch { /* sem armazenamento */ }
}

let audio: HTMLAudioElement | null = null;
/** Toca a torcida (só depois de um toque: o celular não deixa tocar sozinho). Continua tocando com o app já aberto. */
export function tocarTorcida() {
  if (!somAberturaLigado()) return;
  try {
    audio ??= new Audio('/abertura/torcida.mp3');
    audio.volume = 0.7;
    audio.currentTime = 0;
    void audio.play().catch(() => {});
  } catch { /* sem som neste aparelho */ }
}
