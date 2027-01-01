import type { ButtonHTMLAttributes } from 'react';
import { vibrar, type TipoVibracao } from '../lib/vibrar';

// Sem nenhum ouvinte de toque na página, o Safari do iPhone não aplica o efeito de "apertado" (:active)
if (typeof document !== 'undefined') document.addEventListener('touchstart', () => {}, { passive: true });

/**
 * Botão único do app: encolhe ao apertar, volta com balanço, vibra no clique e tem no mínimo 48 px.
 * A aparência continua vindo do className (btn, chip, link...). `vibra={false}` para quem vibra por conta própria.
 */
export function Botao({ className = '', vibra = 'toque', type = 'button', onClick, ...resto }:
  ButtonHTMLAttributes<HTMLButtonElement> & { vibra?: TipoVibracao | false }) {
  return (
    <button {...resto} type={type} className={`toque ${className}`.trim()}
      onClick={(e) => { if (vibra) vibrar(vibra); onClick?.(e); }} />
  );
}
