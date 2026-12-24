import { useCallback, useEffect, useState } from 'react';
import { linksDasFotos } from './imagens';
import { supabase } from './supabase';

/** Um atleta no elenco do técnico (do app ou só da súmula). */
export interface AtletaElenco {
  chave: string; jogador_id: string | null; colega_id: string | null;
  nome: string; apelido: string | null; foto_url: string | null; foto_link?: string | null;
  categoria: string | null; numero: number | null; posicoes: string[];
  aniversario: string | null; telefone: string | null; no_app: boolean;
}

export const chamar = (a: Pick<AtletaElenco, 'nome' | 'apelido'>) => a.apelido?.trim() || a.nome.trim().split(' ')[0];

export function useElenco(timeId: string | undefined) {
  const [lista, setLista] = useState<AtletaElenco[] | null>(null);
  const carregar = useCallback(async () => {
    if (!timeId) return;
    const { data, error } = await supabase.rpc('elenco_completo_do_time', { p_time: timeId });
    const l = error ? [] : ((data as AtletaElenco[]) ?? []);
    const links = await linksDasFotos(l.map((a) => a.foto_url ?? '')).catch(() => ({} as Record<string, string>));
    setLista(l.map((a) => ({ ...a, foto_link: a.foto_url ? links[a.foto_url] ?? (a.foto_url.startsWith('http') ? a.foto_url : null) : null })));
  }, [timeId]);
  useEffect(() => { carregar(); }, [carregar]);
  return [lista, carregar] as const;
}

/** "MM-DD" → "12/03" */
export const dataAniversario = (a: string | null) => (a ? `${a.slice(3, 5)}/${a.slice(0, 2)}` : null);

/** Dias até o próximo aniversário (0 = hoje). */
export function diasAte(aniversario: string | null, hoje = new Date()): number | null {
  if (!aniversario) return null;
  const [m, d] = aniversario.split('-').map(Number);
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  let alvo = new Date(hoje.getFullYear(), m - 1, d);
  if (alvo < base) alvo = new Date(hoje.getFullYear() + 1, m - 1, d);
  return Math.round((alvo.getTime() - base.getTime()) / 86400000);
}

/** Link do WhatsApp para um telefone brasileiro (com ou sem DDI). */
export function linkWhats(telefone: string, texto: string) {
  let n = telefone.replace(/\D/g, '');
  if (n.length <= 11) n = '55' + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

/** (61) 99999-9999 enquanto digita */
export function mascaraTelefone(v: string) {
  const n = v.replace(/\D/g, '').slice(0, 11);
  if (n.length <= 2) return n;
  if (n.length <= 7) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, n.length - 4)}-${n.slice(-4)}`;
}
