import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Premio } from './tipos';

/** Prêmios individuais que a pessoa pode ver (só dos atletas da família dela). */
export function usePremios() {
  const [premios, setPremios] = useState<Premio[]>([]);
  const recarregar = useCallback(async () => {
    const { data } = await supabase.from('premios').select('id, jogador_id, campeonato_id, tipo, descricao, gols');
    setPremios((data as Premio[]) ?? []);
  }, []);
  useEffect(() => { recarregar(); }, [recarregar]);
  return { premios, recarregar };
}
