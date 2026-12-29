export type Visibilidade = 'publico' | 'aprovados' | 'privado';

export interface Jogador {
  id: string;
  nome: string;
  apelido: string;
  data_nascimento: string;
  perna_dominante: 'direita' | 'esquerda' | 'ambidestro' | null;
  funcao?: 'linha' | 'goleiro';
  foto_url: string | null;
  capa_url: string | null;
  visibilidade: Visibilidade;
  /** Amigos que seguem podem ver foto do perfil, papel de parede e fotos dos troféus (a família liga). */
  amigos_veem_fotos?: boolean;
  /** Links temporários para mostrar as fotos privadas (preenchidos ao carregar). */
  foto_link?: string | null;
  capa_link?: string | null;
}

export interface Time {
  id: string;
  nome: string;
  modalidade: 'futsal' | 'campo' | 'society';
  cor: string | null;
  escudo_url: string | null;
  tipo: 'particular' | 'tecnico';
  dono_id: string;
  codigo: string;
}

export interface JogadorTime {
  jogador_id: string;
  time_id: string;
  posicao: string | null;
  numero_camisa: number | null;
  status: 'convidado' | 'ativo';
  /** Categoria em que joga neste time (padrão ao lançar jogos). */
  categoria?: string | null;
  /** Começou a jogar neste time (aaaa-mm-dd). */
  inicio?: string | null;
  /** Jogou até (vazio = time atual). */
  fim?: string | null;
  /** O técnico vê o dia do aniversário (dia e mês). Só a família escolhe. */
  mostra_aniversario?: boolean;
}

const mesAno = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '').replace(' de ', '/');
/** "Atual · desde mar/2024" ou "Finalizado · mar/2024 – dez/2025". */
export function periodoNoTime(v: Pick<JogadorTime, 'inicio' | 'fim'>): string {
  if (v.fim) return `Finalizado · ${v.inicio ? `${mesAno(v.inicio)} – ` : 'até '}${mesAno(v.fim)}`;
  return v.inicio ? `Atual · desde ${mesAno(v.inicio)}` : 'Atual';
}

export interface Campeonato {
  id: string;
  time_id: string;
  nome: string;
  temporada: number;
  categoria: string | null;
  situacao: 'andamento' | 'campeao' | 'vice' | 'terceiro' | 'eliminado';
}

export interface Jogo {
  id: string;
  time_id: string;
  categoria: string;
  data_hora: string;
  adversario: string;
  tipo: 'amistoso' | 'treino' | 'pelada' | 'campeonato';
  campeonato_id: string | null;
  fase: string | null;
  local: string | null;
  casa_fora: 'casa' | 'fora' | null;
  gols_pro: number;
  gols_contra: number;
  resultado: 'V' | 'E' | 'D';
  origem: 'tecnico' | 'responsavel';
  oficial: boolean;
  substituido_por: string | null;
  ao_vivo: boolean;
  /** false = horário passou mas ninguém salvou o resultado final ainda */
  encerrado?: boolean;
  /** Mata-mata: jogo único, jogo de ida ou jogo de volta */
  confronto?: 'unico' | 'ida' | 'volta' | null;
  resumo: string | null;
  lancado_por: string;
  /** Quem editou por último e quando (0047). */
  editado_por?: string | null;
  editado_em?: string | null;
  escalacao?: Escalado[] | null;
  penaltis?: boolean;
  penaltis_pro?: number | null;
  penaltis_contra?: number | null;
  cobrancas?: Cobranca[] | null;
  goleiro_penaltis?: string | null;
}

export interface Cobranca {
  lado: 'nos' | 'eles';
  nome: string;
  jogador_id?: string | null;
  resultado: 'gol' | 'defendido' | 'fora';
}

/** Quem venceu a disputa de pênaltis: 'nos', 'eles' ou null. */
export function vencedorPenaltis(j: Pick<Jogo, 'penaltis' | 'penaltis_pro' | 'penaltis_contra' | 'gols_pro' | 'gols_contra'>): 'nos' | 'eles' | null {
  if (!j.penaltis || j.gols_pro !== j.gols_contra || j.penaltis_pro == null || j.penaltis_contra == null || j.penaltis_pro === j.penaltis_contra) return null;
  return j.penaltis_pro > j.penaltis_contra ? 'nos' : 'eles';
}


