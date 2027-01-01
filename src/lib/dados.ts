import { useCallback, useEffect, useState } from 'react';
import { linksDasFotos } from './imagens';
import { supabase } from './supabase';
import type { Adversario, Campeonato, Colega, Jogador, JogadorTime, Jogo, Papel, Participacao, Time } from './tipos';

export interface Dados {
  meuId: string | null;
  jogadores: Jogador[];
  times: Time[];
  vinculos: JogadorTime[];
  jogos: Jogo[];
  participacoes: Participacao[];
  campeonatos: Campeonato[];
  adversarios: Adversario[];
  colegas: Colega[];
  /** Catálogo de escudos (Brasília): usado quando o time/adversário não tem escudo próprio */
  catalogo: { nome: string; escudo_url: string }[];
  /** Meu papel em cada jogador: titular/responsável editam, leitor só vê. */
  papeis: Record<string, Papel>;
  /** Times do técnico em que sou colaborador (não dono). */
  colaboro: string[];
}

const vazio: Dados = { meuId: null, jogadores: [], times: [], vinculos: [], jogos: [], participacoes: [], campeonatos: [], adversarios: [], colegas: [], catalogo: [], papeis: {}, colaboro: [] };

/** Tudo o que o usuário pode ver (a RLS do banco limita). Escala de família e time: cabe numa carga só. */
export async function carregarTudo(): Promise<Dados> {
  // getSession lê do próprio celular (não vai ao servidor): mais rápido que getUser
  const { data: sess } = await supabase.auth.getSession();
  const meuId = sess.session?.user.id ?? null;
  const [j, t, v, g, p, c, a, r, k, cat, col] = await Promise.all([
    supabase.from('jogadores').select('*').order('nome'),
    supabase.from('times').select('*').order('nome'),
    supabase.from('jogador_times').select('*'),
    supabase.from('jogos').select('*').order('data_hora', { ascending: false }),
    supabase.from('jogo_participacoes').select('*'),
    supabase.from('campeonatos').select('*').order('temporada', { ascending: false }),
    supabase.from('adversarios').select('*'),
    supabase.from('jogador_responsaveis').select('jogador_id, papel').eq('usuario_id', meuId ?? '').eq('status', 'ativo'),
    supabase.from('time_colegas').select('*').order('nome'),
    supabase.from('escudos_catalogo').select('nome, escudo_url'),
    supabase.rpc('meus_times_colaborador'),
  ]);
  const erro = j.error ?? t.error ?? v.error ?? g.error ?? p.error ?? c.error;
  if (erro) throw erro;
  const jogadores = j.data as Jogador[];
  // Técnico: os atletas do elenco dos times dele chegam só com nome, apelido e ano (sem foto, sem data completa)
  const colaboro = col.error ? [] : ((col.data ?? []) as string[]);
  const meusTimes = ((t.data ?? []) as Time[]).filter((x) => x.dono_id === meuId || colaboro.includes(x.id));
  for (const tm of meusTimes) {
    const { data: el } = await supabase.rpc('elenco_do_time', { p_time: tm.id });
    for (const e of (el ?? []) as { id: string; nome: string; apelido: string; ano_nascimento: number }[]) {
      if (!jogadores.some((x) => x.id === e.id))
        jogadores.push({ id: e.id, nome: e.nome, apelido: e.apelido, data_nascimento: `${e.ano_nascimento}-01-01`, perna_dominante: null, foto_url: null, capa_url: null, visibilidade: 'aprovados' });
    }
  }
  const links = await linksDasFotos(jogadores.flatMap((x) => [x.foto_url ?? '', x.capa_url ?? '']));
  for (const x of jogadores) {
    x.foto_link = x.foto_url ? (links[x.foto_url] ?? (x.foto_url.startsWith('http') ? x.foto_url : null)) : null;
    x.capa_link = x.capa_url ? (links[x.capa_url] ?? (x.capa_url.startsWith('http') ? x.capa_url : null)) : null;
  }
  const papeis: Record<string, Papel> = {};
  for (const linha of (r.data ?? []) as { jogador_id: string; papel: Papel }[]) papeis[linha.jogador_id] = linha.papel;
  return {
    meuId,
    jogadores,
    times: t.data as Time[],
    vinculos: v.data as JogadorTime[],
    jogos: g.data as Jogo[],
    participacoes: p.data as Participacao[],
    campeonatos: c.data as Campeonato[],
    adversarios: a.error ? [] : (a.data as Adversario[]), // antes do SQL novo a tabela não existe
    colegas: k.error ? [] : (k.data as Colega[]),
    catalogo: cat.error ? [] : (cat.data as Dados['catalogo']),
    papeis,
    colaboro,
  };
}

/** Cuido deste time do técnico (sou o dono ou colaborador)? Lançar, editar, escalação, elenco e campeonatos. */
export function cuidoDoTime(d: Pick<Dados, 'meuId' | 'colaboro'>, t: { id: string; tipo: string; dono_id: string | null } | null | undefined): boolean {
  return !!t && t.tipo === 'tecnico' && (t.dono_id === d.meuId || d.colaboro.includes(t.id));
}
/** Sou o técnico dono? Excluir, convidar colaboradores, convocar e acompanhamento. */
export function souDonoDoTime(d: Pick<Dados, 'meuId'>, t: { tipo: string; dono_id: string | null } | null | undefined): boolean {
  return !!t && t.tipo === 'tecnico' && t.dono_id === d.meuId;
}

