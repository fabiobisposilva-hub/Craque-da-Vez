import { useEffect, useRef, useState } from 'react';
import { Botao } from './Botao';
import { vibrar } from '../lib/vibrar';

export type EstadoSalvar = 'parado' | 'salvando' | 'salvo' | 'falhou';
const FIM = 0.9; // soltar a partir daqui confirma

/**
 * "Deslize para salvar". Quem não desliza também salva:
 * teclado: Enter ou Espaço; leitor de tela ou toque simples: tocar duas vezes (o primeiro toque pede a confirmação).
 */
export function DeslizarSalvar({ texto, estado, onSalvar }: { texto: string; estado: EstadoSalvar; onSalvar: () => void }) {
  const trilho = useRef<HTMLButtonElement>(null);
  const inicio = useRef<number | null>(null);
  const arrastou = useRef(false);
  const [x, setX] = useState(0);
  const [puxando, setPuxando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  useEffect(() => {
    if (!confirmar) return;
    const t = setTimeout(() => setConfirmar(false), 5000);
    return () => clearTimeout(t);
  }, [confirmar]);

  const curso = () => Math.max(1, (trilho.current?.clientWidth ?? 0) - 60);
  function soltar(cancelado: boolean) {
    if (inicio.current == null) return;
    inicio.current = null; setPuxando(false);
    const chegou = !cancelado && x >= curso() * FIM;
    setX(0);
    if (chegou) { setConfirmar(false); onSalvar(); }
  }

  if (estado === 'falhou') return <Botao className="btn btn-primario" vibra={false} onClick={onSalvar}>Tentar de novo</Botao>;
  const livre = estado === 'parado';
  const rotulo = estado === 'salvando' ? 'Salvando…' : estado === 'salvo' ? 'Jogo salvo' : confirmar ? 'Toque de novo para confirmar' : texto;
  return (
    <>
      <button ref={trilho} type="button" className={`deslizar ${estado}${puxando ? ' puxando' : ''}`} aria-disabled={!livre}
        aria-label={livre && !confirmar ? `${texto.replace(/^Deslize para /, '').replace(/^./, (c) => c.toUpperCase())}. Deslize, ou toque duas vezes.` : rotulo}
        style={{ '--x': `${x}px` } as React.CSSProperties}
        onClick={(e) => {
          if (!livre) return;
          if (arrastou.current) { arrastou.current = false; return; }
          if (e.detail === 0 || confirmar) { setConfirmar(false); onSalvar(); return; } // teclado, ou segundo toque
          vibrar('toque'); setConfirmar(true);
        }}>
        <span className="deslizar-texto" aria-hidden="true">{rotulo}</span>
        <span className="deslizar-pino" aria-hidden="true"
          onPointerDown={(e) => { arrastou.current = false; if (!livre) return; e.currentTarget.setPointerCapture(e.pointerId); inicio.current = e.clientX; setPuxando(true); }}
          onPointerMove={(e) => {
            if (inicio.current == null) return;
            const dx = e.clientX - inicio.current;
            if (Math.abs(dx) > 6) arrastou.current = true;
            setX(Math.min(curso(), Math.max(0, dx)));
          }}
          onPointerUp={() => soltar(false)} onPointerCancel={() => soltar(true)}>
          {estado === 'salvando' ? <i className="deslizar-roda" />
            : <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d={estado === 'salvo' ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6 6l6 6-6 6M13 6l6 6-6 6'} />
              </svg>}
        </span>
      </button>
      <span className="so-leitor" role="status">{livre && !confirmar ? '' : rotulo}</span>
    </>
  );
}