export interface Escalado {
  nome: string;
  posicao: string;
  numero?: number | null;
  titular: boolean;
  /** Súmula do técnico (jogadores sem conta no app) */
  gols?: number;
  assistencias?: number;
  defesas?: number;
  defesas_dificeis?: number;
  craque?: boolean;
}

export interface Colega {
  id: string;
  time_id: string;
  nome: string;
  posicao: string | null;
  numero: number | null;
}

export interface Adversario {
  id: string;
  nome: string;
  escudo_url: string | null;
  criado_por: string;
}

export type Papel = 'titular' | 'responsavel' | 'leitor';

export interface Participacao {
  jogo_id: string;
  jogador_id: string;
  gols: number;
  assistencias: number;
  amarelos: number;
  vermelho: boolean;
  suspenso_proximo: boolean;
  titular: boolean;
  craque_do_jogo: boolean;
  observacao: string | null;
  goleiro?: boolean;
  gols_sofridos?: number | null;
  defesas?: number;
  defesas_dificeis?: number;
  penaltis_defendidos?: number;
  relato_defesas?: string | null;
}

/** Treino e pelada ficam fora das estatísticas oficiais. */
export const ehOficial = (j: { tipo: string }) => j.tipo !== 'treino' && j.tipo !== 'pelada';
/** Horário do jogo já passou, mas o resultado final ainda não foi salvo. */
export const emAndamento = (j: { encerrado?: boolean; data_hora: string }) => j.encerrado === false && new Date(j.data_hora).getTime() <= Date.now();
/** Jogo que entra nas estatísticas: oficial (não treino/pelada) e já encerrado. */
export const contaNasEstatisticas = (j: { tipo: string; encerrado?: boolean; data_hora: string }) => ehOficial(j) && !emAndamento(j);

export interface Notificacao {
  id: string;
  tipo: string;
  payload: Record<string, unknown>;
  lida: boolean;
  criado_em: string;
}

export const POSICOES = {
  futsal: ['Goleiro', 'Fixo', 'Ala direita', 'Ala esquerda', 'Pivô'],
  campo: ['Goleiro', 'Zagueiro', 'Lateral', 'Volante', 'Meia', 'Ponta', 'Atacante'],
  society: ['Goleiro', 'Zagueiro', 'Lateral', 'Volante', 'Meia', 'Ponta', 'Atacante'],
} as const;

export const FASES = [
  ['grupos', 'Grupos / classificatória'],
  ['oitavas', 'Oitavas'],
  ['quartas', 'Quartas'],
  ['semifinal', 'Semifinal'],
  ['terceiro', 'Disputa de 3º e 4º lugar'],
  ['final', 'Final'],
] as const;

export const SITUACOES: Record<Campeonato['situacao'], string> = {
  andamento: 'Em andamento',
  campeao: 'Campeão',
  vice: 'Vice',
  terceiro: '3º lugar',
  eliminado: 'Eliminado',
};

