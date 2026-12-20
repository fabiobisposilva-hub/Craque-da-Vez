import type { ReactNode } from 'react';
import { supabase } from '../lib/supabase';

/** Como saíram os gols (opcional, para todos): tipo, minuto e assistência de cada gol. */

export const TIPOS_GOL: [string, string][] = [
  ['pe_direito', 'Pé direito'], ['pe_esquerdo', 'Pé esquerdo'], ['cabeca', 'Cabeça'], ['peito', 'Peito'],
  ['voleio', 'Voleio'], ['bicicleta', 'Bicicleta'], ['desviado', 'Bola desviada'], ['olimpico', 'Olímpico'],
  ['falta', 'Falta'], ['penalti', 'Pênalti'],
];

const BOLA = (x: number, y: number, r = 4) => <><circle cx={x} cy={y} r={r} fill="#fff" stroke="none" /><circle cx={x} cy={y} r={r * 0.38} fill="#01162c" stroke="none" /></>;
const PE = <><path d="M8 10v13c0 3 2 5 5 5h13c3 0 4-2 4-3.5S28 22 25 21l-7-2-2-9z" /><path d="M12 28v3M20 28v3M27 28v3" /></>;

/** Ícone desenhado de cada tipo de gol. */
export function IconeGol({ tipo, t = 34 }: { tipo: string; t?: number }) {
  const desenho: Record<string, ReactNode> = {
    pe_direito: <>{PE}{BOLA(33, 30, 5)}</>,
    pe_esquerdo: <><g transform="translate(40 0) scale(-1 1)">{PE}</g>{BOLA(7, 30, 5)}</>,
    cabeca: <><circle cx="16" cy="19" r="8" /><path d="M10 31c1-3 3-4 6-4s5 1 6 4" />{BOLA(31, 9, 5)}<path d="M25 12l-3 3" strokeDasharray="2 2" /></>,
    peito: <><path d="M8 33V16c0-3 3-6 7-6h10c4 0 7 3 7 6v17" /><path d="M15 10c1 3 3 4 5 4s4-1 5-4" />{BOLA(20, 23, 5)}</>,
    voleio: <><path d="M6 30h14l8-6" /><path d="M20 30l-4-8" /><path d="M24 9c3 4 4 8 4 12" strokeDasharray="2 3" />{BOLA(30, 24, 4.5)}<path d="M34 14l3-2M35 19h3" strokeWidth="1.6" /></>,
    bicicleta: <><circle cx="14" cy="30" r="4" /><path d="M17 27l7-9" /><path d="M24 18l-4-9M24 18l8-7" />{BOLA(32, 7, 4.5)}<path d="M8 20c-2-6 1-12 7-15" strokeDasharray="2 3" /><path d="M15 5l-1 3 3 1" /></>,
    desviado: <><path d="M5 30C12 30 15 26 19 20" /><path d="M19 20c4 2 8 2 13-3" /><path d="M28 16h4v4" /><circle cx="19" cy="20" r="2.5" fill="currentColor" />{BOLA(9, 29, 4)}</>,
    olimpico: <><path d="M7 34V6" /><path d="M7 6l10 4-10 4" fill="currentColor" /><path d="M9 32c8 0 18-4 22-14" /><path d="M28 17l3 1 1-3" />{BOLA(10, 32, 3.5)}</>,
    falta: <><rect x="15" y="9" width="4" height="13" rx="2" /><rect x="21" y="9" width="4" height="13" rx="2" /><rect x="27" y="9" width="4" height="13" rx="2" /><path d="M8 30C12 20 22 6 34 8" />{BOLA(8, 31, 4)}</>,
    penalti: <><path d="M5 20V8h30v12" /><path d="M5 8l4 4h22l4-4M9 12v8M31 12v8" strokeWidth="1.4" />{BOLA(20, 31, 4)}<path d="M14 36h12" strokeWidth="1.4" /></>,
  };
  return (
    <svg viewBox="0 0 40 40" width={t} height={t} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {desenho[tipo] ?? BOLA(20, 20, 8)}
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
