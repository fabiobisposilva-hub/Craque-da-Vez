/** Regra da senha nova: a mesma configurada no Supabase (8+ caracteres, com letras e números). */
export const REGRA_SENHA = 'Use pelo menos 8 caracteres, com letras e números.';

/** O que falta na senha nova (null = está boa). Não usar no login: senhas antigas continuam valendo. */
export function problemaDaSenha(senha: string): string | null {
  if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/[0-9]/.test(senha)) return 'A senha precisa ter pelo menos 8 caracteres, com letras e números.';
  return null;
}

/** O Supabase recusou a senha (erro weak_password)? Devolve a explicação em português. */
export function mensagemSenhaRecusada(e: unknown): string | null {
  const o = (typeof e === 'object' && e ? e : {}) as { code?: string; message?: string; reasons?: string[] };
  const msg = o.message ?? String(e ?? '');
  const fraca = o.code === 'weak_password' || /Password should (be at least|contain)|weak.?password/i.test(msg);
  if (!fraca && !/pwned|leaked/i.test(msg)) return null;
  if (o.reasons?.includes('pwned') || /pwned|leaked/i.test(msg)) return 'Essa senha já apareceu em vazamentos na internet. Escolha outra.';
  return 'A senha precisa ter pelo menos 8 caracteres, com letras e números.';
}
