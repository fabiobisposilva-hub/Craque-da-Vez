import { useEffect, useState } from 'react';
import { somAberturaLigado, tocarTorcida } from '../lib/somAbertura';

const DURACAO = 2300;
const DURACAO_COM_SOM = 3000;   // o som tem 3 segundos
const ESPERA_TOQUE = 6000;      // sem toque, segue sem som

/** Só ao abrir o app, e nunca para quem pediu "reduzir movimento" no celular. */
function querAbertura() {
  try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
}

type Fase = 'tentando' | 'esperando' | 'animando' | 'fim';

/**
 * Abertura animada: o arco vermelho se desenha, o jogador entra, a bola chega girando,
 * o raio do chute acende e aparecem o nome e o slogan. O app carrega por baixo.
 * Com o som ligado, a torcida começa junto com a logo. Se o celular não deixar tocar
 * sozinho (iPhone), aparece "Toque para entrar" e o toque começa logo e torcida juntas.
 */
export function AberturaAnimada() {
  const [comSom] = useState(somAberturaLigado);
  const [fase, setFase] = useState<Fase>(() => (!querAbertura() ? 'fim' : comSom ? 'tentando' : 'animando'));
  const [soou, setSoou] = useState(false);

  // tenta tocar sozinho; se o celular bloquear, espera o toque
  useEffect(() => {
    if (fase !== 'tentando') return;
    let vivo = true;
    tocarTorcida().then((ok) => { if (!vivo) return; setSoou(ok); setFase(ok ? 'animando' : 'esperando'); });
    return () => { vivo = false; };
  }, [fase]);
  useEffect(() => {
    if (fase === 'esperando') { const t = setTimeout(() => setFase('animando'), ESPERA_TOQUE); return () => clearTimeout(t); }
    if (fase === 'animando') { const t = setTimeout(() => setFase('fim'), soou ? DURACAO_COM_SOM : DURACAO); return () => clearTimeout(t); }
  }, [fase, soou]);

  if (fase === 'fim') return null;
  function tocar() {
    if (fase === 'esperando') { void tocarTorcida().then(setSoou); setSoou(true); setFase('animando'); }
    else if (fase === 'animando') setFase('fim');
  }
  return (
    <div className="abertura-animada" role="button" tabIndex={0}
      style={{ '--aa-fim': soou ? '2.55s' : '1.85s' } as React.CSSProperties}
      aria-label={fase === 'esperando' ? 'Toque para entrar no Craque da Vez.' : 'Abrindo o Craque da Vez. Toque para pular.'}
      onClick={tocar} onKeyDown={tocar}>
      {fase === 'esperando' && (
        <div className="aa-espera">
          <img src="/abertura/bola-toque.webp" alt="" />
          <span>Toque para entrar 📣</span>
        </div>
      )}
      {fase === 'animando' && (
        <div className="aa-logo">
          <img className="aa-arco" src="/abertura/arco.webp" alt="" />
          <img className="aa-jogador" src="/abertura/jogador.webp" alt="" />
          <img className="aa-raio" src="/abertura/raio.webp" alt="" />
          <img className="aa-bola" src="/abertura/bola.webp" alt="" />
          <img className="aa-texto" src="/abertura/texto.webp" alt="" />
        </div>
      )}
    </div>
  );
}
