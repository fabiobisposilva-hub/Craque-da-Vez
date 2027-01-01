import { Ic } from './Icone';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dataCurta, Escudo } from './Comuns';
import { golsDoJogador, resumir, type Linha } from '../lib/estatisticas';
import { supabase } from '../lib/supabase';
import { contaNasEstatisticas, textoPenaltis, type Campeonato, type Time } from '../lib/tipos';

/**
 * Resumo do atleta contado como "momento": fase atual, último jogo (com o diário),
 * marcos da carreira e os números numa frase só. Os totais ficam na aba Números.
 */

interface Marco { data: string; titulo: string; sub: string; ouro?: boolean }

export function MomentoAtleta({ jogadorId, nascimento, linhas, times, campeonatos, familia, goleiro, escudoAdversario, onNumeros, depois }: {
  jogadorId: string;
  nascimento: string;
  linhas: Linha[];
  times: Time[];
  campeonatos: Campeonato[];
  familia: boolean;
  goleiro: boolean;
  escudoAdversario: (nome: string) => string | null | undefined;
  onNumeros: () => void;
  /** entra logo depois do último jogo (próximo jogo) */
  depois?: React.ReactNode;
}) {
  const oficiais = linhas.filter((l) => contaNasEstatisticas(l.jogo));
  const timeDe = (id: string) => times.find((t) => t.id === id);
  const ultimo = oficiais[oficiais.length - 1];
  const ultimoId = ultimo?.jogo.id;
  const [diario, setDiario] = useState<string | null>(null);
  const [todosMarcos, setTodosMarcos] = useState(false);

  // trecho do diário do último jogo (só a família lê; quem não pode, recebe vazio)
  useEffect(() => {
    if (!familia || !ultimoId) return;
    let vivo = true;
    supabase.from('diario').select('sensacao, momento, aprendizado').eq('jogo_id', ultimoId).eq('jogador_id', jogadorId).maybeSingle()
      .then(({ data }) => {
        const t = (data?.sensacao || data?.momento || data?.aprendizado || '').trim();
        if (vivo) setDiario(t ? (t.length > 110 ? t.slice(0, 107) + '…' : t) : null);
      });
    return () => { vivo = false; setDiario(null); };
  }, [familia, ultimoId, jogadorId]);

  if (!oficiais.length) return null;

  // Fase: últimos 5 jogos
  const fase = oficiais.slice(-5);
  let vit = 0, marc = 0;
  for (let i = oficiais.length - 1; i >= 0 && oficiais[i].jogo.resultado === 'V'; i--) vit++;
  for (let i = oficiais.length - 1; i >= 0 && golsDoJogador(oficiais[i].jogo, oficiais[i].part) > 0; i--) marc++;
  const gF = fase.reduce((s, l) => s + golsDoJogador(l.jogo, l.part), 0);
  const aF = fase.reduce((s, l) => s + l.part.assistencias, 0);
  const frase = !goleiro && vit >= 2 && marc >= vit ? `${vit} vitórias seguidas, com gol em todas`
    : !goleiro && marc >= 2 ? `${marc} jogos seguidos marcando`
    : vit >= 2 ? `${vit} vitórias seguidas`
    : !goleiro && gF + aF > 0 ? `${gF} gol${gF === 1 ? '' : 's'} e ${aF} assistência${aF === 1 ? '' : 's'} nos últimos ${fase.length} jogos`
    : `Últimos ${fase.length} jogos`;

  // Marcos da carreira
  const marcos: Marco[] = [];
  const idsTimes = new Set(oficiais.map((l) => l.jogo.time_id));
  for (const c of campeonatos.filter((x) => idsTimes.has(x.time_id) && (x.situacao === 'campeao' || x.situacao === 'vice'))) {
    const jogosC = oficiais.filter((l) => l.jogo.campeonato_id === c.id);
    marcos.push({ data: jogosC.length ? jogosC[jogosC.length - 1].jogo.data_hora : `${c.temporada}-12-31`, titulo: `${c.situacao === 'campeao' ? 'Campeão' : 'Vice'} da ${c.nome}`, sub: `${timeDe(c.time_id)?.nome ?? ''} · ${c.temporada}`, ouro: c.situacao === 'campeao' });
  }
  const primeiroGol = new Set<string>();
  let nJogos = 0, nGols = 0;
  for (const l of oficiais) {
    const g = golsDoJogador(l.jogo, l.part);
    nJogos++;
    if ([10, 25, 50, 100, 150, 200].includes(nJogos)) marcos.push({ data: l.jogo.data_hora, titulo: `${nJogos}º jogo`, sub: dataCurta(l.jogo.data_hora) });
    if (g > 0 && !primeiroGol.has(l.jogo.time_id)) {
      primeiroGol.add(l.jogo.time_id);
      marcos.push({ data: l.jogo.data_hora, titulo: `Primeiro gol pelo ${timeDe(l.jogo.time_id)?.nome ?? 'time'}`, sub: `${dataCurta(l.jogo.data_hora)}${g >= 2 ? ` · ${g} gols no jogo` : ''}` });
    }
    if (g >= 3) marcos.push({ data: l.jogo.data_hora, titulo: `Hat-trick contra ${l.jogo.adversario}`, sub: `${dataCurta(l.jogo.data_hora)} · ${g} gols`, ouro: true });
    for (const m of [10, 25, 50, 100, 200]) if (nGols < m && nGols + g >= m) marcos.push({ data: l.jogo.data_hora, titulo: `${m}º gol`, sub: dataCurta(l.jogo.data_hora), ouro: m >= 50 });
    nGols += g;
  }
  marcos.sort((a, b) => b.data.localeCompare(a.data));

  // Números da temporada numa frase
  const ano = ultimo.jogo.data_hora.slice(0, 4);
  const r = resumir(oficiais.filter((l) => l.jogo.data_hora.startsWith(ano)), nascimento);

  const u = ultimo;
  const tU = timeDe(u.jogo.time_id);
  const gU = golsDoJogador(u.jogo, u.part);
  const resU = { V: 'VITÓRIA', E: 'EMPATE', D: 'DERROTA' }[u.jogo.resultado];

  return (
    <>
      <section className="fase">
        <span className="pn-rotulo">Fase atual · últimos {fase.length} jogos</span>
        <div className="fase-bolas">
          {fase.map((l) => (
            <Link key={l.jogo.id} to={`/jogo/${l.jogo.id}`} className={'fase-bola r-' + l.jogo.resultado + (l.part.craque_do_jogo ? ' craque' : '')}
              aria-label={`${dataCurta(l.jogo.data_hora)}: ${l.jogo.gols_pro} a ${l.jogo.gols_contra}${textoPenaltis(l.jogo)} contra ${l.jogo.adversario}`}>
              {goleiro ? (l.part.defesas ?? '·') : golsDoJogador(l.jogo, l.part)}
              {l.part.craque_do_jogo && <s aria-hidden="true">★</s>}
            </Link>
          ))}
        </div>
        <b className={'fase-frase' + (vit >= 2 || marc >= 2 ? ' boa' : '')}>{frase}</b>
        <span className="pn-rotulo">{goleiro ? 'número de defesas em cada jogo' : 'gols dele em cada jogo'} · ★ craque do jogo</span>
      </section>

      <Link to={`/jogo/${u.jogo.id}`} className={'ultimo-jogo r-' + u.jogo.resultado}>
        <div className="pn-topo"><span className="pn-rotulo">Último jogo · {dataCurta(u.jogo.data_hora)}{u.jogo.tipo === 'campeonato' ? ' · Campeonato' : ''}</span><span className="selo-res">{resU}</span></div>
        <div className="uj-placar">
          <span className="uj-time"><Escudo nome={tU?.nome ?? ''} url={tU?.escudo_url} cor={tU?.cor} tamanho={44} /><small>{tU?.nome}</small></span>
          <span style={{ display: 'grid', justifyItems: 'center', gap: 2 }}>
            <b>{u.jogo.gols_pro} <em>×</em> {u.jogo.gols_contra}</b>
            {textoPenaltis(u.jogo) && <span className="penaltis-mini">{textoPenaltis(u.jogo).trim()}</span>}
          </span>
          <span className="uj-time"><Escudo nome={u.jogo.adversario} url={escudoAdversario(u.jogo.adversario)} tamanho={44} /><small>{u.jogo.adversario}</small></span>
        </div>
        {(gU > 0 || u.part.assistencias > 0 || u.part.craque_do_jogo || (goleiro && (u.part.defesas ?? 0) > 0)) && (
          <div className="uj-contrib">
            {gU > 0 && <span><Ic n="bola" t={14} /> {gU} gol{gU > 1 ? 's' : ''}</span>}
            {u.part.assistencias > 0 && <span><Ic n="chuteira" t={14} /> {u.part.assistencias} assist.</span>}
            {goleiro && (u.part.defesas ?? 0) > 0 && <span>🧤 {u.part.defesas} defesas</span>}
            {u.part.craque_do_jogo && <span className="cq">★ Craque do jogo</span>}
          </div>
        )}
        {diario && <blockquote className="uj-diario">“{diario}”<cite>do diário · só a família vê</cite></blockquote>}
      </Link>

      {depois}

      {marcos.length > 0 && (
        <section className="pilha" style={{ gap: 8 }}>
          <div className="pn-topo"><b>Marcos da carreira</b>{marcos.length > 3 && <button type="button" className="link-sutil" onClick={() => setTodosMarcos(!todosMarcos)}>{todosMarcos ? 'menos' : 'ver todos ›'}</button>}</div>
          <ol className="marcos">
            {(todosMarcos ? marcos : marcos.slice(0, 3)).map((m, i) => <li key={i} className={m.ouro ? 'ouro' : ''}><b>{m.titulo}</b><span>{m.sub}</span></li>)}
          </ol>
        </section>
      )}

      <button type="button" className="frase-numeros" onClick={onNumeros}>
        {goleiro
          ? <>Temporada {ano}: <b>{r.goleiro.defesas} defesas</b> e <b>{r.goleiro.semSofrer} jogos sem sofrer gol</b> em {r.jogos} jogos</>
          : <>Temporada {ano}: <b>{r.gols} gol{r.gols === 1 ? '' : 's'}</b> e <b>{r.assistencias} assistência{r.assistencias === 1 ? '' : 's'}</b> em {r.jogos} jogo{r.jogos === 1 ? '' : 's'}</>}
        <span>ver números ›</span>
      </button>
    </>
  );
}
