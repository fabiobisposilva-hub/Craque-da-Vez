import { Ic } from '../components/Icone';
import { useEffect, useState } from 'react';
import { CompartilharArte } from '../components/CompartilharArte';
import { gerarArteCampeao, type Colocacao } from '../lib/artes';
import { linksDasFotos } from '../lib/imagens';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { usePremios } from '../lib/premios';
import { Erro, Escudo, Topo } from '../components/Comuns';
import { LinhaJogo } from '../components/LinhaJogo';
import { buscarSeFaltar, cuidoDoTime, souDonoDoTime, escudoDoAdversario, podeEditar, useDados } from '../lib/dados';
import { golsDoJogador } from '../lib/estatisticas';
import { chamarDe, contaNasEstatisticas, FASES, iconeDoPremio, nomePremio, PREMIOS_ESCOLHA, SITUACOES, type TipoPremio } from '../lib/tipos';

/** Um campeonato: resumo e só os jogos dele (como um filtro). */
export function CampeonatoDetalhe() {
  const { id } = useParams();
  const d = useDados();
  const { premios, recarregar } = usePremios();
  const [novo, setNovo] = useState<{ jogador: string; tipos: TipoPremio[]; descricao: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const nav = useNavigate();
  const [excluindo, setExcluindo] = useState(false);
  const [apagando, setApagando] = useState(false);
  // foto do troféu deste campeonato (se a família guardou), para sugerir na arte
  const [fotosTrofeu, setFotosTrofeu] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!id) return;
    supabase.from('trofeu_fotos').select('jogador_id, caminho').eq('chave', 'camp:' + id).then(async ({ data }) => {
      const lista = (data as { jogador_id: string; caminho: string }[]) ?? [];
      if (!lista.length) return;
      const links = await linksDasFotos(lista.map((f) => f.caminho));
      setFotosTrofeu(Object.fromEntries(lista.map((f) => [f.jogador_id, links[f.caminho]])));
    });
  }, [id]);
  if (d.carregando) return <main className="tela" aria-busy="true" />;
  const c = d.campeonatos.find((x) => x.id === id);
  if (!c && buscarSeFaltar(id)) return <main className="tela" aria-busy="true" />;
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

  // Números de cada atleta que você acompanha neste campeonato
  const nums = new Map<string, { gols: number; assist: number; jogos: number; craque: number }>();
  for (const g of conta) for (const p of d.participacoes.filter((x) => x.jogo_id === g.id)) {
    const n = nums.get(p.jogador_id) ?? { gols: 0, assist: 0, jogos: 0, craque: 0 };
    n.gols += golsDoJogador(g, p); n.assist += p.assistencias; n.jogos++; if (p.craque_do_jogo) n.craque++;
    nums.set(p.jogador_id, n);
  }
  // Campeonato lançado só com a colocação (sem jogos): entram os seus atletas do time, para a arte e os prêmios
  if (!jogos.length) for (const v of d.vinculos.filter((x) => x.time_id === c.time_id && x.status === 'ativo' && podeEditar(d, x.jogador_id)))
    if (!nums.has(v.jogador_id)) nums.set(v.jogador_id, { gols: 0, assist: 0, jogos: 0, craque: 0 });
  const meus = [...nums].map(([jid, n]) => ({ j: d.jogadores.find((x) => x.id === jid), ...n })).filter((x) => x.j).sort((a, b) => b.gols - a.gols || b.assist - a.assist);
  const premiosDaqui = premios.filter((p) => p.campeonato_id === c.id);
  const doTecnico = time?.tipo === 'tecnico';
  const souTecnico = cuidoDoTime(d, time);
  const podeExcluirCamp = doTecnico ? souDonoDoTime(d, time)
    : time?.dono_id === d.meuId || d.vinculos.some((x) => x.time_id === c.time_id && x.status === 'ativo' && podeEditar(d, x.jogador_id));
  // Time do técnico: só ele registra prêmios (para o elenco); time da família: os responsáveis
  const editaveis = d.jogadores.filter((j) => (doTecnico ? souTecnico : podeEditar(d, j.id)) && (nums.has(j.id) || d.vinculos.some((v) => v.jogador_id === j.id && v.time_id === c.time_id)));

  async function darPremio() {
    if (!novo?.jogador || !novo.tipos.length) return setErro('Escolha o atleta e pelo menos um prêmio.');
    if (novo.tipos.includes('outro') && !novo.descricao.trim()) return setErro('Escreva o nome do prêmio.');
    setErro(null);
    // pode marcar vários de uma vez (ex.: artilheiro e melhor do campeonato); os que já existem são pulados
    const ja = new Set(premios.filter((p) => p.campeonato_id === c!.id && p.jogador_id === novo.jogador && p.tipo !== 'outro').map((p) => p.tipo));
    const novos = novo.tipos.filter((t) => t === 'outro' || !ja.has(t));
    if (!novos.length) return setErro('Esses prêmios já foram registrados.');
    const { error } = await supabase.from('premios').insert(novos.map((tipo) => ({
      jogador_id: novo.jogador, campeonato_id: c!.id, tipo,
      descricao: tipo === 'outro' ? novo.descricao.trim() : null,
      gols: tipo === 'artilheiro' ? nums.get(novo.jogador)?.gols ?? null : null,
    })));
    if (error) return setErro(/duplicate|unique/i.test(error.message) ? 'Algum desses prêmios já foi registrado.' : mensagemDeErro(error));
    setNovo(null);
    recarregar();
  }
  async function tirarPremio(pid: string) {
    if (!confirm('Tirar este prêmio da Sala de troféus?')) return;
    await supabase.from('premios').delete().eq('id', pid);
    recarregar();
  }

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

      {meus.length > 0 && (
        <section className="cartao pilha" style={{ gap: 6 }}>
          <h3>{meus.length === 1 ? `${chamarDe(meus[0].j!)} no campeonato` : 'Seus atletas no campeonato'}</h3>
          {meus.map(({ j, gols, assist, jogos }) => (
            <p key={j!.id} className="linha small" style={{ gap: 10 }}>
              <span className="cresce">{meus.length > 1 && <b>{chamarDe(j!)} · </b>}{jogos} jogo{jogos === 1 ? '' : 's'}</span>
              <b className="num">{gols} gol{gols === 1 ? '' : 's'}</b>
              <b className="num">{assist} assist.</b>
            </p>
          ))}
          {(c.situacao === 'campeao' || c.situacao === 'vice' || c.situacao === 'terceiro') && meus.filter(({ j }) => podeEditar(d, j!.id)).map(({ j, gols, jogos, craque }) => (
            <CompartilharArte key={'arte-' + j!.id} rotulo={<><Ic n="compartilhar" t={18} /> Compartilhar arte {meus.length > 1 ? `do ${chamarDe(j!)}` : `do ${c.situacao === 'campeao' ? 'título' : c.situacao === 'vice' ? 'vice' : '3º lugar'}`}</>}
              classe="btn btn-primario" nomeArquivo={`craque-da-vez-${c.nome}.jpg`} fotoSugerida={fotosTrofeu[j!.id] ?? null}
              montar={async (foto) => ({
                imagem: await gerarArteCampeao({ foto, apelido: chamarDe(j!), time: time?.nome ?? '', categoria: c.categoria, campeonato: c.nome, temporada: c.temporada,
                  colocacao: c.situacao as Colocacao, jogos, gols, craque }),
                texto: `${c.situacao === 'campeao' ? 'Campeão' : c.situacao === 'vice' ? 'Vice-campeão' : '3º lugar'} da ${c.nome} ${c.temporada}! 🏆 #CraqueDaVez`,
              })}
              recortar={async (recorte) => ({
                imagem: await (await import('../lib/arteCampeao')).gerarArteCampeaoRecorte({ recorte, apelido: chamarDe(j!), time: time?.nome ?? '', categoria: c.categoria,
                  campeonato: c.nome, temporada: c.temporada, colocacao: c.situacao as Colocacao, escudoTime: time?.escudo_url, corTime: time?.cor }),
                texto: `${c.situacao === 'campeao' ? 'Campeão' : c.situacao === 'vice' ? 'Vice-campeão' : '3º lugar'} da ${c.nome} ${c.temporada}! 🏆 #CraqueDaVez`,
              })} />
          ))}
          <p className="muted small">São os números lançados para ele nos jogos deste campeonato. Quem foi o artilheiro do campeonato todo só a organização sabe: se ele ganhar, registre o prêmio abaixo.</p>
        </section>
      )}

      <section className="cartao pilha" style={{ gap: 8 }}>
        <h3>Prêmios individuais</h3>
        {premiosDaqui.length === 0 && (
          <p className="muted small">
            {c.situacao === 'andamento'
              ? 'Quando o campeonato acabar, registre aqui se o atleta ganhou algum prêmio (melhor do campeonato, melhor goleiro, destaque, artilheiro, revelação). Ele vai para a Sala de troféus.'
              : 'Nenhum prêmio registrado. Ganhou algum prêmio? Registre aqui e ele vai para a Sala de troféus.'}
          </p>
        )}
        {premiosDaqui.map((p) => {
          const j = d.jogadores.find((x) => x.id === p.jogador_id);
          return (
            <div key={p.id} className="linha" style={{ gap: 10 }}>
              <span className="premio-icone"><Ic n={iconeDoPremio(p.tipo)} t={22} /></span>
              <div className="cresce" style={{ minWidth: 0 }}>
                <b>{nomePremio(p)}</b>
                <p className="muted small">{j ? chamarDe(j) : ''}{p.tipo === 'artilheiro' && p.gols != null ? ` · ${p.gols} gol${p.gols === 1 ? '' : 's'}` : ''}</p>
              </div>
              {(doTecnico ? souTecnico : podeEditar(d, p.jogador_id)) && <button className="btn-icone" aria-label="Tirar prêmio" onClick={() => tirarPremio(p.id)}><Ic n="lixeira" t={18} /></button>}
            </div>
          );
        })}
        {editaveis.length > 0 && (novo ? (
          <div className="pilha" style={{ gap: 8 }}>
            {editaveis.length > 1 && (
              <div className="chips">
                {editaveis.map((j) => <button key={j.id} type="button" className="chip" aria-pressed={novo.jogador === j.id} onClick={() => setNovo({ ...novo, jogador: j.id })}>{chamarDe(j)}</button>)}
              </div>
            )}
            <div className="chips">
              {PREMIOS_ESCOLHA.map(([k, nome]) => <button key={k} type="button" className="chip" aria-pressed={novo.tipos.includes(k)} onClick={() => setNovo({ ...novo, tipos: novo.tipos.includes(k) ? novo.tipos.filter((x) => x !== k) : [...novo.tipos, k] })}><Ic n={iconeDoPremio(k)} t={14} /> {nome}</button>)}
            </div>
            <p className="muted small">Pode marcar mais de um prêmio.</p>
            {novo.tipos.includes('outro') && (
              <input placeholder="Nome do prêmio" value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} aria-label="Nome do prêmio" />
            )}
            <Erro msg={erro} />
            <div className="grade-2">
              <button type="button" className="btn btn-fantasma" onClick={() => { setNovo(null); setErro(null); }}>Cancelar</button>
              <button type="button" className="btn btn-primario" onClick={darPremio}>{novo.tipos.length > 1 ? `Salvar ${novo.tipos.length} prêmios` : 'Salvar prêmio'}</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-fantasma" onClick={() => setNovo({ jogador: editaveis.length === 1 ? editaveis[0].id : '', tipos: [], descricao: '' })}>+ Registrar prêmio</button>
        ))}
      </section>

      {proximos.length > 0 && (
        <section className="pilha" style={{ gap: 8 }}>
          <span className="selo selo-fase">Próximos jogos</span>
          {proximos.map((g) => <LinhaJogo key={g.id} jogo={g} time={time} escudoAdversario={escudoDoAdversario(d, g.adversario)} extra={<span className="small muted">agendado</span>} />)}
        </section>
      )}

      {porFase.map(({ f, lista }) => (
        <section key={f || 'sem'} className="pilha" style={{ gap: 8 }}>
          <span className="selo selo-fase">{nomeFase(f)}</span>
          {lista.map((g) => <LinhaJogo key={g.id} jogo={g} time={time} escudoAdversario={escudoDoAdversario(d, g.adversario)} sub={g.categoria} />)}
        </section>
      ))}
      {jogos.length === 0 && <p className="muted small" style={{ textAlign: 'center' }}>Nenhum jogo lançado neste campeonato ainda.</p>}

      <Link to={`/times/${c.time_id}`} className="btn btn-fantasma">Ver todos os jogos do time</Link>

      {podeExcluirCamp && (excluindo ? (
        <section className="aviso pilha" aria-label="Excluir campeonato">
          <b style={{ color: 'var(--text)' }}>Excluir “{c.nome} {c.temporada}”?</b>
          <span>
            {jogos.length
              ? <>{jogos.length} jogo{jogos.length === 1 ? ' usa' : 's usam'} este campeonato. {jogos.length === 1 ? 'Ele continua' : 'Eles continuam'} no app como amistoso{jogos.length === 1 ? '' : 's'}, com placar e gols.</>
              : <>Nenhum jogo usa este campeonato.</>}
            {premiosDaqui.length > 0 && <> {premiosDaqui.length} prêmio{premiosDaqui.length === 1 ? ' individual' : 's individuais'} deste campeonato ({premiosDaqui.map((x) => nomePremio(x)).join(', ')}) {premiosDaqui.length === 1 ? 'será apagado' : 'serão apagados'}.</>}
            {['campeao', 'vice', 'terceiro'].includes(c.situacao) && <> A colocação ({SITUACOES[c.situacao]}) sai da Sala das vitórias.</>}
            {' '}Não dá para desfazer.
          </span>
          <div className="grade-2">
            <button type="button" className="btn btn-primario btn-pequeno" style={{ width: '100%' }} disabled={apagando} onClick={async () => {
              setApagando(true); setErro(null);
              const { error } = await supabase.rpc('excluir_campeonato', { p_id: c.id });
              setApagando(false);
              if (error) return setErro(mensagemDeErro(error));
              await d.recarregar();
              nav(`/times/${c.time_id}`, { replace: true });
            }}>{apagando ? 'Excluindo…' : 'Sim, excluir'}</button>
            <button type="button" className="btn btn-fantasma btn-pequeno" style={{ width: '100%' }} onClick={() => setExcluindo(false)}>Cancelar</button>
          </div>
        </section>
      ) : (
        <button type="button" className="link small" style={{ alignSelf: 'center' }} onClick={() => setExcluindo(true)}>Excluir este campeonato</button>
      ))}
    </main>
  );
}
