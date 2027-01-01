import { comTemporadaAtual } from '../lib/temporada';
import { AvisoSuspensao } from '../components/AvisoSuspensao';
import { linkDeSeguir, mensagemSeguir } from '../components/Seguidores';
import { CompartilharArte } from '../components/CompartilharArte';
import { gerarArteConvite } from '../lib/artes';
import { Ic } from '../components/Icone';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, classeDecisivo, dataCurta, Erro, Escudo, EscolherImagem, SeloDecisivo, Topo } from '../components/Comuns';
import { Confronto, ehFuturo, SeloAgendado } from '../components/Confronto';
import { ADULTAS, categoriaNatural, categoriasDaCarreira, idadeEmAnos, temporadaAtual } from '../lib/categorias';
import { EntrarComCodigo } from './Times';
import { useFamiliaPro } from '../lib/pro';
import { buscarSeFaltar, escudoDoAdversario, podeEditar, useDados } from '../lib/dados';
import { disciplina, golsDoJogador, linhasDoJogador, resumir } from '../lib/estatisticas';
import { arquivoDoLink, enviarFotoJogador } from '../lib/imagens';
import { definirPapel, linkDoPapel } from '../lib/papel';
import { definirJogadorAtivo } from '../lib/ativo';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { chamarDe, iniciais, POSICOES, type TemporadaAntiga } from '../lib/tipos';
import { Trajetoria } from '../components/Trajetoria';
import { PainelEstatisticas } from '../components/Painel';
import { MomentoAtleta } from '../components/MomentoAtleta';
import { SalaDoAtleta } from '../components/SalaDoAtleta';
import { LinhaJogo } from '../components/LinhaJogo';
import { AjustarFoto } from '../components/AjustarFoto';
import { PeriodoNoTime } from '../components/PeriodoNoTime';
import { usePremios } from '../lib/premios';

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
  const [filtro, setFiltro] = useState({ categoria: '', campeonato: '', temporada: 'auto' });
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const [enviando, setEnviando] = useState<'' | 'foto' | 'papel'>('');
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const [recortar, setRecortar] = useState<File | null>(null);
  const { premios } = usePremios();
  const [antigas, setAntigas] = useState<TemporadaAntiga[]>([]);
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
  // temporada do painel: a atual sempre aparece para escolher; abre na mais recente que já tem jogo
  const anosComJogo = [...new Set(doTime.map((l) => l.jogo.data_hora.slice(0, 4)))].sort().reverse();
  const anoAtual = String(temporadaAtual());
  const anosStats = comTemporadaAtual(anosComJogo.map(Number), Number(anoAtual)).map(String);
  const tempEf = anosStats.includes(filtro.temporada) ? filtro.temporada : filtro.temporada === '' ? '' : (anosComJogo[0] ?? '');
  const temporadaVazia = tempEf === anoAtual && !anosComJogo.includes(anoAtual);
  const categoriasStats = [...new Set(doTime.map((l) => l.jogo.categoria))];
  const linhas = doTime.filter(({ jogo }) =>
    (!filtro.categoria || jogo.categoria === filtro.categoria) &&
    (!filtro.campeonato || jogo.campeonato_id === filtro.campeonato) &&
    (!tempEf || jogo.data_hora.startsWith(tempEf)));
  const idsDoJogador = new Set(vinculos.map((v) => v.time_id));
  const disc = disciplina(linhas, d.jogos.filter((g) => (timeSel ? g.time_id === timeSel : idsDoJogador.has(g.time_id)) &&
    (!filtro.categoria || g.categoria === filtro.categoria) && (!filtro.campeonato || g.campeonato_id === filtro.campeonato) &&
    (!tempEf || g.data_hora.startsWith(tempEf))), d.jogos, d.participacoes, jogador.id);
  const nomesG = [jogador.apelido, jogador.nome, jogador.nome.split(' ')[0]];
  const r = resumir(linhas, jogador.data_nascimento, nomesG);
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
          <h1 className="nome-atleta">{jogador.apelido || jogador.nome.split(' ')[0]}</h1>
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
        {([['resumo', 'Resumo'], ['jogos', 'Jogos'], ['estatisticas', 'Estatística'], ['trofeus', 'Títulos']] as const).map(([k, v]) => (
          <button key={k} role="tab" aria-selected={aba === k} className={'aba' + (aba === k ? ' ativa' : '')} onClick={() => setAba(k)}>{v}</button>
        ))}
      </div>

      {aba === 'resumo' && (
        <>
          {todas.length === 0 && editor && <PrimeirosPassos jogador={jogador} times={timesDoJogador.map((x) => x.t.nome)} onMudou={d.recarregar} />}
          <MomentoAtleta jogadorId={jogador.id} nascimento={jogador.data_nascimento} linhas={doTime} times={d.times} campeonatos={d.campeonatos}
            familia={!!d.papeis[jogador.id]} goleiro={ehGoleiro} escudoAdversario={(n) => escudoDoAdversario(d, n)} onNumeros={() => setAba('estatisticas')}
            depois={proximos[0] ? (
                    <Link to={`/jogo/${proximos[0].id}`} className={'cartao clicavel pilha' + classeDecisivo(proximos[0].fase)} style={{ gap: 10 }}>
                  <span className="selo">Próximo jogo</span>
                  <SeloDecisivo fase={proximos[0].fase} />
                  <SeloAgendado data={proximos[0].data_hora} />
                  <Confronto jogo={proximos[0]} time={d.times.find((t) => t.id === proximos[0].time_id)} escudoAdversario={escudoDoAdversario(d, proximos[0].adversario)} />
                  <AvisoSuspensao jogo={proximos[0]} d={d} so={jogador.id} />
                </Link>
            ) : editor && (
              <Link to="/lancar" className="sem-proximo">
                <Ic n="agenda" t={22} />
                <span className="cresce"><b>Nenhum jogo marcado</b><br /><span className="pn-rotulo">Agende o próximo e a torcida recebe o aviso</span></span>
                <span className="btn btn-primario btn-pequeno">Agendar</span>
              </Link>
            )} />
          {d.papeis[jogador.id] && <AtalhosPro jogadorId={jogador.id} responsavel={editor} />}
          {editor && (
            <section className="cartao pilha" style={{ gap: 10 }}>
              <div className="linha" style={{ gap: 12 }}>
                <Ic n="usuarios" t={24} />
                <div className="cresce" style={{ minWidth: 0 }}>
                  <b>Convide quem torce por {chamarDe(jogador)}</b>
                  <p className="muted small"><b>Família</b> vê tudo, inclusive fotos (1 convite por pessoa). <b>Amigos</b> veem o apelido, os jogos e os troféus (sem nome completo, idade nem local dos jogos); as fotos só se você ligar. Você aprova cada um.</p>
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

          {todas.length === 0 && !editor && (
            <div className="vazio">
              <div className="bola"><Ic n="bola" t={40} /></div>
              <h3>Nenhum jogo ainda</h3>
            </div>
          )}
          {editor && (todas.length > 0 || timesDoJogador.length === 0) && <ColocarEmTime jogador={jogador} d={d} onMudou={d.recarregar} />}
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
          {doTime.length > 0 && (
            <>
              <div className="chips" role="group" aria-label="Temporada" style={{ flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 4 }}>
                {anosStats.map((t) => <button key={t} className="chip" aria-pressed={tempEf === t} onClick={() => setFiltro({ ...filtro, temporada: t })} style={{ flexShrink: 0 }}>{t}</button>)}
                <button className="chip" aria-pressed={tempEf === ''} onClick={() => setFiltro({ ...filtro, temporada: '' })} style={{ flexShrink: 0 }}>Todas</button>
              </div>
              {!temporadaVazia && (categoriasStats.length > 1 || camps.length > 0) && (
                <div className="grade-2">
                  {categoriasStats.length > 1 && (
                    <select id="f-cat" aria-label="Categoria" value={filtro.categoria} onChange={(e) => setFiltro({ ...filtro, categoria: e.target.value })}>
                      <option value="">Todas as categorias</option>
                      {categoriasStats.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  )}
                  {camps.length > 0 && (
                    <select id="f-camp" aria-label="Campeonato" value={filtro.campeonato} onChange={(e) => setFiltro({ ...filtro, campeonato: e.target.value })}>
                      <option value="">Todos os campeonatos</option>
                      {camps.map((c) => <option key={c.id} value={c.id}>{c.nome} {c.temporada}</option>)}
                    </select>
                  )}
                </div>
              )}

              {temporadaVazia ? (
                <section className="cartao pilha" style={{ gap: 6, textAlign: 'center' }}>
                  <b>A temporada {anoAtual} está começando</b>
                  <span className="muted small">Os números aparecem aqui depois do primeiro jogo.</span>
                  {proximos[0] && <span className="small">Próximo jogo: <b>{dataCurta(proximos[0].data_hora)}</b> contra {proximos[0].adversario}</span>}
                </section>
              ) : r.jogos === 0 ? <p className="muted small" style={{ textAlign: 'center' }}>Nenhum jogo com esses filtros.</p> : (
                <PainelEstatisticas linhas={linhas} r={r} jogadorId={jogador.id} responsavel={editor}
                  temporada={tempEf ? Number(tempEf) : null} timeId={timeSel || null}
                  onTime={setTimeSel}
                  porTime={timeSel ? [] : timesDoJogador.flatMap(({ t }) => {
                    const rt = resumir(linhas.filter((l) => l.jogo.time_id === t.id), jogador.data_nascimento);
                    return rt.jogos > 0 ? [{ t, jogos: rt.jogos, gols: rt.gols, assistencias: rt.assistencias, aproveitamento: rt.aproveitamento }] : [];
                  }).sort((x, y) => y.jogos - x.jogos)} />
              )}

              {r.jogos > 0 && (
                <section className="cartao pilha">
                  <h3>Destaques</h3>
                  <ul className="lista-stats">
                    <li><span>Maior sequência marcando</span><b className="num">{r.maiorSequencia} jogo{r.maiorSequencia === 1 ? '' : 's'}</b></li>
                    {r.penaltisBatidos > 0 && <li><span>Pênaltis na disputa</span><b className="num">{r.penaltisBatidos} batido{r.penaltisBatidos === 1 ? '' : 's'} · {r.golsPenaltis} convertido{r.golsPenaltis === 1 ? '' : 's'} ({Math.round((r.golsPenaltis / r.penaltisBatidos) * 100)}%)</b></li>}
                    {r.acima.jogos > 0 && <li><span>Jogando acima da categoria ({r.acima.categorias.join(', ')})</span><b className="num">{r.acima.gols} gols em {r.acima.jogos}</b></li>}
                  </ul>
                </section>
              )}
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

            </>
          )}
          <Trajetoria linhas={doTime} times={d.times} antigas={timeSel ? [] : antigas} />
          {!timeSel && antigas.length > 0 && (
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
            <b>O técnico do time {v.time} convidou o atleta para o elenco.</b> Se você aprovar, o técnico poderá ver o nome e lançar as estatísticas do jogador <b>nos jogos deste time</b>. Ele verá a categoria (que indica a idade) e a foto de perfil, mas não os dados de outros times nem as outras fotos. O dia do aniversário só aparece se você ligar em Conta › Privacidade.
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

type DadosApp = ReturnType<typeof useDados>;

/** Times "só de adulto": todas as categorias conhecidas do time são adultas (Livre, Master, Veterano…). */
function soAdulto(cats: string[]) { return cats.length > 0 && cats.every((c) => (ADULTAS as readonly string[]).includes(c)); }

/**
 * Colocar o jogador num time, sem misturar com os times dos irmãos:
 * criar um time novo, entrar com o código do técnico ou usar (de propósito) um time da família.
 */
/** Conta nova: o caminho até o primeiro jogo, um passo por vez. Some depois do primeiro jogo. */
function PrimeirosPassos({ jogador, times, onMudou }: { jogador: { id: string; nome: string; apelido: string; data_nascimento: string }; times: string[]; onMudou: () => void }) {
  const apelido = jogador.apelido?.trim() || jogador.nome.split(' ')[0];
  const temTime = times.length > 0;
  const [codigo, setCodigo] = useState(false);
  if (codigo) return <EntrarComCodigo jogadores={[jogador]} onPronto={() => { setCodigo(false); onMudou(); }} onCancelar={() => setCodigo(false)} />;
  return (
    <section className="cartao pilha primeiros-passos" aria-label="Primeiros passos">
      <h3>Primeiros passos</h3>
      <ol className="passos-lista">
        <li className="feito"><span className="passo-num" aria-hidden="true"><Ic n="check" t={16} /></span><b>{apelido} já está no app</b></li>
        <li className={temTime ? 'feito' : 'atual'}>
          <span className="passo-num" aria-hidden="true">{temTime ? <Ic n="check" t={16} /> : 2}</span>
          <span>
            <b>{temTime ? `No time: ${times.join(', ')}` : 'Qual é o time?'}</b>
            {!temTime && <span className="muted small" style={{ display: 'block' }}>Diga o nome do time na hora de lançar. Se o técnico passou um código, use o botão abaixo.</span>}
          </span>
        </li>
        <li className="atual">
          <span className="passo-num" aria-hidden="true">3</span>
          <span>
            <b>Lance o primeiro jogo</b>
            <span className="muted small" style={{ display: 'block' }}>Depois da partida: placar, gols e assistências. Leva 1 minuto.</span>
          </span>
        </li>
      </ol>
      <Link className="btn btn-primario" to="/lancar" onClick={() => definirJogadorAtivo(jogador.id)}><Ic n="mais" /> Lançar o primeiro jogo</Link>
      {!temTime && <button type="button" className="btn btn-fantasma" onClick={() => setCodigo(true)}><Ic n="escudo" /> Tenho o código do técnico</button>}
    </section>
  );
}

function ColocarEmTime({ jogador, d, onMudou }: { jogador: { id: string; nome: string; apelido: string; data_nascimento: string }; d: DadosApp; onMudou: () => void }) {
  const nav = useNavigate();
  const [modo, setModo] = useState<null | 'codigo' | 'familia'>(null);
  const [f, setF] = useState({ time: '', posicao: '', numero: '', categoria: '' });
  const [periodo, setPeriodo] = useState({ inicio: '', fim: '' });
  const [confirmaAdulto, setConfirmaAdulto] = useState(false);
  const [catsDoTime, setCatsDoTime] = useState<Record<string, string[]>>({});
  const [erro, setErro] = useState<string | null>(null);
  const jaEsta = new Set(d.vinculos.filter((v) => v.jogador_id === jogador.id).map((v) => v.time_id));
  const familia = d.jogadores.filter((j) => j.id !== jogador.id && podeEditar(d, j.id));
  const apelido = (j: { nome: string; apelido: string }) => j.apelido?.trim() || j.nome.split(' ')[0];
  // times da família: os que eu criei e os times em que os irmãos jogam
  const timesFamilia = d.times.filter((t) => !jaEsta.has(t.id) && (t.dono_id === d.meuId
    || d.vinculos.some((v) => v.time_id === t.id && v.status === 'ativo' && familia.some((j) => j.id === v.jogador_id))));
  const idsFamilia = timesFamilia.map((t) => t.id).join();
  useEffect(() => {
    if (modo !== 'familia' || !idsFamilia) return;
    supabase.from('time_categorias').select('time_id, categoria').in('time_id', idsFamilia.split(',')).then(({ data }) => {
      const m: Record<string, string[]> = {};
      for (const r of (data ?? []) as { time_id: string; categoria: string }[]) (m[r.time_id] ??= []).push(r.categoria);
      setCatsDoTime(m);
    });
  }, [modo, idsFamilia]);
  const categoriasDe = (timeId: string) => [...new Set([
    ...(catsDoTime[timeId] ?? []),
    ...d.vinculos.filter((v) => v.time_id === timeId && v.categoria).map((v) => v.categoria!),
    ...d.jogos.filter((g) => g.time_id === timeId && g.categoria).map((g) => g.categoria),
  ])].sort();
  const quemEsta = (timeId: string) => familia.filter((j) => d.vinculos.some((v) => v.time_id === timeId && v.jogador_id === j.id && v.status === 'ativo'));
  const time = timesFamilia.find((t) => t.id === f.time);
  const menor = idadeEmAnos(jogador.data_nascimento) < 18;
  const precisaConfirmar = !!time && menor && soAdulto(categoriasDe(time.id));

  function fechar() { setModo(null); setErro(null); setF({ time: '', posicao: '', numero: '', categoria: '' }); setConfirmaAdulto(false); }
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!time) return;
    if (precisaConfirmar && !confirmaAdulto) return setErro('Confirme que ele joga neste time de adultos.');
    const { error } = await supabase.from('jogador_times').insert({
      jogador_id: jogador.id, time_id: time.id, posicao: f.posicao || null, numero_camisa: f.numero === '' ? null : Number(f.numero), categoria: f.categoria || null,
      inicio: periodo.inicio || null, fim: periodo.fim || null,
    });
    if (error) return setErro(mensagemDeErro(error));
    fechar();
    onMudou();
  }

  if (!modo)
    return (
      <section className="cartao pilha" style={{ gap: 8 }}>
        <p className="selo">Colocar {apelido(jogador)} num time</p>
        <button type="button" className="btn btn-fantasma" onClick={() => { definirJogadorAtivo(jogador.id); nav('/times/novo?voltar=' + encodeURIComponent(location.pathname)); }}>
          <Ic n="mais" /> Criar time novo
        </button>
        <button type="button" className="btn btn-fantasma" onClick={() => setModo('codigo')}>
          <Ic n="escudo" /> Tenho um código do time
        </button>
        {timesFamilia.length > 0 && (
          <button type="button" className="btn btn-fantasma" onClick={() => setModo('familia')}>
            <Ic n="usuarios" /> Usar um time da família
          </button>
        )}
      </section>
    );

  if (modo === 'codigo')
    return (
      <EntrarComCodigo jogadores={[jogador]} onPronto={() => { fechar(); onMudou(); }} onCancelar={fechar} />
    );

  return (
    <form className="cartao pilha" onSubmit={salvar}>
      <h3>Usar um time da família</h3>
      <p className="muted small">Escolha só se {apelido(jogador)} joga mesmo neste time. Os jogos dele e os dos irmãos continuam separados.</p>
      <div className="pilha" style={{ gap: 6 }} role="radiogroup" aria-label="Time da família">
        {timesFamilia.map((t) => {
          const quem = quemEsta(t.id), cats = categoriasDe(t.id);
          const deTecnico = t.dono_id !== d.meuId;
          return (
            <label key={t.id} className={`time-familia${f.time === t.id ? ' marcado' : ''}${deTecnico ? ' desativado' : ''}`}>
              <input type="radio" name="time-familia" value={t.id} disabled={deTecnico} checked={f.time === t.id}
                onChange={() => { setF({ time: t.id, posicao: '', numero: '', categoria: '' }); setConfirmaAdulto(false); setErro(null); }} />
              <Escudo nome={t.nome} url={t.escudo_url} cor={t.cor ?? '#E8000B'} tamanho={36} />
              <span className="cresce" style={{ minWidth: 0 }}>
                <b>{t.nome}</b>
                <span className="muted small" style={{ display: 'block' }}>
                  {t.modalidade[0].toUpperCase() + t.modalidade.slice(1)} · {cats.length ? cats.join(', ') : 'categoria não informada'}
                </span>
                <span className="small" style={{ display: 'block' }}>
                  {quem.length ? <>Já está nele: <b>{quem.map(apelido).join(', ')}</b></> : 'Nenhum jogador da família ainda'}
                </span>
                {deTecnico && <span className="muted small" style={{ display: 'block' }}>Time de técnico: entre com o código que ele passar.</span>}
              </span>
            </label>
          );
        })}
      </div>
      {precisaConfirmar && (
        <div className="aviso small pilha" style={{ gap: 6 }}>
          <span>⚠️ <b>{time!.nome}</b> só tem categorias de adultos ({categoriasDe(time!.id).join(', ')}) e {apelido(jogador)} tem menos de 18 anos.</span>
          <label className="aceite"><input type="checkbox" checked={confirmaAdulto} onChange={(e) => setConfirmaAdulto(e.target.checked)} /><span>Confirmo que {apelido(jogador)} joga neste time</span></label>
        </div>
      )}
      {time && (
        <div className="grade-2">
          <select id="ct-pos" value={f.posicao} onChange={(e) => setF({ ...f, posicao: e.target.value })} aria-label="Posição">
            <option value="">Posição</option>
            {POSICOES[time.modalidade].map((p) => <option key={p}>{p}</option>)}
          </select>
          <input id="ct-num" type="number" inputMode="numeric" min={0} max={99} placeholder="Camisa" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} aria-label="Número da camisa" />
        </div>
      )}
      {time && (
        <select id="ct-cat" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} aria-label="Categoria neste time">
          <option value="">Categoria: automática (pelo ano do jogo)</option>
          {categoriasDaCarreira(jogador.data_nascimento).map((c) => <option key={c} value={c}>Categoria: {c}</option>)}
        </select>
      )}
      {time && <PeriodoNoTime inicio={periodo.inicio} fim={periodo.fim} onChange={setPeriodo} />}
      <Erro msg={erro} />
      <button className="btn btn-primario" disabled={!time || (precisaConfirmar && !confirmaAdulto)}>Salvar</button>
      <button type="button" className="link" onClick={fechar}>Cancelar</button>
    </form>
  );
}

/** Modo Pro: atalhos para a família. Sem Pro, só o responsável vê o convite calmo para conhecer os planos. */
function AtalhosPro({ jogadorId, responsavel }: { jogadorId: string; responsavel: boolean }) {
  const pro = useFamiliaPro(jogadorId);
  if (pro === null || (!pro && !responsavel)) return null;
  const para = (rota: string) => (pro ? `/jogador/${jogadorId}/${rota}` : '/planos');
  return (
    <section className="pilha" style={{ gap: 8 }}>
      <div className="pn-topo"><b>Modo Pro</b><span className="selo-pro">PRO</span></div>
      <div className="atalhos-pro">
        <Link to={para('card')} className="atalho-pro dourado">
          <Ic n="estrela" t={26} /><b>Card do craque</b><small>Pôster da temporada</small>
        </Link>
        {responsavel && (
          <Link to={para('temporada')} className="atalho-pro dourado">
            <Ic n="trofeu" t={26} /><b>Minha temporada</b><small>O ano em números e a arte</small>
          </Link>
        )}
        <Link to={para('diario')} className="atalho-pro">
          <Ic n="documento" t={26} /><b>Diário</b><small>Como foi cada jogo</small>
        </Link>
        {responsavel && (
          <Link to={pro ? '/conta' : '/planos'} className="atalho-pro">
            <Ic n="usuarios" t={26} /><b>Família e torcida</b><small>Quem acompanha</small>
          </Link>
        )}
      </div>
    </section>
  );
}
