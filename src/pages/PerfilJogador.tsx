import { AvisoSuspensao } from '../components/AvisoSuspensao';
import { linkDeSeguir, mensagemSeguir } from '../components/Seguidores';
import { CompartilharArte } from '../components/CompartilharArte';
import { gerarArteConvite } from '../lib/artes';
import { Ic } from '../components/Icone';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Avatar, classeDecisivo, dataCurta, Erro, Escudo, EscolherImagem, Resultado, SeloDecisivo, Topo } from '../components/Comuns';
import { Confronto, ehFuturo, SeloAgendado } from '../components/Confronto';
import { categoriaNatural, categoriasDaCarreira } from '../lib/categorias';
import { useFamiliaPro } from '../lib/pro';
import { buscarSeFaltar, escudoDoAdversario, podeEditar, useDados } from '../lib/dados';
import { disciplina, golsDoJogador, linhasDoJogador, resumir } from '../lib/estatisticas';
import { arquivoDoLink, enviarFotoJogador } from '../lib/imagens';
import { definirPapel, linkDoPapel } from '../lib/papel';
import { definirJogadorAtivo } from '../lib/ativo';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { chamarDe, iniciais, POSICOES, type TemporadaAntiga } from '../lib/tipos';
import { Trajetoria } from '../components/Trajetoria';
import { SalaDoAtleta } from '../components/SalaDoAtleta';
import { LinhaJogo } from '../components/LinhaJogo';
import { AjustarFoto } from '../components/AjustarFoto';
import { PeriodoNoTime } from '../components/PeriodoNoTime';
import { usePremios } from '../lib/premios';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
type Aba = 'resumo' | 'jogos' | 'estatisticas' | 'trofeus';
const POR_PAGINA = 10;

function lerAba(): Aba {
  try { const a = sessionStorage.getItem('craque:aba-jogador'); return a === 'jogos' || a === 'estatisticas' || a === 'trofeus' ? a : 'resumo'; } catch { return 'resumo'; }
}

