import type { ReactNode } from 'react';
import { supabase } from '../lib/supabase';

/** Como saíram os gols (opcional, para todos): tipo, minuto e assistência de cada gol. */

export const TIPOS_GOL: [string, string][] = [
  ['pe_direito', 'Pé direito'], ['pe_esquerdo', 'Pé esquerdo'], ['cabeca', 'Cabeça'], ['peito', 'Peito'],
  ['voleio', 'Voleio'], ['bicicleta', 'Bicicleta'], ['desviado', 'Bola desviada'], ['olimpico', 'Olímpico'],
  ['falta', 'Falta'], ['penalti', 'Pênalti'],
];

/* Ícones ilustrados: um atleta fazendo o gol, bola e rastro dourado (animam quando o tipo é escolhido). */
const Bola = ({ x, y, r = 4 }: { x: number; y: number; r?: number }) => (
  <g className="gi-bola">
    <circle cx={x} cy={y} r={r} fill="#fff" stroke="#01162c" strokeWidth="0.9" />
    <path d={`M${x} ${y - r * 0.45}l${r * 0.43} ${r * 0.31}-${r * 0.16} ${r * 0.5}h-${r * 0.54}l-${r * 0.16}-${r * 0.5}z`} fill="#01162c" />
  </g>
);
const Cab = ({ x, y }: { x: number; y: number }) => <circle className="gi-cab" cx={x} cy={y} r="3.4" />;
const Rastro = ({ d }: { d: string }) => <path className="gi-rastro" d={d} />;
const Vel = ({ d }: { d: string }) => <path className="gi-vel" d={d} />;

const CENAS: Record<string, ReactNode> = {
  pe_direito: <>
    <path className="gi-chao" d="M4 42h22" />
    <path className="gi-corpo" d="M16 15l-6 5M16 15l6-3M15 23l-2 8-1 8M15 23l8 4 6-2" />
    <path className="gi-camisa" d="M16 13l-1 10" /><Cab x={16} y={8.5} />
    <Vel d="M22 32h-5M24 36h-6" /><Rastro d="M38 28q5-3 8-9" /><Bola x={34} y={30} />
  </>,
  cabeca: <>
    <path className="gi-corpo" d="M22 22l-8-5M22 22l8-5M22 29l-5 6 2 6M22 29l5 6-1 6" />
    <path className="gi-camisa" d="M22 20v9" /><Cab x={22} y={15.5} />
    <Vel d="M13 7h-4M31 7h4M15 2l-2-2M29 2l2-2" /><Rastro d="M27 5q8-3 16 2" /><Bola x={22} y={6} r={4.2} />
  </>,
  peito: <>
    <path className="gi-chao" d="M12 43h24" />
    <path className="gi-corpo" d="M24 14l-9-3M24 14l9-3M24 25l-5 8-1 8M24 25l5 8 1 8" />
    <path className="gi-camisa" d="M24 12v13" /><Cab x={24} y={7.5} />
    <Rastro d="M44 4q-8 4-14 11" /><Bola x={24} y={18.5} r={4.4} />
  </>,
  voleio: <>
    <path className="gi-chao" d="M4 43h20" />
    <path className="gi-corpo" d="M14 18l-6 4M14 18l6-4M17 26l-3 8 1 8M17 26l9-3 7-3" />
    <path className="gi-camisa" d="M13 16l4 10" /><Cab x={12} y={11.5} />
    <Vel d="M26 27l-4 2M27 18l-4-1" /><Rastro d="M42 15q3-3 5-8" /><Bola x={38} y={18} />
  </>,
  bicicleta: <>
    <path className="gi-chao" d="M2 42h30" />
    <path className="gi-corpo" d="M13 28l-7 9M14 27l2 10M21 20l5-8 4-6M21 20l9-3 4 3" />
    <path className="gi-camisa" d="M13 27l8-7" /><Cab x={10} y={31} />
    <path className="gi-giro" d="M5 21a15 15 0 0 1 9-12" /><path className="gi-giro" d="M11 6l3 3-4 1" />
    <Rastro d="M40 4q5 2 6 8" /><Bola x={36} y={5} />
  </>,
  desviado: <>
    <path className="gi-chao" d="M14 42h22" />
    <path className="gi-corpo" d="M25 18l-5 5M25 18l5 5M25 27l-4 14M25 27l4 6-1 7" />
    <path className="gi-camisa" d="M25 16v11" /><Cab x={25} y={11.5} />
    <Rastro d="M2 40l21-6" /><path className="gi-impacto" d="M24 30l1 3 3-1-2 3 3 2-4 0-1 3-1-3-3 1 2-3-2-2 3 0z" />
    <Rastro d="M27 32l11-9" /><Bola x={41} y={21} />
  </>,
  olimpico: <>
    <path className="gi-trave" d="M30 6h16M32 6v9M44 6v9" /><path className="gi-rede" d="M32 9h12M32 12h12M36 6v9M40 6v9" />
    <path className="gi-haste" d="M6 44V10" /><path className="gi-bandeira" d="M6 10l11 4-11 4z" />
    <path className="gi-chao" d="M2 44a8 8 0 0 0 9-5" />
    <Rastro d="M11 40C27 41 44 32 39 15" /><Bola x={38} y={12} r={3.6} />
  </>,
  falta: <>
    <path className="gi-chao" d="M12 43h26" />
    <path className="gi-barreira" d="M18 19v11M24 19v11M30 19v11" /><path className="gi-corpo" d="M18 30v11M24 30v11M30 30v11" />
    <Cab x={18} y={15.5} /><Cab x={24} y={15.5} /><Cab x={30} y={15.5} />
    <Rastro d="M5 41C9 12 30 0 43 11" /><Bola x={42} y={12} r={3.8} />
  </>,
  penalti: <>
    <path className="gi-rede" d="M8 11h32M8 15h32M8 19h32M14 8v14M20 8v14M26 8v14M32 8v14" />
    <path className="gi-trave" d="M6 23V7h36v16" />
    <path className="gi-corpo" d="M13 16l-5-4M16 20l-3 4M19 19l4 4" /><path className="gi-camisa gi-goleiro" d="M13 16l6 3" /><Cab x={10} y={13} />
    <circle cx="24" cy="42" r="1.4" fill="#fff" /><Rastro d="M24 39l10-20" /><Bola x={35} y={15} r={3.6} />
  </>,
};

