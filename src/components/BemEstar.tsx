
/**
 * Bem-estar depois do jogo (perguntas de um toque do diário). Não é diagnóstico.
 * Regra (garantida no banco): sem autorização da família o técnico não vê nada; com autorização vê o
 * sentimento e as respostas de "fora do jogo"; os textos só quando o registro é "Família e professor".
 */

export const NO_JOGO: [string, string][] = [
  ['confiante', '😎 Confiante e tranquilo'], ['bem', '🙂 Bem, me diverti'], ['normal', '😐 Normal'], ['ansioso', '😬 Ansioso ou nervoso'],
  ['medo', '😟 Com medo de errar'], ['sem_vontade', '😔 Sem vontade, não curti'],
];
export const foraOpcoes = (adulto: boolean): [string, string][] => adulto
  ? [['tudo_bem', '😄 Tudo bem: dormindo bem e tranquilo'], ['cansado', '😴 Cansado ou dormindo mal'], ['escola', '💼 Preocupado com trabalho ou estudos'], ['casa', '😢 Triste ou preocupado com algo pessoal']]
  : [['tudo_bem', '😄 Tudo bem: dormindo bem, casa e escola tranquilas'], ['cansado', '😴 Cansado ou dormindo mal'], ['escola', '📚 Preocupado com a escola'], ['casa', '😢 Triste ou preocupado com algo de casa']];
export const CONVERSAR: [string, string][] = [['nao', '👍 Não precisa'], ['familia', '👨‍👩‍👦 Com minha família'], ['professor', '🧢 Com o professor']];

export interface RespostaBemEstar { no_jogo: string | null; fora: string | null; conversar: string | null; texto?: string | null }
/** Resposta "difícil" (para o alerta amarelo quando se repete em 2 jogos seguidos). */
export const dificil = (r: RespostaBemEstar) => ['ansioso', 'medo', 'sem_vontade'].includes(r.no_jogo ?? '') || ['cansado', 'escola', 'casa'].includes(r.fora ?? '');
/** 🔴 pediu o professor no último jogo · 🟡 resposta difícil em 2 jogos seguidos · 🟢 tudo bem. */
export function sinal(entradas: RespostaBemEstar[]): 'vermelho' | 'amarelo' | 'verde' | null {
  const com = entradas.filter((e) => e.no_jogo || e.fora || e.conversar);
  if (!com.length) return null;
  if (com[0].conversar === 'professor') return 'vermelho';
  if (com.length > 1 && dificil(com[0]) && dificil(com[1])) return 'amarelo';
  return 'verde';
}

/** O mesmo aviso no diário, na lista do diário, em Privacidade e no Acompanhamento do técnico. */
export const AVISO_DIARIO = '🔒 O diário é da família. O técnico só vê se a família autorizar em Conta → Privacidade: aí ele vê como o atleta se sentiu e as respostas de “fora do jogo”. O que o atleta escreveu só aparece para ele quando o atleta marca “Família e professor”. A autorização pode ser retirada quando quiser e vale na hora.';
