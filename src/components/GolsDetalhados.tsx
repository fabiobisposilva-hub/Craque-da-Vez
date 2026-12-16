import { supabase } from '../lib/supabase';

/** Como saíram os gols (opcional, para todos): tipo, minuto e assistência de cada gol. */

export const TIPOS_GOL: [string, string][] = [
  ['pe_direito', 'Pé direito'], ['pe_esquerdo', 'Pé esquerdo'], ['cabeca', 'Cabeça'],
  ['falta', 'Falta'], ['penalti', 'Pênalti'], ['outro', 'Outro'],
];

export interface Autor { chave: string; nome: string; jogador_id: string | null; gols: number }
export interface Opcao { valor: string; nome: string }
export interface DetGol { tipo: string; minuto: string; assist: string }
export type MapaGols = Record<string, DetGol[]>;

export const chaveDe = (jogadorId: string | null, nome: string) => jogadorId ?? 'n:' + nome.trim().toLowerCase();
const vazio = (): DetGol => ({ tipo: '', minuto: '', assist: '' });
const preenchido = (g: DetGol) => !!(g.tipo || g.minuto || g.assist);

export function GolsDetalhados({ autores, opcoes, valor, onChange }: {
  autores: Autor[]; opcoes: Opcao[]; valor: MapaGols; onChange: (m: MapaGols) => void;
}) {
  if (!autores.length) return null;
  const mudar = (chave: string, i: number, mud: Partial<DetGol>, total: number) => {
    const lista = Array.from({ length: total }, (_, k) => valor[chave]?.[k] ?? vazio());
    lista[i] = { ...lista[i], ...mud };
    onChange({ ...valor, [chave]: lista });
  };
  const algum = autores.some((a) => (valor[a.chave] ?? []).some(preenchido));
  return (
    <details className="cartao pilha" open={algum}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Como saíram os gols? <span className="muted small">(opcional)</span></summary>
      {autores.flatMap((a) => Array.from({ length: a.gols }, (_, i) => {
        const g = valor[a.chave]?.[i] ?? vazio();
        return (
          <div key={`${a.chave}-${i}`} className="gol-detalhe">
            <b className="small">⚽ {a.nome}{a.gols > 1 ? ` · gol ${i + 1}` : ''}</b>
            <div className="chips" role="group" aria-label="Tipo do gol">
              {TIPOS_GOL.map(([v, t]) => (
                <button key={v} type="button" className="chip" aria-pressed={g.tipo === v} onClick={() => mudar(a.chave, i, { tipo: g.tipo === v ? '' : v }, a.gols)}>{t}</button>
              ))}
            </div>
            <div className="linha" style={{ gap: 8 }}>
              <input type="number" inputMode="numeric" min={0} max={200} placeholder="Minuto" style={{ width: 96 }} aria-label="Minuto do gol"
                value={g.minuto} onChange={(e) => mudar(a.chave, i, { minuto: e.target.value.replace(/\D/g, '').slice(0, 3) }, a.gols)} />
              <select className="cresce" aria-label="Assistência" value={g.assist} onChange={(e) => mudar(a.chave, i, { assist: e.target.value }, a.gols)}>
                <option value="">Assistência: ninguém / não sei</option>
                {opcoes.filter((o) => o.valor !== 'j:' + a.jogador_id && o.valor !== 'n:' + a.nome.trim().toLowerCase()).map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
              </select>
            </div>
          </div>
        );
      }))}
      <p className="muted small">Fica guardado no jogo e conta nas conquistas (ex.: gol de cabeça). Pode deixar em branco.</p>
    </details>
  );
}

interface LinhaGol { jogador_id: string | null; nome: string | null; tipo: string | null; minuto: number | null; assistencia_jogador_id: string | null; assistencia_nome: string | null }

export async function carregarGols(jogoId: string): Promise<MapaGols> {
  const { data } = await supabase.from('gols').select('jogador_id, nome, tipo, minuto, assistencia_jogador_id, assistencia_nome').eq('jogo_id', jogoId).order('criado_em');
  const m: MapaGols = {};
  for (const l of (data ?? []) as LinhaGol[]) {
    const ch = chaveDe(l.jogador_id, l.nome ?? '');
    (m[ch] ??= []).push({
      tipo: l.tipo ?? '', minuto: l.minuto != null ? String(l.minuto) : '',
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
      jogo_id: jogoId, jogador_id: a.jogador_id, nome: a.nome, tipo: g.tipo || null, minuto,
      assistencia_jogador_id: g.assist.startsWith('j:') ? g.assist.slice(2) : null,
      assistencia_nome: g.assist.startsWith('n:') ? op?.nome ?? null : null,
    };
  }));
  if (linhas.length) {
    const { error } = await supabase.from('gols').insert(linhas);
    if (error) throw error;
  }
}