/** Posso editar este jogador? (família convidada só para ver não pode) */
/**
 * Time em que eu sou o técnico aparece para o jogador escolhido?
 * Se algum atleta meu joga nele (ex.: o pai é técnico e jogador), só para esse atleta: as contas não se misturam.
 * Se nenhum atleta meu joga nele (só treino), aparece sempre.
 */
export function tecnicoVisivel(d: Pick<Dados, 'meuId' | 'vinculos' | 'papeis' | 'colaboro'>, t: { id: string; tipo: string; dono_id: string | null }, ativoId?: string | null): boolean {
  if (!cuidoDoTime(d, t)) return false;
  const meusNoTime = d.vinculos.filter((v) => v.time_id === t.id && v.status === 'ativo' && d.papeis[v.jogador_id]).map((v) => v.jogador_id);
  return !meusNoTime.length || (!!ativoId && meusNoTime.includes(ativoId));
}

export function podeEditar(d: Pick<Dados, 'papeis'>, jogadorId: string): boolean {
  const p = d.papeis[jogadorId];
  return p === 'titular' || p === 'responsavel';
}

/** Escudo do adversário pelo nome: o meu primeiro, depois o de qualquer usuário. */
export function escudoDoAdversario(d: Pick<Dados, 'adversarios' | 'meuId'> & { catalogo?: Dados['catalogo']; times?: Dados['times'] }, nome: string): string | null {
  const n = nome.trim().toLowerCase();
  const iguais = d.adversarios.filter((a) => a.nome.trim().toLowerCase() === n && a.escudo_url);
  // Adversário com o mesmo nome de um time que a pessoa já vê (ex.: Cerrado × Cerrado): usa o escudo desse time
  const meuTime = d.times?.find((t) => t.nome.trim().toLowerCase() === n && t.escudo_url)?.escudo_url;
  return (iguais.find((a) => a.criado_por === d.meuId) ?? iguais[0])?.escudo_url ?? meuTime ?? escudoDoCatalogo(d, nome);
}
/** Escudo do catálogo de Brasília pelo nome do time (sem diferenciar maiúsculas e acentos). */
export function escudoDoCatalogo(d: { catalogo?: Dados['catalogo'] }, nome: string): string | null {
  const k = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return d.catalogo?.find((c) => k(c.nome) === k(nome))?.escudo_url ?? null;
}

// ---------- Dados guardados uma vez e compartilhados por todas as telas ----------
// Antes, cada tela pedia tudo de novo ao servidor (9 consultas). Agora: carrega uma vez,
// mostra na hora o que já está no celular e atualiza por trás.
const GUARDA = 'craque:dados:v1';
let atual: Dados | null = null;
let carregadoEm = 0;
let pedido: Promise<void> | null = null;
let ultimoErro: string | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

function lerGuardado(): Dados | null {
  try {
    const g = JSON.parse(localStorage.getItem(GUARDA) ?? 'null') as Dados | null;
    return g && Array.isArray(g.jogadores) ? g : null;
  } catch { return null; }
}
function guardar(d: Dados) {
  // Links de foto expiram em 10 min: não guardamos (a foto volta assim que atualizar)
  const semLinks = { ...d, jogadores: d.jogadores.map((j) => ({ ...j, foto_link: null, capa_link: null })) };
  try { localStorage.setItem(GUARDA, JSON.stringify(semLinks)); } catch { /* sem espaço: segue sem guardar */ }
}
atual = lerGuardado();

export function esquecerDados() {
  atual = null; carregadoEm = 0;
  try { localStorage.removeItem(GUARDA); } catch { /* */ }
  avisar();
}
supabase.auth.onAuthStateChange((evento, sessao) => {
  if (evento === 'SIGNED_OUT') esquecerDados();
  // Outra pessoa entrou neste aparelho: não mostrar os dados da anterior
  else if (evento === 'SIGNED_IN' && atual && sessao && atual.meuId && atual.meuId !== sessao.user.id) { esquecerDados(); atualizar(); }
});

function atualizar(): Promise<void> {
  if (!pedido) {
    pedido = carregarTudo()
      .then((d) => { atual = d; carregadoEm = Date.now(); ultimoErro = null; guardar(d); })
      .catch((e) => { ultimoErro = e instanceof Error ? e.message : String((e as { message?: string }).message ?? e); })
      .finally(() => { pedido = null; avisar(); });
  }
  return pedido;
}

export function useDados() {
  const [, setVersao] = useState(0);
  useEffect(() => {
    const ouvir = () => setVersao((v) => v + 1);
    ouvintes.add(ouvir);
    // Atualiza por trás se nunca carregou do servidor ou se passou mais de 30 s
    if (!carregadoEm || Date.now() - carregadoEm > 30000) atualizar();
    return () => { ouvintes.delete(ouvir); };
  }, []);
  const recarregar = useCallback(() => atualizar(), []);
  return { ...(atual ?? vazio), carregando: !atual && !ultimoErro, erro: ultimoErro, recarregar };
}

/** Algo recém-criado ainda não está nos dados guardados? Atualiza uma vez e avisa que está buscando. */
const jaBuscado = new Set<string>();
export function buscarSeFaltar(chave: string | undefined): boolean {
  if (!chave || jaBuscado.has(chave)) return !!pedido;
  jaBuscado.add(chave);
  atualizar();
  return true;
}
export const atualizarDados = () => atualizar();
