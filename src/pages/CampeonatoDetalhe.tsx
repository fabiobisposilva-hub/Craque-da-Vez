import { Link, useParams } from 'react-router-dom';
import { Escudo, Topo } from '../components/Comuns';
import { LinhaJogo } from '../components/LinhaJogo';
import { escudoDoAdversario, useDados } from '../lib/dados';
import { golsDoJogador } from '../lib/estatisticas';
import { chamarDe, contaNasEstatisticas, FASES, SITUACOES } from '../lib/tipos';

/** Um campeonato: resumo e só os jogos dele (como um filtro). */
export function CampeonatoDetalhe() {
  const { id } = useParams();
  const d = useDados();
  if (d.carregando) return <main className="tela" aria-busy="true" />;
  const c = d.campeonatos.find((x) => x.id === id);
  if (!c) return <main className="tela"><Topo titulo="Campeonato" /><p className="muted">Campeonato não encontrado.</p></main>;
  const time = d.times.find((t) => t.id === c.time_id);
  const jogos = d.jogos.filter((g) => g.campeonato_id === c.id && !g.substituido_por).sort((a, b) => b.data_hora.localeCompare(a.data_hora));
  const passados = jogos.filter((g) => new Date(g.data_hora).getTime() <= Date.now());
  const proximos = jogos.filter((g) => new Date(g.data_hora).getTime() > Date.now()).reverse();
  const conta = passados.filter(contaNasEstatisticas);
  const v = conta.filter((g) => g.resultado === 'V').length;
  const e = conta.filter((g) => g.resultado === 'E').length;
  const dd = conta.filter((g) => g.resultado === 'D').length;
  const pro = conta.reduce((s, g) => s + g.gols_pro, 0);
  const contra = conta.reduce((s, g) => s + g.gols_contra, 0);

  // Artilheiro do time no campeonato (entre os atletas que você acompanha)
  const gols = new Map<string, number>();
  for (const g of conta) for (const p of d.participacoes.filter((x) => x.jogo_id === g.id)) gols.set(p.jogador_id, (gols.get(p.jogador_id) ?? 0) + golsDoJogador(g, p));
  const art = [...gols].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([jid, n]) => ({ j: d.jogadores.find((x) => x.id === jid), n })).filter((x) => x.j);

  // Jogos agrupados por fase (na ordem das fases), sem fase por último
  const ordem = [...FASES.map(([k]) => k as string), ''];
  const porFase = ordem.map((f) => ({ f, lista: passados.filter((g) => (g.fase ?? '') === f) })).filter((x) => x.lista.length);
  const nomeFase = (f: string) => FASES.find(([k]) => k === f)?.[1] ?? 'Jogos';

  return (
    <main className="tela">
      <Topo titulo={`${c.nome} ${c.temporada}`} />
      <section className="cartao linha" style={{ gap: 12 }}>
        {time && <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={48} />}
        <div className="cresce" style={{ minWidth: 0 }}>
          <b>{time?.nome}</b>
          <p className="muted small">{c.categoria ?? 'Todas as categorias'} · temporada {c.temporada}</p>
        </div>
        <span className="etiqueta">{SITUACOES[c.situacao]}</span>
      </section>

      <div className="numeros">
        <div className="numero"><b>{conta.length}</b><span>Jogos</span></div>
        <div className="numero"><b>{v}-{e}-{dd}</b><span>V-E-D</span></div>
        <div className="numero"><b>{pro}</b><span>Gols pró</span></div>
        <div className="numero"><b>{contra}</b><span>Contra</span></div>
      </div>

      {art.length > 0 && (
        <section className="cartao pilha" style={{ gap: 6 }}>
          <h3>⚽ Artilharia no campeonato</h3>
          {art.map(({ j, n }) => (
            <p key={j!.id} className="linha small"><span className="cresce">{chamarDe(j!)}</span><b className="num">{n} gol{n === 1 ? '' : 's'}</b></p>
          ))}
        </section>
      )}

      {proximos.length > 0 && (
        <section className="pilha" style={{ gap: 8 }}>
          <span className="selo">Próximos jogos</span>
          {proximos.map((g) => <LinhaJogo key={g.id} jogo={g} time={time} escudoAdversario={escudoDoAdversario(d, g.adversario)} extra={<span className="small muted">agendado</span>} />)}
        </section>
      )}

      {porFase.map(({ f, lista }) => (
        <section key={f || 'sem'} className="pilha" style={{ gap: 8 }}>
          <span className="selo">{nomeFase(f)}</span>
          {lista.map((g) => <LinhaJogo key={g.id} jogo={g} time={time} escudoAdversario={escudoDoAdversario(d, g.adversario)} sub={g.categoria} />)}
        </section>
      ))}
      {jogos.length === 0 && <p className="muted small" style={{ textAlign: 'center' }}>Nenhum jogo lançado neste campeonato ainda.</p>}

      <Link to={`/times/${c.time_id}`} className="btn btn-fantasma">Ver todos os jogos do time</Link>
    </main>
  );
}