/** Ícone ilustrado de cada tipo de gol. */
export function IconeGol({ tipo, t = 46 }: { tipo: string; t?: number }) {
  const cena = tipo === 'pe_esquerdo' ? <g transform="translate(48 0) scale(-1 1)">{CENAS.pe_direito}</g> : CENAS[tipo];
  return (
    <svg className="icone-gol" viewBox="0 0 48 48" width={t} height={t} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {cena ?? <Bola x={24} y={24} r={9} />}
    </svg>
  );
}

export interface Autor { chave: string; nome: string; jogador_id: string | null; gols: number }
export interface Opcao { valor: string; nome: string }
export interface DetGol { tipo: string; minuto: string; assist: string; descricao: string }
export type MapaGols = Record<string, DetGol[]>;

export const chaveDe = (jogadorId: string | null, nome: string) => jogadorId ?? 'n:' + nome.trim().toLowerCase();
const vazio = (): DetGol => ({ tipo: '', minuto: '', assist: '', descricao: '' });
const preenchido = (g: DetGol) => !!(g.tipo || g.minuto || g.assist || g.descricao.trim());

export function GolsDetalhados({ autores, opcoes, valor, onChange }: {
  autores: Autor[]; opcoes: Opcao[]; valor: MapaGols; onChange: (m: MapaGols) => void;
}) {
  if (!autores.length) return null;
  const mudar = (chave: string, i: number, mud: Partial<DetGol>, total: number) => {
    const lista = Array.from({ length: total }, (_, k) => valor[chave]?.[k] ?? vazio());
    lista[i] = { ...lista[i], ...mud };
    onChange({ ...valor, [chave]: lista });
  };
  let n = 0;
  return (
    <section className="pilha" aria-label="Como foi cada gol">
      <h2 className="lj-titulo">Como foi cada gol <span className="muted small">(opcional)</span></h2>
      {autores.flatMap((a) => Array.from({ length: a.gols }, (_, i) => {
        const g = valor[a.chave]?.[i] ?? vazio();
        n += 1;
        return (
          <div key={`${a.chave}-${i}`} className="cartao pilha gol-card">
            <div className="linha" style={{ gap: 8 }}>
              <span className="gol-num">{n}</span>
              <b className="cresce">⚽ {a.nome}</b>
              <input type="number" inputMode="numeric" min={0} max={200} placeholder="Min." style={{ width: 76 }} aria-label="Minuto do gol"
                value={g.minuto} onChange={(e) => mudar(a.chave, i, { minuto: e.target.value.replace(/\D/g, '').slice(0, 3) }, a.gols)} />
            </div>
            <select aria-label="Assistência" value={g.assist} onChange={(e) => mudar(a.chave, i, { assist: e.target.value }, a.gols)}>
              <option value="">Assistência: sem / não sei</option>
              {opcoes.filter((o) => o.valor !== 'j:' + a.jogador_id && o.valor !== 'n:' + a.nome.trim().toLowerCase()).map((o) => <option key={o.valor} value={o.valor}>👟 {o.nome}</option>)}
            </select>
            <div className="tipos-gol" role="group" aria-label="Tipo do gol">
              {[...TIPOS_GOL, ...(g.tipo === 'outro' ? [['outro', 'Outro'] as [string, string]] : [])].map(([v, t]) => (
                <button key={v} type="button" aria-pressed={g.tipo === v} onClick={() => mudar(a.chave, i, { tipo: g.tipo === v ? '' : v }, a.gols)}>
                  <IconeGol tipo={v} /><span>{t}</span>
                </button>
              ))}
            </div>
            <input placeholder="Como foi o gol (opcional)" maxLength={500} aria-label="Como foi o gol" value={g.descricao}
              onChange={(e) => mudar(a.chave, i, { descricao: e.target.value }, a.gols)} />
          </div>
        );
      }))}
    </section>
  );
}