/** Como chamar o jogador nos botões: apelido ou primeiro nome. */
export function chamarDe(j: { nome: string; apelido?: string | null }): string {
  return j.apelido?.trim() || j.nome.trim().split(/\s+/)[0];
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

export const PARENTESCOS: [string, string][] = [
  ['pai', 'Pai'], ['mae', 'Mãe'], ['avo_m', 'Avô'], ['avo_f', 'Avó'], ['tio', 'Tio'], ['tia', 'Tia'],
  ['padrinho', 'Padrinho'], ['madrinha', 'Madrinha'], ['irmao', 'Irmão'], ['irma', 'Irmã'], ['primo', 'Primo'], ['prima', 'Prima'],
  ['tecnico', 'Técnico'], ['amigo', 'Amigo(a)'], ['outro', 'Outro'],
];
export const nomeParentesco = (p: string | null | undefined) => PARENTESCOS.find(([k]) => k === p)?.[1] ?? 'Não informado';

/** Versão dos documentos de privacidade em vigor (gravada em cada consentimento). */
export const VERSAO_TERMOS = '1.1';

export type TipoPremio = 'artilheiro' | 'melhor_jogador' | 'melhor_goleiro' | 'revelacao' | 'destaque' | 'fair_play' | 'outro';
export interface Premio {
  id: string;
  jogador_id: string;
  campeonato_id: string;
  tipo: TipoPremio;
  descricao: string | null;
  gols: number | null;
}
/** Todos os prêmios (para mostrar). Os que podem ser escolhidos hoje estão em PREMIOS_ESCOLHA. */
export const PREMIOS: [TipoPremio, string, string][] = [
  ['melhor_jogador', 'Melhor do campeonato', '🏆'],
  ['melhor_goleiro', 'Melhor goleiro', '🧤'],
  ['destaque', 'Destaque do campeonato', '🏅'],
  ['artilheiro', 'Artilheiro', '👟'],
  ['revelacao', 'Revelação', '🌟'],
  ['fair_play', 'Fair play', '🤝'],
  ['outro', 'Outro prêmio', '🎖️'],
];
/** Prêmios que se registram no campeonato (o craque da partida vem sozinho dos jogos). */
export const PREMIOS_ESCOLHA = PREMIOS.filter(([k]) => k !== 'fair_play' && k !== 'outro');
export const nomePremio = (p: Pick<Premio, 'tipo' | 'descricao'>) => (p.tipo === 'outro' && p.descricao ? p.descricao : PREMIOS.find(([k]) => k === p.tipo)?.[1] ?? 'Prêmio');
export const iconePremio = (t: TipoPremio) => PREMIOS.find(([k]) => k === t)?.[2] ?? '🏅';

export interface TemporadaAntiga {
  id: string;
  jogador_id: string;
  ano: number;
  time_nome: string;
  modalidade: 'futsal' | 'campo' | 'society';
  jogos: number;
  gols: number;
  assistencias: number;
  titulos: number;
  vices: number;
}

/** Nome do ícone (componente Ic) de cada prêmio. */
export const iconeDoPremio = (t: TipoPremio): string =>
  ({ melhor_jogador: 'trofeu', melhor_goleiro: 'luva', destaque: 'medalha', artilheiro: 'bola', revelacao: 'estrela', fair_play: 'usuarios', outro: 'medalha' })[t] ?? 'medalha';

type JogoConfronto = Pick<Jogo, 'id' | 'time_id' | 'campeonato_id' | 'fase' | 'adversario' | 'confronto' | 'gols_pro' | 'gols_contra' | 'substituido_por' | 'encerrado' | 'data_hora'>;
/** O outro jogo do confronto (ida ↔ volta): mesmo time, campeonato, fase e adversário. */
export function outroJogoDoConfronto<T extends JogoConfronto>(g: Pick<JogoConfronto, 'id' | 'time_id' | 'campeonato_id' | 'fase' | 'adversario' | 'confronto'>, jogos: T[]): T | undefined {
  if (!g.campeonato_id || !g.fase || (g.confronto !== 'ida' && g.confronto !== 'volta')) return undefined;
  const outro = g.confronto === 'ida' ? 'volta' : 'ida';
  const adv = g.adversario.trim().toLowerCase();
  return jogos.find((x) => x.id !== g.id && !x.substituido_por && x.time_id === g.time_id && x.campeonato_id === g.campeonato_id
    && x.fase === g.fase && x.confronto === outro && x.adversario.trim().toLowerCase() === adv);
}
/** Placar agregado (ida + volta), só quando os dois jogos já têm resultado. */
export function agregado(g: JogoConfronto, jogos: JogoConfronto[]): { pro: number; contra: number } | null {
  const o = outroJogoDoConfronto(g, jogos);
  if (!o || g.encerrado === false || o.encerrado === false || new Date(o.data_hora).getTime() > Date.now() || new Date(g.data_hora).getTime() > Date.now()) return null;
  return { pro: g.gols_pro + o.gols_pro, contra: g.gols_contra + o.gols_contra };
}
export const NOME_CONFRONTO = { unico: 'Jogo único', ida: 'Jogo de ida', volta: 'Jogo de volta' } as const;

/** " (4 × 3 pên.)" quando o jogo foi decidido nos pênaltis; vazio nos outros. */
export function textoPenaltis(g: { penaltis?: boolean | null; penaltis_pro?: number | null; penaltis_contra?: number | null }): string {
  return g.penaltis && g.penaltis_pro != null && g.penaltis_contra != null ? ` (${g.penaltis_pro} × ${g.penaltis_contra} pên.)` : '';
}
