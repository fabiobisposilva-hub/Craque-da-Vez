import { Ic } from '../components/Icone';
import { Link } from 'react-router-dom';
import { classeDecisivo, SeloDecisivo, TipoJogo, Topo } from '../components/Comuns';
import { Confronto, ehFuturo, SeloAgendado } from '../components/Confronto';
import { EscolherJogador, FaixaJogador } from '../components/JogadorAtivo';
import { useJogadorAtivo } from '../lib/ativo';
import { CartazDoJogo } from '../components/CartazDoJogo';
import { AvisoSuspensao } from '../components/AvisoSuspensao';
import { cuidoDoTime, escudoDoAdversario, podeEditar, tecnicoVisivel, useDados } from '../lib/dados';
import { timesDoTecnico, useModo } from '../lib/modo';
import { TrocaModo } from './PainelTecnico';
import { agregado, emAndamento, NOME_CONFRONTO, outroJogoDoConfronto } from '../lib/tipos';

/** Agenda: próximos jogos do jogador escolhido (o mais perto primeiro). */
export function Agenda() {
  const d = useDados();
  const [ativoId, setAtivo] = useJogadorAtivo(d.jogadores.map((j) => j.id));
  const j = d.jogadores.find((x) => x.id === ativoId);
  const [modo, setModo, souTec] = useModo(d);
  const tec = modo === 'tecnico';
  const ids = new Set(tec ? timesDoTecnico(d).map((t) => t.id) : j ? d.vinculos.filter((v) => v.jogador_id === j.id && v.status === 'ativo').map((v) => v.time_id) : []);
  // times em que eu sou só o técnico também entram na agenda (o time em que o atleta joga já está acima)
  if (!tec) for (const t of d.times) if (tecnicoVisivel(d, t, j?.id)) ids.add(t.id);
  const jogos = d.jogos.filter((g) => ids.has(g.time_id) && !g.substituido_por && ehFuturo(g)).sort((a, b) => a.data_hora.localeCompare(b.data_hora));
  // Jogos que já passaram e ainda não têm o resultado final
  const semResultado = d.jogos.filter((g) => ids.has(g.time_id) && !g.substituido_por && emAndamento(g)).sort((a, b) => b.data_hora.localeCompare(a.data_hora));
  const editavel = (timeId: string) => {
    const t = d.times.find((x) => x.id === timeId);
    return !!t && (t.dono_id === d.meuId || cuidoDoTime(d, t) || (t.tipo !== 'tecnico' && !!j && podeEditar(d, j.id)));
  };
  const linhaConfronto = (g: (typeof d.jogos)[number]) => {
    if (!g.confronto || g.confronto === 'unico') return null;
    const a = agregado(g, d.jogos);
    const o = g.confronto === 'volta' ? outroJogoDoConfronto(g, d.jogos) : undefined;
    const ida = o && o.encerrado !== false && !ehFuturo(o) ? o : undefined;
    return (
      <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
        {NOME_CONFRONTO[g.confronto]} · {a ? <>Agregado <b style={{ color: 'var(--text)' }}>{a.pro} × {a.contra}</b></>
          : ida ? <>Na ida: <b style={{ color: 'var(--text)' }}>{ida.gols_pro} × {ida.gols_contra}</b></>
          : g.confronto === 'volta' ? 'Agregado aparece depois da ida' : 'Agregado aparece depois da volta'}
      </p>
    );
  };

  return (
    <main className="tela">
      <Topo titulo="Agenda" voltar={false}>
        {souTec ? <TrocaModo modo={modo} onChange={setModo} /> : j && <Link to="/lancar" className="btn btn-primario btn-pequeno">+ Agendar</Link>}
      </Topo>
      {tec && <Link to="/lancar" className="btn btn-primario btn-pequeno" style={{ alignSelf: 'flex-end' }}>+ Agendar jogo</Link>}
      {!tec && !d.carregando && !j && d.jogadores.length > 1 && <EscolherJogador jogadores={d.jogadores} onEscolher={setAtivo} titulo="a agenda" />}
      {!tec && !d.carregando && d.jogadores.length === 0 && <p className="muted">Cadastre um jogador no Início para ter agenda.</p>}
      {(j || tec) && (
        <>
          {!tec && j && <FaixaJogador jogador={j} jogadores={d.jogadores} onTrocar={setAtivo} />}
          {semResultado.length > 0 && <h2 className="lj-titulo">Precisa do resultado</h2>}
          {semResultado.map((g) => (
            <div key={g.id} className="cartao pilha" style={{ gap: 10, borderColor: 'var(--accent)' }}>
              <Confronto jogo={g} time={d.times.find((t) => t.id === g.time_id)} escudoAdversario={escudoDoAdversario(d, g.adversario)} />
              {linhaConfronto(g)}
              {editavel(g.time_id)
                ? <Link to={`/jogo/${g.id}/editar`} className="btn btn-primario">Registrar resultado</Link>
                : <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>Aguardando o resultado do técnico.</p>}
            </div>
          ))}
          {semResultado.length > 0 && jogos.length > 0 && <h2 className="lj-titulo">Próximos</h2>}
          {!d.carregando && jogos.length === 0 && (
            <div className="vazio">
              <div className="bola"><Ic n="agenda" t={40} /></div>
              <h3>Nenhum jogo agendado</h3>
              <p className="muted small">Lance um jogo com data futura e ele aparece aqui.</p>
              <Link to="/lancar" className="btn btn-primario">Agendar jogo</Link>
            </div>
          )}
          {jogos.map((g) => (
            <div key={g.id} className="pilha" style={{ gap: 6 }}>
            <Link to={`/jogo/${g.id}`} className={'cartao clicavel pilha' + classeDecisivo(g.fase)} style={{ gap: 10 }}>
              <SeloDecisivo fase={g.fase} />
              <SeloAgendado data={g.data_hora} />
              <Confronto jogo={g} time={d.times.find((t) => t.id === g.time_id)} escudoAdversario={escudoDoAdversario(d, g.adversario)} />
              <AvisoSuspensao jogo={g} d={d} so={j?.id} />
              <div className="chips" style={{ gap: 6, justifyContent: 'center' }}>
                <TipoJogo jogo={g} campeonato={d.campeonatos.find((c) => c.id === g.campeonato_id)} />
                <span className="tipo-jogo tipo-amistoso">{g.categoria}</span>
                {g.local && <span className="tipo-jogo tipo-amistoso"><Ic n="local" t={14} /> {g.local}</span>}
              </div>
            </Link>
            {linhaConfronto(g)}
            <div className="grade-2">
              <CartazDoJogo jogo={g} d={d} classe="btn btn-fantasma btn-pequeno" />
              {editavel(g.time_id) && <Link to={`/jogo/${g.id}/editar`} className="btn btn-fantasma btn-pequeno">Editar</Link>}
            </div>
            {d.times.some((t) => t.id === g.time_id && t.tipo === 'tecnico' && t.dono_id === d.meuId) && <Link to={`/jogo/${g.id}/convocacao`} className="btn btn-primario btn-pequeno">📋 Convocação</Link>}
            </div>
          ))}
        </>
      )}
    </main>
  );
}
