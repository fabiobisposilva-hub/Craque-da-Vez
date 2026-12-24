import { AvisoSuspensao } from '../components/AvisoSuspensao';
import { Ic } from '../components/Icone';
import { useEffect, useState } from 'react';
import { useFamiliaPro } from '../lib/pro';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { compartilharImagem } from '../lib/cartaoJogo';
import { Avatar, Erro, Escudo, EscolherImagem, Resultado, SeloDecisivo, TipoJogo, Topo } from '../components/Comuns';
import { salvarEscudoAdversario, salvarEscudoTime } from '../lib/escudos';
import { CartazDoJogo } from '../components/CartazDoJogo';
import { DiarioDoTimeNoJogo } from './PainelTecnico';
import { VerEscalacao } from '../components/Escalacao';
import { VerPenaltis } from '../components/Penaltis';
import { Interacoes, useInteracoes } from '../components/Interacoes';
import { golsNaDisputa } from '../lib/estatisticas';
import { ehFuturo, SeloAgendado } from '../components/Confronto';
import { buscarSeFaltar, escudoDoAdversario, useDados } from '../lib/dados';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { agregado, chamarDe, emAndamento, FASES, NOME_CONFRONTO } from '../lib/tipos';

export function JogoDetalhe() {
  const { id } = useParams();
  const nav = useNavigate();
  const d = useDados();
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [enviando, setEnviando] = useState<'' | 'time' | 'adv'>('');
  const inter = useInteracoes(id);
  const novo = new URLSearchParams(useLocation().search).has('novo');
  const [gerando, setGerando] = useState(false);
  const [permissao, setPermissao] = useState({ editar: false, excluir: false });
  useEffect(() => {
    if (!id) return;
    Promise.all([supabase.rpc('pode_editar_jogo', { g: id }), supabase.rpc('pode_excluir_jogo', { g: id })])
      .then(([a, b]) => setPermissao({ editar: a.data === true, excluir: b.data === true }));
  }, [id]);

  async function trocarEscudo(qual: 'time' | 'adv', arq: File, timeId: string, adversario: string) {
    setEnviando(qual);
    setErro(null);
    try {
      if (qual === 'time') await salvarEscudoTime(timeId, arq);
      else await salvarEscudoAdversario(d.adversarios, d.meuId, adversario, arq);
      await d.recarregar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando('');
    }
  }

  if (d.carregando) return <main className="tela" aria-busy="true" />;
  const jogo = d.jogos.find((g) => g.id === id);
  if (!jogo && buscarSeFaltar(id)) return <main className="tela" aria-busy="true" />;
  if (!jogo)
    return (
      <main className="tela">
        <Topo titulo="Jogo" />
        <p className="muted">Jogo não encontrado. Ele pode ter sido excluído.</p>
      </main>
    );

  const time = d.times.find((t) => t.id === jogo.time_id);
  const camp = d.campeonatos.find((c) => c.id === jogo.campeonato_id);
  const parts = d.participacoes.filter((p) => p.jogo_id === jogo.id);
  const podeAlterar = permissao.editar || jogo.lancado_por === d.meuId || time?.dono_id === d.meuId;
  const podeExcluir = permissao.excluir || jogo.lancado_por === d.meuId || time?.dono_id === d.meuId;
  const data = new Date(jogo.data_hora);
  const fase = FASES.find(([k]) => k === jogo.fase)?.[1];

  async function excluir() {
    setExcluindo(true);
    setErro(null);
    const { error, count } = await supabase.from('jogos').delete({ count: 'exact' }).eq('id', jogo!.id);
    setExcluindo(false);
    if (error) return setErro(mensagemDeErro(error));
    if (!count) return setErro('Este jogo não pode ser excluído por você. Só quem lançou o jogo (ou o técnico do time) pode excluir.');
    nav(-1);
  }

  return (
    <main className="tela">
      <Topo titulo="Jogo" />

      <SeloDecisivo fase={jogo.fase} />
      {ehFuturo(jogo) && <SeloAgendado data={jogo.data_hora} />}
      {emAndamento(jogo) && (
        <div className="aviso pilha" style={{ gap: 8 }}>
          <span><b style={{ color: 'var(--text)' }}>Falta o placar final.</b></span>
          {podeAlterar && <Link to={`/jogo/${jogo.id}/editar`} className="btn btn-primario">Lançar agora</Link>}
        </div>
      )}
      <section className="cartao pilha">
        <div className="placar">
          <div className="pilha" style={{ alignItems: 'center', gap: 6 }}>
            <Escudo nome={time?.nome ?? '?'} url={time?.escudo_url} cor={time?.cor} tamanho={56} />
            <p className="small" style={{ fontWeight: 700 }}>{time?.nome}</p>
            {time && time.dono_id === d.meuId && (
              <EscolherImagem id="esc-time" className="link small" desativado={!!enviando} onArquivo={(f) => trocarEscudo('time', f, time.id, jogo.adversario)}>
                {enviando === 'time' ? 'Enviando…' : time.escudo_url ? 'Trocar escudo' : '+ Escudo'}
              </EscolherImagem>
            )}
          </div>
          <div className="pilha" style={{ alignItems: 'center', gap: 4 }}>
            {ehFuturo(jogo) ? (
              <b className="confronto-vs" style={{ fontSize: 26 }}>vs</b>
            ) : emAndamento(jogo) ? (
              <span className="selo-andamento"><Ic n="relogio" t={14} /> Em andamento</span>
            ) : (
              <>
                <div className="gols num" style={{ fontSize: 36 }}>{jogo.gols_pro} × {jogo.gols_contra}</div>
                {jogo.penaltis && jogo.penaltis_pro != null && <span className="penaltis-mini">({jogo.penaltis_pro} × {jogo.penaltis_contra} pên.)</span>}
                <Resultado r={jogo.resultado} />
              </>
            )}
          </div>
          <div className="pilha" style={{ alignItems: 'center', gap: 6 }}>
            <Escudo nome={jogo.adversario} url={escudoDoAdversario(d, jogo.adversario)} tamanho={56} />
            <p className="small" style={{ fontWeight: 700 }}>{jogo.adversario}</p>
            <EscolherImagem id="esc-adv" className="link small" desativado={!!enviando} onArquivo={(f) => trocarEscudo('adv', f, jogo.time_id, jogo.adversario)}>
              {enviando === 'adv' ? 'Enviando…' : escudoDoAdversario(d, jogo.adversario) ? 'Trocar escudo' : '+ Escudo'}
            </EscolherImagem>
          </div>
        </div>
        <div style={{ textAlign: 'center' }}><TipoJogo jogo={jogo} campeonato={camp} /></div>
        <p className="muted small" style={{ textAlign: 'center' }}>
          {data.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} ·{' '}
          {data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          <br />
          {jogo.categoria} · {camp ? `${camp.nome} ${camp.temporada}${fase ? ` · ${fase}` : ''}` : jogo.tipo === 'treino' ? 'Treino' : jogo.tipo === 'pelada' ? 'Pelada' : 'Amistoso'}
          {jogo.casa_fora && ` · ${jogo.casa_fora === 'casa' ? 'em casa' : 'fora'}`}
        </p>
        {jogo.confronto && jogo.confronto !== 'unico' && (() => {
          const a = agregado(jogo, d.jogos);
          return (
            <p className="small" style={{ textAlign: 'center', margin: 0 }}>
              {NOME_CONFRONTO[jogo.confronto]} · {a ? <>Agregado <b>{a.pro} × {a.contra}</b></> : <span className="muted">Agregado aparece depois da {jogo.confronto === 'ida' ? 'volta' : 'ida'}</span>}
            </p>
          );
        })()}
      </section>

      {ehFuturo(jogo) && <AvisoSuspensao jogo={jogo} d={d} />}
      {ehFuturo(jogo) && <CartazDoJogo jogo={jogo} d={d} />}
      {ehFuturo(jogo) && time?.tipo === 'tecnico' && time.dono_id === d.meuId && <Link to={`/jogo/${jogo.id}/convocacao`} className="btn btn-contorno">📋 Convocação dos atletas</Link>}
      {ehFuturo(jogo) && time?.tipo === 'tecnico' && time.dono_id === d.meuId && (
        <button type="button" className="btn btn-fantasma" onClick={() => {
          const quando = `${data.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} às ${data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
          const msg = `⚽ *Convocação ${time.nome}*\n${time.nome} x ${jogo.adversario}\n📅 ${quando}${jogo.local ? `\n📍 ${jogo.local}` : ''}\n\nConfirme sua presença aqui no grupo! ✅`;
          window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
        }}><Ic n="whatsapp" /> Convocar o grupo no WhatsApp</button>
      )}

      {jogo.local && (
        <section className="cartao linha">
          <Ic n="local" t={22} />
          <div className="cresce" style={{ minWidth: 0 }}>
            <p className="selo">Local da partida</p>
            <b>{jogo.local}</b>
          </div>
          <a className="btn btn-fantasma btn-pequeno" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(jogo.local)}`} target="_blank" rel="noopener noreferrer">Ver no mapa</a>
        </section>
      )}

      <VerPenaltis jogo={jogo} nomeTime={time?.nome ?? 'Nosso time'} />

      <VerEscalacao escalacao={jogo.escalacao ?? []} />

      {jogo.resumo && (
        <section className="cartao pilha">
          <h3>Resenha do jogo</h3>
          <p style={{ whiteSpace: 'pre-wrap' }}>{jogo.resumo}</p>
        </section>
      )}

      {parts.length > 0 && (
        <section className="cartao">
          <h3 style={{ marginBottom: 8 }}>Jogadores</h3>
          {parts.map((p) => {
            const j = d.jogadores.find((x) => x.id === p.jogador_id);
            if (!j) return null;
            return (
              <div key={p.jogador_id} className="lista-jogo">
                <Avatar jogador={j} />
                <div className="cresce" style={{ minWidth: 0 }}>
                  <b>{chamarDe(j)}</b> {p.craque_do_jogo && <span className="estrela"><Ic n="estrela" t={13} /> craque do jogo</span>}
                  <p className="muted small">
                    {p.gols} gol{p.gols === 1 ? '' : 's'}{golsNaDisputa(jogo, p.jogador_id) > 0 && ` + ${golsNaDisputa(jogo, p.jogador_id)} na disputa de pênaltis`} · {p.assistencias} assist. · {p.titular ? 'titular' : 'reserva'}
                    {p.amarelos > 0 && <> · <i className="cartao-ico am" /> {p.amarelos}</>}
                    {p.vermelho && <> · <i className="cartao-ico vm" /> vermelho{p.suspenso_proximo ? ' (suspenso no próximo)' : ''}</>}
                  </p>
                  {p.goleiro && (
                    <p className="muted small">No gol: {p.defesas ?? 0} defesa{p.defesas === 1 ? '' : 's'}{(p.defesas_dificeis ?? 0) > 0 && ` (${p.defesas_dificeis} difíce${p.defesas_dificeis === 1 ? 'il' : 'is'})`} · {p.gols_sofridos ?? jogo.gols_contra} gol{(p.gols_sofridos ?? jogo.gols_contra) === 1 ? '' : 's'} sofrido{(p.gols_sofridos ?? jogo.gols_contra) === 1 ? '' : 's'}{(p.penaltis_defendidos ?? 0) > 0 && ` · ${p.penaltis_defendidos} pênalti${p.penaltis_defendidos === 1 ? '' : 's'} defendido${p.penaltis_defendidos === 1 ? '' : 's'}`}</p>
                  )}
                  {p.relato_defesas && <p className="small" style={{ marginTop: 4 }}>“{p.relato_defesas}”</p>}
                  {p.observacao && <p className="small" style={{ marginTop: 4 }}>“{p.observacao}”</p>}
                  {d.papeis[p.jogador_id] && !ehFuturo(jogo) && !emAndamento(jogo) && (
                    <>
                      <p className="selo" style={{ marginTop: 8 }}>Partida de {chamarDe(j)}</p>
                      <Interacoes jogoId={jogo.id} jogadorId={p.jogador_id} alvo="partida" meuId={d.meuId} podeApagarTodos={d.papeis[p.jogador_id] === 'titular'} dados={inter.dados} recarregar={inter.recarregar} />
                      {p.gols > 0 && (
                        <>
                          <p className="selo" style={{ marginTop: 8 }}>{p.gols === 1 ? 'O gol' : `Os ${p.gols} gols`} de {chamarDe(j)}</p>
                          <Interacoes jogoId={jogo.id} jogadorId={p.jogador_id} alvo="gols" meuId={d.meuId} podeApagarTodos={d.papeis[p.jogador_id] === 'titular'} dados={inter.dados} recarregar={inter.recarregar} />
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {!ehFuturo(jogo) && !emAndamento(jogo) && (() => {
        const meu = parts.find((x) => d.papeis[x.jogador_id]);
        const atleta = meu ? d.jogadores.find((j) => j.id === meu.jogador_id) : undefined;
        return (
          <div className="pilha">
            {parts.filter((x) => d.papeis[x.jogador_id]).map((x) => <EntradaDiario key={x.jogador_id} jogoId={jogo.id} jogadorId={x.jogador_id} novo={novo}
              nome={chamarDe(d.jogadores.find((j) => j.id === x.jogador_id) ?? { nome: 'atleta', apelido: '' })} />)}
            {novo && meu && d.papeis[meu.jogador_id] === 'titular' && (
              <section className="cartao pilha convite-digital">
                <b>Quer que a família veja {atleta ? `o jogo do ${chamarDe(atleta)}` : 'este jogo'}?</b>
                <p className="muted small">Convide avós, tios e padrinhos: eles acompanham, curtem e comentam.</p>
                <Link to="/conta" className="btn btn-primario"><Ic n="whatsapp" /> Convidar a família</Link>
              </section>
            )}
            {(() => {
              const souTec = time?.tipo === 'tecnico' && time.dono_id === d.meuId;
              const enviar = async (qual: 'time' | 'meu') => {
                setGerando(true); setErro(null);
                try {
                  const { montarMeuJogo, montarResultado } = await import('../lib/envios');
                  const r = qual === 'time' ? await montarResultado(d, jogo) : await montarMeuJogo(d, jogo, meu!.jogador_id);
                  await compartilharImagem(r.blob, `craque-da-vez-${jogo.adversario.replace(/\W+/g, '-').toLowerCase()}.png`, r.texto);
                } catch (e) { if (!/abort|cancel/i.test(String(e))) setErro(mensagemDeErro(e)); } finally { setGerando(false); }
              };
              return (
                <>
                  {souTec && <DiarioDoTimeNoJogo timeId={time!.id} jogoId={jogo.id} jogaram={parts.map((p) => p.jogador_id)} />}
                  {souTec && <button className="btn btn-primario" disabled={gerando} onClick={() => enviar('time')}><Ic n="whatsapp" /> {gerando ? 'Preparando…' : 'Enviar resultado para o time'}</button>}
                  {meu && <button className="btn btn-fantasma" disabled={gerando} onClick={() => enviar('meu')}><Ic n="imagem" /> {gerando ? 'Preparando…' : `Compartilhar o jogo de ${atleta ? chamarDe(atleta) : 'atleta'}`}</button>}
                </>
              );
            })()}
          </div>
        );
      })()}

      {podeAlterar && (
        <div className="pilha">
          <Link to={`/jogo/${jogo.id}/editar`} className="btn btn-primario"><Ic n="editar" /> Editar jogo</Link>
          {!podeExcluir ? null : confirmando ? (
            <div className="cartao pilha" style={{ borderColor: 'var(--accent)' }}>
              <p><b>Excluir este jogo?</b> Os gols, assistências e cartões dele saem das estatísticas. Não dá para desfazer.</p>
              <div className="grade-2">
                <button className="btn btn-primario" onClick={excluir} disabled={excluindo}>{excluindo ? 'Excluindo…' : 'Sim, excluir'}</button>
                <button className="btn btn-fantasma" onClick={() => setConfirmando(false)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <button className="btn btn-contorno" onClick={() => setConfirmando(true)}><Ic n="lixeira" /> Excluir jogo</button>
          )}
        </div>
      )}
      <Erro msg={erro} />
    </main>
  );
}

/** Diário do atleta (Modo Pro): aparece depois do jogo para a família. */
function EntradaDiario({ jogoId, jogadorId, nome, novo }: { jogoId: string; jogadorId: string; nome: string; novo: boolean }) {
  const pro = useFamiliaPro(jogadorId);
  if (!pro) return null;
  return (
    <Link to={`/jogo/${jogoId}/diario/${jogadorId}`} className={'btn ' + (novo ? 'btn-primario' : 'btn-fantasma')}>
      📓 Diário de {nome} <span className="selo-pro">PRO</span>
    </Link>
  );
}
