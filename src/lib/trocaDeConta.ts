import { definirJogadorAtivo } from './ativo';
import { esquecerPapeis } from './papel';
import { supabase } from './supabase';

/**
 * Celular ou computador usado por mais de uma pessoa: ao sair da conta, ou quando
 * outra pessoa entra, o app esquece o que era da conta anterior (atleta aberto,
 * papel de parede, time escolhido no painel do técnico).
 */
const ULTIMO = 'craque:ultimo-usuario';
const DA_CONTA = ['craque:tec-time', 'craque:tec-cat'];
const DA_SESSAO = ['craque:inicio-atleta', 'craque:aba-jogador', 'craque:boas-vindas'];

export function esquecerDaContaAnterior() {
  esquecerPapeis();
  try {
    DA_CONTA.forEach((k) => localStorage.removeItem(k));
    DA_SESSAO.forEach((k) => sessionStorage.removeItem(k));
  } catch { /* sem armazenamento */ }
  definirJogadorAtivo(null);
}

supabase.auth.onAuthStateChange((evento, sessao) => {
  if (evento === 'SIGNED_OUT') { esquecerDaContaAnterior(); return; }
  const id = sessao?.user.id;
  if (!id) return;
  try {
    const antes = localStorage.getItem(ULTIMO);
    if (antes && antes !== id) esquecerDaContaAnterior();
    localStorage.setItem(ULTIMO, id);
  } catch { /* sem armazenamento */ }
});