interface LinhaGol { jogador_id: string | null; nome: string | null; tipo: string | null; minuto: number | null; descricao: string | null; assistencia_jogador_id: string | null; assistencia_nome: string | null }

export async function carregarGols(jogoId: string): Promise<MapaGols> {
  const { data } = await supabase.from('gols').select('jogador_id, nome, tipo, minuto, descricao, assistencia_jogador_id, assistencia_nome').eq('jogo_id', jogoId).order('criado_em');
  const m: MapaGols = {};
  for (const l of (data ?? []) as LinhaGol[]) {
    const ch = chaveDe(l.jogador_id, l.nome ?? '');
    (m[ch] ??= []).push({
      tipo: l.tipo ?? '', descricao: l.descricao ?? '', minuto: l.minuto != null ? String(l.minuto) : '',
      assist: l.assistencia_jogador_id ? 'j:' + l.assistencia_jogador_id : l.assistencia_nome ? 'n:' + l.assistencia_nome.trim().toLowerCase() : '',
    });
  }
  return m;
}

/** Regrava os detalhes: apaga os do(s) autor(es) que eu lanço e insere só os gols preenchidos. */
export async function salvarGols(jogoId: string, autores: Autor[], valor: MapaGols, opcoes: Opcao[], escopo: { tudo: true } | { jogadores: string[] }) {
  const apagar = supabase.from('gols').delete().eq('jogo_id', jogoId);
  if ('tudo' in escopo) await apagar;
  else if (escopo.jogadores.length) await apagar.in('jogador_id', escopo.jogadores);
  const linhas = autores.flatMap((a) => (valor[a.chave] ?? []).slice(0, a.gols).filter(preenchido).map((g) => {
    const op = opcoes.find((o) => o.valor === g.assist);
    const minuto = g.minuto === '' ? null : Math.min(200, Number(g.minuto));
    return {
      jogo_id: jogoId, jogador_id: a.jogador_id, nome: a.nome, tipo: g.tipo || null, minuto, descricao: g.descricao.trim() || null,
      assistencia_jogador_id: g.assist.startsWith('j:') ? g.assist.slice(2) : null,
      assistencia_nome: g.assist.startsWith('n:') ? op?.nome ?? null : null,
    };
  }));
  if (linhas.length) {
    const { error } = await supabase.from('gols').insert(linhas);
    if (error) throw error;
  }
}
