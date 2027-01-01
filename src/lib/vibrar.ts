/**
 * Resposta ao toque: um lugar só para toda a vibração do app.
 * Chamar no clique (nunca em rolagem ou digitação). Aparelho sem vibração: não faz nada e não dá erro.
 */
export type TipoVibracao = 'toque' | 'sucesso' | 'erro';
export type NivelVibracao = 'desligada' | 'suave' | 'media';

const CHAVE = 'craque:vibracao';
const PADROES: Record<TipoVibracao, number[]> = {
  toque: [12],
  sucesso: [15, 45, 30],
  erro: [25, 35, 25, 35, 25],
};

export function nivelVibracao(): NivelVibracao {
  try {
    const n = localStorage.getItem(CHAVE);
    return n === 'desligada' || n === 'media' ? n : 'suave';
  } catch { return 'suave'; }
}
export function escolherVibracao(n: NivelVibracao) {
  try { localStorage.setItem(CHAVE, n); } catch { /* sem armazenamento */ }
}

/** Padrão em milissegundos para o nível escolhido (Média = o dobro do tempo); null = desligada. */
export function padraoVibracao(tipo: TipoVibracao, nivel: NivelVibracao): number[] | null {
  if (nivel === 'desligada') return null;
  return PADROES[tipo].map((ms) => (nivel === 'media' ? ms * 2 : ms));
}

export function vibrar(tipo: TipoVibracao) {
  const padrao = padraoVibracao(tipo, nivelVibracao());
  if (!padrao) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(padrao);
    else toqueIphone();
  } catch { /* fica só o efeito visual */ }
}

/**
 * iPhone: o Safari não tem navigator.vibrate. Alternativa: o interruptor nativo (<input type="checkbox" switch>)
 * dá um toque leve quando é acionado pelo <label>. Não há força nem padrão: é sempre um toque só.
 * Onde o Safari não permitir, nada acontece e fica só o efeito visual.
 */
function toqueIphone() {
  if (typeof document === 'undefined' || !('switch' in HTMLInputElement.prototype)) return;
  const label = document.createElement('label');
  label.ariaHidden = 'true';
  label.style.display = 'none';
  const chave = document.createElement('input');
  chave.type = 'checkbox';
  chave.setAttribute('switch', '');
  label.appendChild(chave);
  document.head.appendChild(label);
  label.click();
  label.remove();
}
