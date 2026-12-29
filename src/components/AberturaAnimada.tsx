import { useEffect, useState } from 'react';
import type React from 'react';
import { somAberturaLigado, tocarTorcida } from '../lib/somAbertura';

const DURACAO = 2300;
const DURACAO_COM_SOM = 3000;  // dá tempo de ver "Toque para entrar" e tocar
const DEPOIS_DO_TOQUE = 1500;

/** Só ao abrir o app, e nunca para quem pediu "reduzir movimento" no celular. */
function querAbertura() {
  try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
}

/**
 * Abertura animada (uns 2 segundos): o arco vermelho se desenha, o jogador entra,
 * a bola chega girando e o raio do chute acende; depois o nome e o slogan.
 * O app carrega por baixo. Tocar: a torcida grita (se o som estiver ligado) e o app abre.
 */
export function AberturaAnimada() {
  const [ativa, setAtiva] = useState(querAbertura);
  const [tocou, setTocou] = useState(false);
  const [comSom] = useState(somAberturaLigado);
  useEffect(() => {
    if (!ativa) return;
    const t = setTimeout(() => setAtiva(false), tocou ? DEPOIS_DO_TOQUE : comSom ? DURACAO_COM_SOM : DURACAO);
    return () => clearTimeout(t);
  }, [ativa, tocou, comSom]);
  if (!ativa) return null;
  function tocar() {
    if (tocou) return setAtiva(false);
    if (!comSom) return setAtiva(false);
    tocarTorcida();
    setTocou(true);
  }
  return (
    <div className={`abertura-animada${tocou ? ' tocou' : ''}`} role="button" tabIndex={0}
      style={{ '--aa-fim': comSom ? '2.55s' : '1.85s' } as React.CSSProperties}
      aria-label={comSom ? 'Abrindo o Craque da Vez. Toque para entrar com a torcida.' : 'Abrindo o Craque da Vez. Toque para pular.'}
      onClick={tocar} onKeyDown={tocar}>
      <div className="aa-logo">
        <img className="aa-arco" src="/abertura/arco.webp" alt="" />
        <img className="aa-jogador" src="/abertura/jogador.webp" alt="" />
        <img className="aa-raio" src="/abertura/raio.webp" alt="" />
        <img className="aa-bola" src="/abertura/bola.webp" alt="" />
        <img className="aa-texto" src="/abertura/texto.webp" alt="" />
      </div>
      {comSom && <span className="aa-toque" aria-hidden="true">Toque para entrar 📣</span>}
    </div>
  );
}
