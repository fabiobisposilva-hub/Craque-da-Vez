import { useEffect, useState } from 'react';

const DURACAO = 2300;

/** Só ao abrir o app, e nunca para quem pediu "reduzir movimento" no celular. */
function querAbertura() {
  try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
}

/**
 * Abertura animada (uns 2 segundos): o arco vermelho se desenha, o jogador entra,
 * a bola chega girando e o raio do chute acende; depois o nome e o slogan.
 * O app carrega por baixo. Tocar pula.
 */
export function AberturaAnimada() {
  const [ativa, setAtiva] = useState(querAbertura);
  useEffect(() => {
    if (!ativa) return;
    const t = setTimeout(() => setAtiva(false), DURACAO);
    return () => clearTimeout(t);
  }, [ativa]);
  if (!ativa) return null;
  return (
    <div className="abertura-animada" role="button" tabIndex={0} aria-label="Abrindo o Craque da Vez. Toque para pular."
      onClick={() => setAtiva(false)} onKeyDown={() => setAtiva(false)}>
      <div className="aa-logo">
        <img className="aa-arco" src="/abertura/arco.webp" alt="" />
        <img className="aa-jogador" src="/abertura/jogador.webp" alt="" />
        <img className="aa-raio" src="/abertura/raio.webp" alt="" />
        <img className="aa-bola" src="/abertura/bola.webp" alt="" />
        <img className="aa-texto" src="/abertura/texto.webp" alt="" />
      </div>
    </div>
  );
}
