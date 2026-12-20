import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dataCurta } from './Comuns';
import { ehErroPro, useFamiliaPro } from '../lib/pro';
import { supabase } from '../lib/supabase';

/**
 * Medalhas da temporada (conquistas do Modo Pro), dentro da Sala das vitórias.
 * As que faltam aparecem em sombra, com uma dica leve: celebrar, nunca cobrar.
 */

/** Golaços raros: a medalha só aparece quando conquistada (nunca como meta a cobrar). */
const RARAS = new Set(['gol_bicicleta', 'gol_voleio']);

interface Conquista { codigo: string; nome: string; descricao: string; meta: number; atual: number; conquistada_em: string | null }

function dica(c: Conquista) {
  if (c.codigo === 'temporada_completa') return 'de fevereiro a dezembro';
  if (c.codigo === 'hat_trick') return '3 gols num jogo';
  if (c.codigo === 'gol_cabeca') return 'um gol de cabeça';
  if (c.codigo === 'gol_bicicleta') return 'um gol de bicicleta';
  if (c.codigo === 'gol_voleio') return 'um gol de voleio';
  if (c.meta > 1) return `${c.atual} de ${c.meta}`;
  return c.descricao;
}

/** Medalha desenhada: fita vermelha e disco dourado. */
export function Medalha({ tamanho = 72 }: { tamanho?: number }) {
  return (
    <svg viewBox="0 0 72 84" width={tamanho} height={(tamanho * 84) / 72} aria-hidden="true">
      <defs>
        <linearGradient id="med-ouro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7dc8a" /><stop offset=".55" stopColor="#d4a93c" /><stop offset="1" stopColor="#8a6420" /></linearGradient>
      </defs>
      <path d="M22 0h12l6 26H28zM38 0h12l-6 26H32z" fill="#e5202e" />
      <path d="M34 0h4l2 26h-8z" fill="#fff" fillOpacity=".8" />
      <circle cx="36" cy="54" r="27" fill="url(#med-ouro)" />
      <circle cx="36" cy="54" r="20" fill="none" stroke="#8a6420" strokeWidth="2" />
      <circle cx="36" cy="54" r="27" fill="none" stroke="#f7dc8a" strokeWidth="1.5" />
      <path d="M36 42l3.5 7.5 8 .9-6 5.4 1.7 7.9-7.2-4.1-7.2 4.1 1.7-7.9-6-5.4 8-.9z" fill="#fff4cf" fillOpacity=".85" />
    </svg>
  );
}

export function Medalhas({ jogadorId, anos, responsavel }: { jogadorId: string; anos: number[]; responsavel: boolean }) {
  const pro = useFamiliaPro(jogadorId);
  const [ano, setAno] = useState(anos[0]);
  const [lista, setLista] = useState<Conquista[] | null>(null);
  useEffect(() => {
    if (!pro || !ano) return;
    let vivo = true;
    supabase.rpc('conquistas_do_atleta', { p_jogador: jogadorId, p_temporada: ano }).then(({ data, error }) => {
      if (vivo) setLista(error && ehErroPro(error) ? null : ((data as { conquistas: Conquista[] } | null)?.conquistas.filter((c) => c.conquistada_em || !RARAS.has(c.codigo)) ?? null));
    });
    return () => { vivo = false; setLista(null); };
  }, [pro, jogadorId, ano]);

  if (pro === null || !ano) return null;
  if (!pro) {
    return responsavel ? (
      <Link to="/planos" className="pn-caixa pn-trava">
        <span className="pn-rotulo">Modo Pro</span>
        <span>Medalhas da temporada: primeiro gol, hat-trick, craque 3×…</span>
      </Link>
    ) : null;
  }

  const ganhas = (lista ?? []).filter((c) => c.conquistada_em).sort((a, b) => b.conquistada_em!.localeCompare(a.conquistada_em!));
  const total = lista?.length ?? 0;
  const pct = total ? Math.round((ganhas.length / total) * 100) : 0;
  const ordem = [...ganhas, ...(lista ?? []).filter((c) => !c.conquistada_em)];

  return (
    <section className="medalhas-sala">
      <div className="medalhas-topo">
        <svg className="pn-anel" viewBox="0 0 36 36" role="img" aria-label={`${ganhas.length} de ${total} medalhas`}>
          <circle cx="18" cy="18" r="15.915" className="fundo" />
          <circle cx="18" cy="18" r="15.915" className="valor" strokeDasharray={`${pct} ${100 - pct}`} transform="rotate(-90 18 18)" />
          <text x="18" y="21.5" textAnchor="middle">{ganhas.length}/{total}</text>
        </svg>
        <div>
          <b className="pn-grande">MEDALHAS {ano}</b>
          <span className="pn-rotulo">{ganhas.length ? `${ganhas.length} conquistada${ganhas.length === 1 ? '' : 's'} nesta temporada` : 'A primeira medalha vem logo'}</span>
        </div>
      </div>
      {anos.length > 1 && (
        <div className="chips" role="group" aria-label="Temporada das medalhas">
          {anos.map((a) => <button key={a} className="chip" aria-pressed={a === ano} onClick={() => setAno(a)}>{a}</button>)}
        </div>
      )}
      {ganhas[0] && (
        <div className="medalha-recente">
          <Medalha tamanho={40} />
          <div><span className="pn-rotulo">Mais recente</span><b>{ganhas[0].nome}</b></div>
        </div>
      )}
      {!lista ? <p className="muted small">Carregando…</p> : (
        <div className="medalhas-grade">
          {ordem.map((c) => (
            <div key={c.codigo} className={'md' + (c.conquistada_em ? '' : ' falta') + (c === ganhas[0] ? ' nova' : '')}>
              <Medalha />
              <b>{c.nome}</b>
              <span>{c.conquistada_em ? dataCurta(c.conquistada_em) : dica(c)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
