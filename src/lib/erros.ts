/**
 * Erros técnicos (do banco, da rede, em inglês) não aparecem crus para a família:
 * viram uma mensagem simples, e o detalhe vai só para o console.
 * As mensagens do próprio app (em português) passam como estão.
 */
const REDE = /Failed to fetch|NetworkError|fetch failed|Load failed|network request failed/i;
const TECNICO = /row-level security|violates|relation "|column "|does not exist|permission denied|duplicate key|JWT|schema cache|syntax error|invalid input|null value|PGRST|unexpected|internal server error|status code|\bundefined\b|\bnull\b is not/i;

export const ERRO_GENERICO = 'Algo deu errado. Tente de novo. Se continuar, fale com o suporte.';
export const ERRO_REDE = 'Sem conexão com a internet. Confira e tente de novo.';

export function mensagemTecnica(msg: string): string | null {
  if (REDE.test(msg)) return ERRO_REDE;
  if (!msg.trim() || TECNICO.test(msg)) return ERRO_GENERICO;
  return null;
}
