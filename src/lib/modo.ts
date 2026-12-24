import { useEffect, useState } from 'react';
import { cuidoDoTime, type Dados } from './dados';

/** Modo do app para quem é técnico: "tecnico" (times que treina) ou "jogador" (a família e os atletas dela). */
export type Modo = 'tecnico' | 'jogador';
const CHAVE = 'craque:modo';
const EVENTO = 'craque:modo';

function lerSalvo(): Modo | null {
  try { const m = localStorage.getItem(CHAVE); return m === 'tecnico' || m === 'jogador' ? m : null; } catch { return null; }
}
export function definirModo(m: Modo) {
  try { localStorage.setItem(CHAVE, m); } catch { /* sem armazenamento */ }
  window.dispatchEvent(new Event(EVENTO));
}

/** Times em que eu sou o técnico (dono ou colaborador). */
export const timesDoTecnico = (d: Pick<Dados, 'times' | 'meuId' | 'colaboro'>) => d.times.filter((t) => cuidoDoTime(d, t));

/** Modo atual (vale para todas as abas). Quem não é técnico está sempre no modo jogador. */
export function useModo(d: Pick<Dados, 'times' | 'meuId' | 'jogadores' | 'papeis' | 'colaboro'>): [Modo, (m: Modo) => void, boolean] {
  const [salvo, setSalvo] = useState<Modo | null>(lerSalvo);
  useEffect(() => {
    const ouvir = () => setSalvo(lerSalvo());
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  }, []);
  const souTecnico = timesDoTecnico(d).length > 0;
  // sem escolha salva: quem tem atleta da família começa no modo jogador
  const modo: Modo = !souTecnico ? 'jogador' : salvo ?? (d.jogadores.some((j) => d.papeis[j.id]) ? 'jogador' : 'tecnico');
  return [modo, definirModo, souTecnico];
}