export function PerfilJogador({ jogadorId, topo }: { jogadorId?: string; topo?: React.ReactNode } = {}) {
  const params = useParams();
  const id = jogadorId ?? params.id;
  const noInicio = !!jogadorId;
  const d = useDados();
  const jogador = d.jogadores.find((j) => j.id === id);
  const [timeSel, setTimeSel] = useState('');
  const [aba, setAbaEstado] = useState<Aba>(lerAba);
  const setAba = (a: Aba) => { setAbaEstado(a); try { sessionStorage.setItem('craque:aba-jogador', a); } catch { /* ignora */ } };
  const [filtro, setFiltro] = useState({ categoria: '', campeonato: '', temporada: '' });
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const [enviando, setEnviando] = useState<'' | 'foto' | 'papel'>('');
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const [recortar, setRecortar] = useState<File | null>(null);
  const { premios } = usePremios();
  const [antigas, setAntigas] = useState<TemporadaAntiga[]>([]);
  const [detalhesStats, setDetalhesStats] = useState(false);
  const carregarAntigas = () => { if (id) supabase.from('temporadas_antigas').select('*').eq('jogador_id', id).then(({ data }) => setAntigas((data as TemporadaAntiga[]) ?? [])); };
  useEffect(carregarAntigas, [id]);
  useEffect(() => setMostrar(POR_PAGINA), [timeSel, filtro]);
  useEffect(() => { if (id) definirJogadorAtivo(id); }, [id]);

  async function trocarFoto(arquivo: File) {
    if (!jogador) return;
    setEnviando('foto'); setErroFoto(null);
    try {
      const caminho = await enviarFotoJogador(jogador.id, arquivo, 'foto');
      const { error } = await supabase.from('jogadores').update({ foto_url: caminho }).eq('id', jogador.id);
      if (error) throw error;
      await d.recarregar();
    } catch (e) { setErroFoto(mensagemDeErro(e)); } finally { setEnviando(''); }
  }
  async function trocarPapel(arquivo: File) {
    if (!jogador) return;
    setEnviando('papel'); setErroFoto(null);
    try { await definirPapel(jogador.id, arquivo); } catch (e) { setErroFoto(mensagemDeErro(e)); } finally { setEnviando(''); }
  }

  const todas = useMemo(() => (jogador ? linhasDoJogador(d.jogos, d.participacoes, jogador.id) : []), [d.jogos, d.participacoes, jogador]);

  if (d.carregando) return <main className="tela" aria-busy="true" />;
  if (!jogador && buscarSeFaltar(id)) return <main className="tela" aria-busy="true" />;
  if (!jogador)
    return (
      <main className="tela">
        <Topo titulo="Jogador" />
        <p className="muted">Jogador não encontrado ou sem permissão para ver.</p>
      </main>
    );

  const editor = podeEditar(d, jogador.id);
  const vinculos = d.vinculos.filter((v) => v.jogador_id === jogador.id);
  const timesDoJogador = vinculos.map((v) => ({ v, t: d.times.find((t) => t.id === v.time_id)! })).filter((x) => x.t);
  const doTime = todas.filter(({ jogo }) => !timeSel || jogo.time_id === timeSel);
  const linhas = doTime.filter(({ jogo }) =>
    (!filtro.categoria || jogo.categoria === filtro.categoria) &&
    (!filtro.campeonato || jogo.campeonato_id === filtro.campeonato) &&
    (!filtro.temporada || jogo.data_hora.startsWith(filtro.temporada)));
  const idsDoJogador = new Set(vinculos.map((v) => v.time_id));
  const disc = disciplina(linhas, d.jogos.filter((g) => (timeSel ? g.time_id === timeSel : idsDoJogador.has(g.time_id)) &&
    (!filtro.categoria || g.categoria === filtro.categoria) && (!filtro.campeonato || g.campeonato_id === filtro.campeonato) &&
    (!filtro.temporada || g.data_hora.startsWith(filtro.temporada))), d.jogos, d.participacoes, jogador.id);
  const nomesG = [jogador.apelido, jogador.nome, jogador.nome.split(' ')[0]];
  const r = resumir(linhas, jogador.data_nascimento, nomesG);
  const rTime = resumir(doTime, jogador.data_nascimento, nomesG);
  const ehGoleiro = jogador.funcao === 'goleiro';
  const timeDe = (tid: string) => d.times.find((t) => t.id === tid);
  // campeonatos com jogos dele + campeonatos já encerrados dos times dele lançados só com a colocação (sem jogos)
  const camps = d.campeonatos.filter((c) => doTime.some((l) => l.jogo.campeonato_id === c.id) ||
    (c.situacao !== 'andamento' && (timeSel ? c.time_id === timeSel : idsDoJogador.has(c.time_id)) && !d.jogos.some((g) => g.campeonato_id === c.id)));
  const natural = categoriaNatural(jogador.data_nascimento);
  const idsTimes = new Set(timeSel ? [timeSel] : vinculos.map((v) => v.time_id));
  const proximos = d.jogos.filter((g) => idsTimes.has(g.time_id) && !g.substituido_por && ehFuturo(g)).sort((a, b) => a.data_hora.localeCompare(b.data_hora));
  const vinculoSel = vinculos.find((v) => v.time_id === timeSel);

  return (
    <main className="tela">
      {topo}
      {/* Cabeçalho */}
      <div className="cabeca-jogador">
        {noInicio ? <span /> : <Link to="/" className="voltar" aria-label="Voltar ao início" style={{ textDecoration: 'none' }}>←</Link>}
        <div className="chips" style={{ justifyContent: 'flex-end' }}>
          <EscolherImagem id="trocar-papel" desativado={!!enviando} onArquivo={trocarPapel}>{enviando === 'papel' ? 'Enviando…' : <><Ic n="imagem" t={16} /> Fundo</>}</EscolherImagem>
          {editor && <Link to={`/jogador/${jogador.id}/editar`} className="btn btn-fantasma btn-pequeno" aria-label="Alterar dados do jogador"><Ic n="editar" /></Link>}
        </div>
      </div>
      <div className="linha" style={{ gap: 14 }}>
        {editor ? (
          <label htmlFor="trocar-foto" className="avatar grande editavel" title="Ajustar ou trocar a foto"
            onClick={(e) => { if (jogador.foto_link) { e.preventDefault(); arquivoDoLink(jogador.foto_link).then(setRecortar).catch(() => document.getElementById('trocar-foto')?.click()); } }}>
            {jogador.foto_link ? <img src={jogador.foto_link} alt="" style={{ borderRadius: '50%' }} /> : <span>{iniciais(jogador.nome)}</span>}
            <span className="selo-camera" aria-hidden="true">{enviando === 'foto' ? '…' : <Ic n="camera" t={15} />}</span>
            <input id="trocar-foto" type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setRecortar(f); }} />
          </label>
        ) : <Avatar jogador={jogador} grande />}
        <div className="cresce" style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 22 }}>{jogador.apelido || jogador.nome.split(' ')[0]}</h1>
          {jogador.apelido && <p className="muted small">{jogador.nome}</p>}
          <p className="muted small">
            {natural} · {jogador.data_nascimento.slice(0, 4)}
          </p>

        </div>
      </div>
      <Erro msg={erroFoto} />
      {editor && (!jogador.foto_url || !jogador.perna_dominante) && (
        <Link to={`/jogador/${jogador.id}/editar`} className="aviso" style={{ textDecoration: 'none', display: 'block' }}>
          <b style={{ color: 'var(--text)' }}>Complete o perfil</b> de {chamarDe(jogador)}: {[!jogador.foto_url && 'foto', !jogador.perna_dominante && 'perna dominante e se joga na linha ou no gol'].filter(Boolean).join(', ')}. Toque aqui.
        </Link>
      )}
      {recortar && <AjustarFoto arquivo={recortar} onCancelar={() => setRecortar(null)} onPronto={(f) => { setRecortar(null); trocarFoto(f); }} />}

      {editor && <Convites jogadorId={jogador.id} vinculos={vinculos.filter((v) => v.status === 'convidado').map((v) => ({ ...v, time: d.times.find((t) => t.id === v.time_id)?.nome ?? 'Time' }))} onMudou={d.recarregar} />}

      {/* Seletor de time: vale para a tela inteira */}
      {timesDoJogador.length > 0 && (
        <div className="seletor-time" role="tablist" aria-label="Time">
          {timesDoJogador.length > 1 && (
            <button role="tab" className="chip" aria-pressed={!timeSel} onClick={() => setTimeSel('')}>Todos</button>
          )}
          {timesDoJogador.map(({ t }) => (
            <button key={t.id} role="tab" className="chip" aria-pressed={timeSel === t.id || timesDoJogador.length === 1} onClick={() => setTimeSel(t.id)}>
              <Escudo nome={t.nome} url={t.escudo_url} cor={t.cor} tamanho={22} /> {t.nome}
            </button>
          ))}
        </div>
      )}
      {vinculoSel && (
        <p className="muted small" style={{ textAlign: 'center', marginTop: -6 }}>
          {[vinculoSel.categoria, vinculoSel.posicao, vinculoSel.numero_camisa != null && `camisa ${vinculoSel.numero_camisa}`].filter(Boolean).join(' · ')}
        </p>
      )}

      {/* Abas */}
      <div className="abas" role="tablist">
        {([['resumo', 'Resumo'], ['jogos', 'Jogos'], ['estatisticas', 'Estatísticas'], ['trofeus', 'Troféus']] as const).map(([k, v]) => (
          <button key={k} role="tab" aria-selected={aba === k} className={'aba' + (aba === k ? ' ativa' : '')} onClick={() => setAba(k)}>{v}</button>
        ))}
      </div>

      {aba === 'resumo' && (
        <>
          {ehGoleiro ? (
            <div className="numeros">
              <div className="numero"><b>{rTime.jogos}</b><span>Jogos</span></div>
              <div className="numero"><b>{rTime.goleiro.defesas}</b><span>Defesas</span></div>
              <div className="numero"><b>{rTime.goleiro.golsSofridos}</b><span>Sofridos</span></div>
              <div className="numero"><b>{rTime.goleiro.semSofrer}</b><span>Sem sofrer</span></div>
            </div>
          ) : (
            <div className="numeros">
              <div className="numero"><b>{rTime.jogos}</b><span>Jogos</span></div>
              <div className="numero"><b>{rTime.gols}</b><span>Gols</span>{rTime.golsPenaltis > 0 && <small className="numero-extra">{rTime.golsPenaltis} nos pênaltis</small>}</div>
              <div className="numero"><b>{rTime.assistencias}</b><span>Assist.</span></div>
              <div className="numero"><b>{rTime.cartoes}</b><span>Cartões</span></div>
            </div>
          )}
          {rTime.extras.jogos > 0 && <p className="muted small" style={{ textAlign: 'center', marginTop: -6 }}>+ {rTime.extras.jogos} treino{rTime.extras.jogos > 1 ? 's' : ''}/pelada{rTime.extras.jogos > 1 ? 's' : ''} (fora das estatísticas)</p>}
          {d.papeis[jogador.id] && <AtalhosPro jogadorId={jogador.id} responsavel={editor} />}
          {editor && (
            <section className="cartao pilha" style={{ gap: 10 }}>
              <div className="linha" style={{ gap: 12 }}>
                <Ic n="usuarios" t={24} />
                <div className="cresce" style={{ minWidth: 0 }}>
                  <b>Convide quem torce por {chamarDe(jogador)}</b>
                  <p className="muted small"><b>Família</b> vê tudo, inclusive fotos (1 convite por pessoa). <b>Amigos</b> veem foto do perfil, jogos e troféus (sem nome completo, idade nem local dos jogos), e você aprova cada um.</p>
                </div>
              </div>
              <div className="grade-2">
                {(['familia', 'amigos'] as const).map((para) => (
                  <CompartilharArte key={para} rotulo={para === 'familia' ? 'Família' : 'Amigos'} classe={'btn btn-pequeno ' + (para === 'familia' ? 'btn-primario' : 'btn-fantasma')}
                    nomeArquivo={`${para === 'familia' ? 'convite' : 'siga'}-${chamarDe(jogador)}.jpg`} formato="circulo"
                    montar={async (foto) => {
                      let link: string, texto: string;
                      if (para === 'familia') {
                        const { data, error } = await supabase.from('convites_responsavel').insert({ jogador_id: jogador.id, papel: 'leitor' }).select('codigo').single();
                        if (error) throw /row-level|policy/i.test(error.message) ? new Error('A torcida da família faz parte do Modo Pro (veja em Perfil › Planos). Os amigos continuam podendo seguir de graça.') : error;
                        link = `${location.origin}/?convite=${data.codigo}`;
                        texto = `Vem acompanhar os jogos e gols do ${chamarDe(jogador)} no Craque da Vez! ⚽\n\nToque no link, crie sua conta em 1 minuto:\n${link}\n\n(Se pedir, o código é ${data.codigo})`;
                      } else {
                        link = await linkDeSeguir(jogador.id);
                        texto = mensagemSeguir(chamarDe(jogador), link);
                      }
                      const rTudo = resumir(todas, jogador.data_nascimento, nomesG);
                      const idsT = new Set(vinculos.map((v) => v.time_id));
                      const titulos = d.campeonatos.filter((c) => c.situacao === 'campeao' && idsT.has(c.time_id)).length;
                      const ultimoTime = todas[todas.length - 1]?.jogo.time_id;
                      const vAtual = vinculos.find((v) => v.time_id === ultimoTime) ?? vinculos.find((v) => !v.fim && v.status === 'ativo') ?? vinculos[0];
                      const urlFundo = await linkDoPapel(jogador.id).catch(() => null);
                      const fundo = urlFundo ? await fetch(urlFundo).then((r) => r.blob()).catch(() => null) : null;
                      return {
                        imagem: await gerarArteConvite({ foto, fundo, apelido: chamarDe(jogador), time: d.times.find((t) => t.id === vAtual?.time_id)?.nome, categoria: vAtual?.categoria,
                          gols: rTudo.gols, titulos, craque: rTudo.craque, link, chamada: para === 'familia' ? 'ACOMPANHE O' : 'SIGA O' }),
                        texto,
                      };
                    }} />
                ))}
              </div>
            </section>
          )}

          {proximos[0] && (
            <Link to={`/jogo/${proximos[0].id}`} className={'cartao clicavel pilha' + classeDecisivo(proximos[0].fase)} style={{ gap: 10 }}>
              <span className="selo">Próximo jogo</span>
              <SeloDecisivo fase={proximos[0].fase} />
              <SeloAgendado data={proximos[0].data_hora} />
              <Confronto jogo={proximos[0]} time={d.times.find((t) => t.id === proximos[0].time_id)} escudoAdversario={escudoDoAdversario(d, proximos[0].adversario)} />
              <AvisoSuspensao jogo={proximos[0]} d={d} so={jogador.id} />
            </Link>
          )}

          {(() => {
            const ultimo = [...doTime].reverse()[0];
            if (!ultimo) return null;
            return (
              <Link to={`/jogo/${ultimo.jogo.id}`} className="cartao clicavel pilha" style={{ gap: 10 }}>
                <span className="selo">Último jogo</span>
                <Confronto jogo={ultimo.jogo} time={d.times.find((t) => t.id === ultimo.jogo.time_id)} escudoAdversario={escudoDoAdversario(d, ultimo.jogo.adversario)} />
                {(golsDoJogador(ultimo.jogo, ultimo.part) > 0 || ultimo.part.assistencias > 0 || ultimo.part.craque_do_jogo) && (
                  <p className="small" style={{ textAlign: 'center' }}>
                    {ultimo.part.craque_do_jogo && 'Craque do jogo · '}
                    {golsDoJogador(ultimo.jogo, ultimo.part) > 0 && `${golsDoJogador(ultimo.jogo, ultimo.part)} gol${golsDoJogador(ultimo.jogo, ultimo.part) > 1 ? 's' : ''} `}
                    {ultimo.part.assistencias > 0 && `· ${ultimo.part.assistencias} assist.`}
                  </p>
                )}
              </Link>
            );
          })()}


          {todas.length === 0 && (
            <div className="vazio">
              <div className="bola"><Ic n="bola" t={40} /></div>
              <h3>Nenhum jogo ainda</h3>
              {editor && (timesDoJogador.length
                ? <Link className="btn btn-primario" to="/lancar">Lançar o primeiro jogo</Link>
                : <Link className="btn btn-primario" to="/times/novo">Criar time</Link>)}
            </div>
          )}
          {editor && <ColocarEmTime jogadorId={jogador.id} nascimento={jogador.data_nascimento} jaEsta={vinculos.map((v) => v.time_id)} times={d.times} onMudou={d.recarregar} />}
        </>
      )}

      {aba === 'jogos' && (
        <>
          {proximos.length > 0 && (
            <section className="pilha" style={{ gap: 8 }}>
              <span className="selo">Agendados</span>
              {proximos.map((g) => (
                <Link key={g.id} to={`/jogo/${g.id}`} className="jogo-linha">
                  <span className="jogo-linha-data agendado">{dataCurta(g.data_hora)}</span>
                  <Escudo nome={timeDe(g.time_id)?.nome ?? '?'} url={timeDe(g.time_id)?.escudo_url} cor={timeDe(g.time_id)?.cor} tamanho={28} />
                  <span className="muted small" aria-hidden="true">×</span>
                  <Escudo nome={g.adversario} url={escudoDoAdversario(d, g.adversario)} tamanho={28} />
                  <span className="cresce jogo-linha-nome">{g.adversario}</span>
                  <span className="tipo-jogo tipo-campeonato" style={{ background: 'rgba(232,0,11,0.18)', color: '#ffb3b6', borderColor: 'var(--accent)' }}>Agendado</span>
                </Link>
              ))}
            </section>
          )}
          {doTime.length === 0 && <p className="muted small" style={{ textAlign: 'center' }}>Nenhum jogo disputado ainda.</p>}
          {(() => {
            const lista = [...doTime].reverse().slice(0, mostrar);
            const porAno = new Map<string, typeof lista>();
            for (const l of lista) { const a = l.jogo.data_hora.slice(0, 4); porAno.set(a, [...(porAno.get(a) ?? []), l]); }
            return [...porAno].map(([ano, ls]) => (
              <section key={ano} className="pilha" style={{ gap: 8 }}>
                <span className="selo">Temporada {ano}</span>
                {ls.map(({ jogo, part }) => {
                  const g = golsDoJogador(jogo, part);
                  return (
                    <LinhaJogo key={jogo.id} jogo={jogo} time={timeDe(jogo.time_id)} escudoAdversario={escudoDoAdversario(d, jogo.adversario)}
                      extra={<span className="jogo-linha-mim">{part.craque_do_jogo && <Ic n="estrela" t={13} className="ic-ouro" rotulo="Craque" />}{g > 0 && <span className="mim-n"><Ic n="bola" t={13} />{g}</span>}{part.assistencias > 0 && <span className="mim-n"><b className="mim-a">A</b>{part.assistencias}</span>}</span>} />
                  );
                })}
              </section>
            ));
          })()}
          {doTime.length > mostrar && (
            <button className="btn btn-fantasma" onClick={() => setMostrar(mostrar + POR_PAGINA)}>Ver mais {Math.min(POR_PAGINA, doTime.length - mostrar)} jogos</button>
          )}
        </>
      )}

      {aba === 'trofeus' && (
        <SalaDoAtleta jogadorId={jogador.id} apelido={chamarDe(jogador)} campeonatos={camps} linhas={doTime}
          premios={premios.filter((p) => p.jogador_id === jogador.id && (!timeSel || d.campeonatos.find((c) => c.id === p.campeonato_id)?.time_id === timeSel))}
          antigas={timeSel ? [] : antigas} nomeDoTime={(tid) => d.times.find((t) => t.id === tid)?.nome} timeDe={(tid) => d.times.find((t) => t.id === tid)} podeEditar={editor} />
      )}

      {aba === 'estatisticas' && (
        <>
          <Trajetoria linhas={doTime} times={d.times} antigas={timeSel ? [] : antigas} jogadorId={jogador.id} podeLancar={editor && !timeSel} onMudou={carregarAntigas} />
          {doTime.length > 0 && (
            <button type="button" className="mais-detalhes" aria-expanded={detalhesStats} onClick={() => setDetalhesStats(!detalhesStats)}>
              <b>{detalhesStats ? 'Fechar detalhes ▴' : 'Ver mais detalhes ›'}</b>
              {!detalhesStats && <small>vitórias · por mês · por categoria · goleiro · treinos e peladas</small>}
            </button>
          )}
          {!timeSel && antigas.length > 0 && detalhesStats && (
            <section className="cartao pilha" style={{ gap: 6 }}>
              <h3>Temporadas antigas</h3>
              {antigas.sort((a, b) => b.ano - a.ano).map((a) => (
                <div key={a.id} className="linha small" style={{ gap: 8 }}>
                  <span className="cresce"><b>{a.ano}</b> · {a.time_nome} <span className="muted">({a.modalidade})</span><br /><span className="muted">{a.jogos} jogos · {a.gols} gols · {a.assistencias} assist.{a.titulos ? ` · ${a.titulos} título(s)` : ''}{a.vices ? ` · ${a.vices} vice(s)` : ''}</span></span>
                  {editor && <button className="btn-icone" aria-label="Apagar temporada antiga" onClick={async () => { if (confirm(`Apagar a temporada ${a.ano} do ${a.time_nome}?`)) { await supabase.from('temporadas_antigas').delete().eq('id', a.id); carregarAntigas(); } }}><Ic n="lixeira" t={18} /></button>}
                </div>
              ))}
            </section>
          )}
          {detalhesStats && doTime.length > 0 && (
            <>
              <div className="grade-2">
                <select id="f-temp" aria-label="Temporada" value={filtro.temporada} onChange={(e) => setFiltro({ ...filtro, temporada: e.target.value })}>
                  <option value="">Todas as temporadas</option>
                  {[...new Set(doTime.map((l) => l.jogo.data_hora.slice(0, 4)))].sort().reverse().map((t) => <option key={t}>{t}</option>)}
                </select>
                <select id="f-cat" aria-label="Categoria" value={filtro.categoria} onChange={(e) => setFiltro({ ...filtro, categoria: e.target.value })}>
                  <option value="">Todas as categorias</option>
                  {[...new Set(doTime.map((l) => l.jogo.categoria))].map((c) => <option key={c}>{c}</option>)}
                </select>
                {camps.length > 0 && (
                  <select id="f-camp" aria-label="Campeonato" style={{ gridColumn: '1 / -1' }} value={filtro.campeonato} onChange={(e) => setFiltro({ ...filtro, campeonato: e.target.value })}>
                    <option value="">Todos os campeonatos</option>
                    {camps.map((c) => <option key={c.id} value={c.id}>{c.nome} {c.temporada}</option>)}
                  </select>
                )}
              </div>

              <div className="numeros">
                <div className="numero"><b>{r.jogos}</b><span>Jogos</span></div>
                <div className="numero"><b>{r.gols}</b><span>Gols</span></div>
                <div className="numero"><b>{r.assistencias}</b><span>Assist.</span></div>
                <div className="numero"><b>{r.cartoes}</b><span>Cartões</span></div>
              </div>

              <section className="cartao pilha">
                <div className="linha" style={{ flexWrap: 'wrap', gap: 16 }}>
                  <span className="linha" style={{ gap: 6 }}><Resultado r="V" /> <b className="num">{r.v}</b></span>
                  <span className="linha" style={{ gap: 6 }}><Resultado r="E" /> <b className="num">{r.e}</b></span>
                  <span className="linha" style={{ gap: 6 }}><Resultado r="D" /> <b className="num">{r.d}</b></span>
                  <span className="cresce" style={{ textAlign: 'right' }}><b className="num">{r.aproveitamento}%</b> <span className="muted small">aproveitamento</span></span>
                </div>
                <ul className="lista-stats">
                  <li><span>Média de gols por jogo</span><b className="num">{r.media.toFixed(2).replace('.', ',')}</b></li>
                  <li><span>Maior sequência marcando</span><b className="num">{r.maiorSequencia} jogo{r.maiorSequencia === 1 ? '' : 's'}</b></li>
                  {r.craque > 0 && <li><span>Craque do jogo</span><b className="num">{r.craque}×</b></li>}
                  {r.penaltisBatidos > 0 && <li><span>Pênaltis na disputa</span><b className="num">{r.penaltisBatidos} batido{r.penaltisBatidos === 1 ? '' : 's'} · {r.golsPenaltis} convertido{r.golsPenaltis === 1 ? '' : 's'} ({Math.round((r.golsPenaltis / r.penaltisBatidos) * 100)}%)</b></li>}
                  {r.acima.jogos > 0 && <li><span>Jogando acima da categoria ({r.acima.categorias.join(', ')})</span><b className="num">{r.acima.gols} gols em {r.acima.jogos}</b></li>}
                </ul>
              </section>

              {r.jogos > 0 && (
                <section className="cartao pilha">
                  <h3>Disciplina</h3>
                  <ul className="lista-stats">
                    <li><span><i className="cartao-ico am" /> Cartões amarelos</span><b className="num">{disc.amarelos}</b></li>
                    <li><span><i className="cartao-ico vm" /> Cartões vermelhos</span><b className="num">{disc.vermelhos}</b></li>
                    <li><span>Jogos de suspensão</span><b className="num">{disc.suspensoes}</b></li>
                  </ul>
                  {disc.semCartao > 0 && (
                    <div className="linha fair-play">
                      <b className="num">{disc.semCartao}</b>
                      <span className="muted small">{disc.semCartao === 1 ? 'jogo' : 'jogos seguidos'} sem cartão{disc.semCartao === r.jogos ? ' (nenhum cartão até agora!)' : ''}</span>
                    </div>
                  )}
                </section>
              )}

              {r.goleiro.jogos > 0 && (
                <section className="cartao pilha quadro-goleiro">
                  <h3>Como goleiro</h3>
                  <ul className="lista-stats">
                    <li><span>Jogos no gol</span><b className="num">{r.goleiro.jogos}</b></li>
                    <li><span>Vitórias</span><b className="num">{r.goleiro.vitorias}</b></li>
                    <li><span>Gols sofridos</span><b className="num">{r.goleiro.golsSofridos} ({r.goleiro.media.toFixed(1).replace('.', ',')} por jogo)</b></li>
                    <li><span>Jogos sem sofrer gol</span><b className="num">{r.goleiro.semSofrer}</b></li>
                    <li><span>Defesas</span><b className="num">{r.goleiro.defesas} ({r.goleiro.mediaDefesas.toFixed(1).replace('.', ',')} por jogo)</b></li>
                    <li><span>Defesas difíceis</span><b className="num">{r.goleiro.dificeis}</b></li>
                    <li><span>Pênaltis defendidos</span><b className="num">{r.goleiro.penaltisDefendidos}</b></li>
                  </ul>
                </section>
              )}

              {r.extras.jogos > 0 && (
                <section className="cartao pilha">
                  <h3>Treinos e peladas <span className="muted small">(à parte)</span></h3>
                  <p className="small">{r.extras.jogos} jogo{r.extras.jogos > 1 ? 's' : ''} · {r.extras.gols} gol{r.extras.gols === 1 ? '' : 's'} · {r.extras.assistencias} assist.</p>
                </section>
              )}

              {r.porMes.length > 1 && (
                <section className="cartao">
                  <h3>Gols mês a mês</h3>
                  <div className="barras" role="img" aria-label={r.porMes.map((m) => `${m.mes}: ${m.gols} gols`).join(', ')}>
                    {r.porMes.slice(-12).map((m) => (
                      <div className="barra" key={m.mes}>
                        <b className="num">{m.gols}</b>
                        <i style={{ height: `${(m.gols / Math.max(1, ...r.porMes.map((x) => x.gols))) * 100}%` }} />
                        <small>{MESES[Number(m.mes.slice(5)) - 1]}</small>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {!timeSel && timesDoJogador.length > 1 && (
                <section className="cartao" style={{ overflowX: 'auto' }}>
                  <h3 style={{ marginBottom: 8 }}>Comparar times</h3>
                  <table className="tabela">
                    <thead><tr><th>Time</th><th className="n">J</th><th className="n">Gols</th><th className="n">Assist.</th><th className="n">Aprov.</th></tr></thead>
                    <tbody>
                      {timesDoJogador.map(({ t }) => {
                        const rt = resumir(todas.filter((l) => l.jogo.time_id === t.id), jogador.data_nascimento);
                        return rt.jogos > 0 && (
                          <tr key={t.id} onClick={() => setTimeSel(t.id)} style={{ cursor: 'pointer' }}>
                            <td><span className="vs"><Escudo nome={t.nome} url={t.escudo_url} cor={t.cor} tamanho={22} /> {t.nome}</span></td>
                            <td className="n">{rt.jogos}</td><td className="n"><b>{rt.gols}</b></td><td className="n">{rt.assistencias}</td><td className="n">{rt.aproveitamento}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}

function Convites({ jogadorId, vinculos, onMudou }: { jogadorId: string; vinculos: { time_id: string; time: string }[]; onMudou: () => void }) {
  if (!vinculos.length) return null;
  async function responder(timeId: string, aceitar: boolean) {
    const { data } = await supabase.auth.getUser();
    const q = supabase.from('jogador_times');
    if (aceitar) {
      await q.update({ status: 'ativo', aprovado_por_responsavel: data.user?.id }).match({ jogador_id: jogadorId, time_id: timeId });
      await supabase.rpc('registrar_consentimento', { p_jogador: jogadorId, p_tipo: 'acesso_tecnico', p_valor: 'aceito', p_versao: '1.1' });
    }
    else await q.delete().match({ jogador_id: jogadorId, time_id: timeId });
    onMudou();
  }
  return (
    <section className="cartao pilha">
      {vinculos.map((v) => (
        <div key={v.time_id} className="pilha">
          <p>
            <b>O técnico do time {v.time} convidou o atleta para o elenco.</b> Se você aprovar, o técnico poderá ver o nome e lançar as estatísticas do jogador <b>nos jogos deste time</b>. Ele não verá os dados de outros times, a data de nascimento completa nem as fotos.
          </p>
          <div className="grade-2">
            <button className="btn btn-primario" onClick={() => responder(v.time_id, true)}>Aprovar</button>
            <button className="btn btn-fantasma" onClick={() => responder(v.time_id, false)}>Recusar</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function ColocarEmTime({ jogadorId, nascimento, jaEsta, times, onMudou }: { jogadorId: string; nascimento?: string; jaEsta: string[]; times: { id: string; nome: string; modalidade: keyof typeof POSICOES; dono_id: string }[]; onMudou: () => void }) {
  const [meuId, setMeuId] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ time: '', posicao: '', numero: '', categoria: '' });
  const [periodo, setPeriodo] = useState({ inicio: '', fim: '' });
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMeuId(data.user?.id ?? null));
  }, []);
  const opcoes = times.filter((t) => t.dono_id === meuId && !jaEsta.includes(t.id));
  const time = opcoes.find((t) => t.id === f.time);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from('jogador_times').insert({
      jogador_id: jogadorId, time_id: f.time, posicao: f.posicao || null, numero_camisa: f.numero === '' ? null : Number(f.numero), categoria: f.categoria || null,
      inicio: periodo.inicio || null, fim: periodo.fim || null,
    });
    if (error) return setErro(mensagemDeErro(error));
    setAberto(false);
    setF({ time: '', posicao: '', numero: '', categoria: '' });
    onMudou();
  }

  if (!aberto)
    return (
      <button className="btn btn-fantasma" onClick={() => setAberto(true)}>
        + Colocar num time
      </button>
    );
  return (
    <form className="cartao pilha" onSubmit={salvar}>
      <h3>Colocar num time</h3>
      {opcoes.length === 0 ? (
        <p className="muted small">
          Nenhum time seu disponível. <Link to="/times/novo">Criar time</Link>
        </p>
      ) : (
        <>
          <select id="ct-time" required value={f.time} onChange={(e) => setF({ ...f, time: e.target.value, posicao: '' })} aria-label="Time">
            <option value="">Escolha o time</option>
            {opcoes.map((t) => <option key={t.id} value={t.id}>{t.nome} ({t.modalidade})</option>)}
          </select>
          {time && (
            <div className="grade-2">
              <select id="ct-pos" value={f.posicao} onChange={(e) => setF({ ...f, posicao: e.target.value })} aria-label="Posição">
                <option value="">Posição</option>
                {POSICOES[time.modalidade].map((p) => <option key={p}>{p}</option>)}
              </select>
              <input id="ct-num" type="number" inputMode="numeric" min={0} max={99} placeholder="Camisa" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} aria-label="Número da camisa" />
            </div>
          )}
          {time && nascimento && (
            <select id="ct-cat" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} aria-label="Categoria neste time">
              <option value="">Categoria: automática (pelo ano do jogo)</option>
              {categoriasDaCarreira(nascimento).map((c) => <option key={c} value={c}>Categoria: {c}</option>)}
            </select>
          )}
          {time && <PeriodoNoTime inicio={periodo.inicio} fim={periodo.fim} onChange={setPeriodo} />}
          <Erro msg={erro} />
          <button className="btn btn-primario" disabled={!f.time}>Salvar</button>
        </>
      )}
      <button type="button" className="link" onClick={() => setAberto(false)}>Cancelar</button>
    </form>
  );
}

/** Modo Pro: atalhos para a família. Sem Pro, só o responsável vê o convite calmo para conhecer os planos. */
function AtalhosPro({ jogadorId, responsavel }: { jogadorId: string; responsavel: boolean }) {
  const pro = useFamiliaPro(jogadorId);
  if (pro === null || (!pro && !responsavel)) return null;
  const itens: [string, string, string][] = [
    ['card', 'Card do craque', 'Cartão dourado da temporada'],
    ['estatisticas-pro', 'Estatísticas avançadas', 'Gols por mês e como saíram'],
    ['conquistas', 'Conquistas', 'Medalhas da temporada'],
    ['diario', 'Diário do atleta', 'Como foi cada jogo'],
  ];
  return (
    <section className="pilha" style={{ gap: 8 }}>
      <p className="small"><b>Modo Pro</b> <span className="selo-pro">PRO</span></p>
      <div className="pro-atalhos">
        {itens.map(([rota, nome, desc]) => (
          <Link key={rota} to={pro ? `/jogador/${jogadorId}/${rota}` : '/planos'} className="pro-atalho" style={{ textDecoration: 'none' }}>
            <b>{nome}</b><small>{desc}</small>
          </Link>
        ))}
      </div>
      {pro && responsavel && <Link to="/conta" className="btn btn-fantasma btn-pequeno">Família e torcida</Link>}
    </section>
  );
}
