import { Ic } from './Icone';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dataCurta, Erro } from './Comuns';
import { enviarFotoTrofeu, linksDasFotos } from '../lib/imagens';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { golsDoJogador, type Linha } from '../lib/estatisticas';
import { CompartilharArte } from './CompartilharArte';
import { Medalhas } from './Medalhas';
import { EditorFotosTitulo, estiloAjuste, lerAjuste, type ResultadoFotos } from './FotosTitulo';
import { temporadaAtual } from '../lib/categorias';
import { gerarArteCampeao, type Colocacao } from '../lib/artes';
import { iconeDoPremio, nomePremio, type Campeonato, type Premio, type TemporadaAntiga } from '../lib/tipos';

type Foto = { chave: string; caminho: string; ajuste?: unknown };

/** Aba "Sala de troféus" do atleta: números, títulos/vices por ano, títulos do time e prêmios individuais. */
export function SalaDoAtleta({ jogadorId, apelido, campeonatos, premios, linhas, antigas, nomeDoTime, podeEditar, timeDe }: {
  jogadorId: string; apelido: string; campeonatos: Campeonato[]; premios: Premio[]; linhas: Linha[]; antigas: TemporadaAntiga[];
  nomeDoTime: (id: string) => string | undefined; podeEditar: boolean;
  /** escudo e cor do time, para a arte com recorte */
  timeDe?: (id: string) => { escudo_url: string | null; cor: string | null } | undefined;
}) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [aberta, setAberta] = useState<string | null>(null);
  const [verCraque, setVerCraque] = useState(false);
  const [editando, setEditando] = useState<Campeonato | null>(null);
  const [verFundo, setVerFundo] = useState(false);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function carregar() {
    const { data } = await supabase.from('trofeu_fotos').select('chave, caminho, ajuste').eq('jogador_id', jogadorId);
    const lista = (data as Foto[]) ?? [];
    setFotos(lista);
    setLinks(await linksDasFotos(lista.map((f) => f.caminho)));
  }
  useEffect(() => { carregar(); }, [jogadorId]);

  async function porFoto(chave: string, arq: File) {
    setEnviando(chave); setErro(null);
    try {
      const caminho = await enviarFotoTrofeu(jogadorId, arq);
      const { error } = await supabase.from('trofeu_fotos').upsert({ jogador_id: jogadorId, chave, caminho, enviado_em: new Date().toISOString() });
      if (error) throw error;
      await carregar();
    } catch (e) { setErro(mensagemDeErro(e)); } finally { setEnviando(null); }
  }
  async function salvarFotosTitulo(c: Campeonato, r: ResultadoFotos) {
    setErro(null);
    // se a foto antiga do atleta era do time, ela passa a ser o fundo (sem enviar de novo)
    if (r.atletaVaiParaFundo) {
      const f = fotos.find((x) => x.chave === 'camp:' + c.id);
      if (f && !r.fundo.arquivo) {
        await supabase.from('trofeu_fotos').delete().match({ jogador_id: jogadorId, chave: 'fundo:' + c.id });
        const { error } = await supabase.from('trofeu_fotos').update({ chave: 'fundo:' + c.id, ajuste: r.fundo.ajuste }).match({ jogador_id: jogadorId, chave: 'camp:' + c.id });
        if (error) throw new Error(mensagemDeErro(error));
        await carregar();
        r = { ...r, fundo: { ajuste: r.fundo.ajuste } };
      }
    }
    for (const [lado, chave] of [['fundo', 'fundo:' + c.id], ['atleta', 'camp:' + c.id]] as const) {
        const o = r[lado];
        if (o.tirar) { await supabase.from('trofeu_fotos').delete().match({ jogador_id: jogadorId, chave }); continue; }
        const existe = (await supabase.from('trofeu_fotos').select('chave').match({ jogador_id: jogadorId, chave })).data?.length;
        if (o.arquivo) {
          const caminho = await enviarFotoTrofeu(jogadorId, o.arquivo);
          const { error } = await supabase.from('trofeu_fotos').upsert({ jogador_id: jogadorId, chave, caminho, ajuste: o.ajuste, enviado_em: new Date().toISOString() });
          if (error) throw new Error(mensagemDeErro(error));
        } else if (existe) {
          const { error } = await supabase.from('trofeu_fotos').update({ ajuste: o.ajuste }).match({ jogador_id: jogadorId, chave });
          if (error) throw new Error(mensagemDeErro(error));
        }
      }
    setEditando(null);
    await carregar();
  }
  async function tirarFoto(chave: string) {
    if (!confirm('Tirar a foto deste troféu?')) return;
    await supabase.from('trofeu_fotos').delete().match({ jogador_id: jogadorId, chave });
    setAberta(null);
    carregar();
  }

  const ordem = { campeao: 0, vice: 1, terceiro: 2 } as Record<string, number>;
  const titulos = campeonatos.filter((c) => c.situacao in ordem)
    .sort((a, b) => b.temporada - a.temporada || ordem[a.situacao] - ordem[b.situacao]);
  const craques = linhas.filter((l) => l.part.craque_do_jogo).sort((a, b) => b.jogo.data_hora.localeCompare(a.jogo.data_hora));
  const nTit = titulos.filter((c) => c.situacao === 'campeao').length + antigas.reduce((s, a) => s + a.titulos, 0);
  const nVice = titulos.filter((c) => c.situacao === 'vice').length + antigas.reduce((s, a) => s + a.vices, 0);
  const nPremios = premios.length + craques.length;


  const miniatura = (chave: string) => {
    const f = fotos.find((x) => x.chave === chave);
    if (f && links[f.caminho]) return (
      <button type="button" className="trofeu-mini" onClick={() => setAberta(chave)}><img src={links[f.caminho]} alt="" loading="lazy" /> ver foto</button>
    );
    if (!podeEditar) return null;
    return (
      <label className="trofeu-mini" style={{ cursor: 'pointer' }}>
        <span className="trofeu-mini-mais">{enviando === chave ? '…' : '+'}</span> pôr foto
        <input type="file" accept="image/*" hidden onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; if (a) porFoto(chave, a); }} />
      </label>
    );
  };

  const nTerc = titulos.filter((c) => c.situacao === 'terceiro').length;
  const anosMedalhas = [...new Set([temporadaAtual(), ...linhas.map((l) => Number(l.jogo.data_hora.slice(0, 4)))])].sort((x, y) => y - x);
  const tacas: ('ouro' | 'prata' | 'bronze')[] = [
    ...Array<'ouro'>(Math.min(nTit, 4)).fill('ouro'), ...Array<'prata'>(Math.min(nVice, 2)).fill('prata'), ...Array<'bronze'>(Math.min(nTerc, 2)).fill('bronze'),
  ];
  const fotoDe = (chave: string) => { const f = fotos.find((x) => x.chave === chave); return f ? links[f.caminho] : undefined; };
  const ajusteDe = (chave: string) => lerAjuste(fotos.find((x) => x.chave === chave)?.ajuste);
  const rotulo = (s: string) => (s === 'campeao' ? 'Campeão' : s === 'vice' ? 'Vice' : '3º lugar');

  return (
    <>
      <section className="estante">
        <h2>Sala das vitórias</h2>
        <div className="estante-tacas" aria-hidden="true">
          {tacas.length ? tacas.map((m, i) => <Taca key={i} metal={m} grande={i === 0 && m === 'ouro'} />) : <Taca metal="vazia" />}
        </div>
        <div className="estante-prat" />
        <div className="estante-cont">
          <div className="ouro"><b>{nTit}</b><span>título{nTit === 1 ? '' : 's'}</span></div>
          <div className="prata"><b>{nVice}</b><span>vice{nVice === 1 ? '' : 's'}</span></div>
          {nTerc > 0 && <div className="bronze"><b>{nTerc}</b><span>3º lugar</span></div>}
          <div><b>{nPremios}{craques.length && !premios.length ? '×' : ''}</b><span>{premios.length ? 'prêmios' : 'craque'}</span></div>
        </div>
      </section>

      {titulos.length ? (
        <div className="vit-grade">
          {titulos.map((c) => {
            const foto = fotoDe('camp:' + c.id);
            const fundo = fotoDe('fundo:' + c.id);
            const t = timeDe?.(c.time_id);
            return (
              <div key={c.id} className={'vit vit-' + c.situacao + (foto ? ' vit-com-mini' : '')}>
                {fundo ? <div className="vit-fundo"><img src={fundo} alt="" loading="lazy" style={estiloAjuste(ajusteDe('fundo:' + c.id))} /></div> : (
                  <div className="vit-fundo vit-sem-foto" style={{ ['--cor' as string]: t?.cor ?? '#1f3f6b' }}>
                    {t?.escudo_url && !foto && <img src={t.escudo_url} alt="" loading="lazy" />}
                  </div>
                )}
                {foto && (
                  <button type="button" className="vit-mini" aria-label="Ver a foto do atleta" onClick={() => { setVerFundo(false); setAberta('camp:' + c.id); }}>
                    <img src={foto} alt="" loading="lazy" style={estiloAjuste(ajusteDe('camp:' + c.id))} />
                    <span aria-hidden="true">⤢</span>
                  </button>
                )}
                <div className="vit-texto">
                  <span className="vit-tag"><Ic n={c.situacao === 'campeao' ? 'trofeu' : 'medalha'} t={13} /> {rotulo(c.situacao).toUpperCase()} · {c.temporada}</span>
                  <Link to={`/campeonato/${c.id}`} className="vit-nome">{c.nome}</Link>
                  <small>{nomeDoTime(c.time_id)}{c.categoria ? ` · ${c.categoria}` : ''}</small>
                  <div className="vit-acoes">
                    {podeEditar && (
                      <button type="button" className="trofeu-mini" onClick={() => setEditando(c)}>
                        <Ic n={foto || fundo ? 'editar' : 'camera'} t={14} /> {foto || fundo ? 'Ajustar fotos' : 'Pôr fotos'}
                      </button>
                    )}
                    <CompartilharArte rotulo={<><Ic n="compartilhar" t={14} /> Arte</>} classe="trofeu-mini" nomeArquivo={`craque-da-vez-${c.nome}.jpg`}
                      fotoSugerida={foto ?? null}
                      montar={async (fotoArte) => {
                        const ls = linhas.filter((l) => l.jogo.campeonato_id === c.id);
                        const titulo = c.situacao === 'campeao' ? 'Campeão' : c.situacao === 'vice' ? 'Vice-campeão' : '3º lugar';
                        return {
                          imagem: await gerarArteCampeao({ foto: fotoArte, apelido, time: nomeDoTime(c.time_id) ?? '', categoria: c.categoria, campeonato: c.nome, temporada: c.temporada,
                            colocacao: c.situacao as Colocacao, jogos: ls.length, gols: ls.reduce((s2, l) => s2 + golsDoJogador(l.jogo, l.part), 0), craque: ls.filter((l) => l.part.craque_do_jogo).length }),
                          texto: `${titulo} da ${c.nome} ${c.temporada}! 🏆 #CraqueDaVez`,
                        };
                      }}
                      recortar={async (recorte) => {
                        const titulo = c.situacao === 'campeao' ? 'Campeão' : c.situacao === 'vice' ? 'Vice-campeão' : '3º lugar';
                        return {
                          imagem: await (await import('../lib/arteCampeao')).gerarArteCampeaoRecorte({ recorte, apelido, time: nomeDoTime(c.time_id) ?? '', categoria: c.categoria,
                            campeonato: c.nome, temporada: c.temporada, colocacao: c.situacao as Colocacao, escudoTime: t?.escudo_url, corTime: t?.cor }),
                          texto: `${titulo} da ${c.nome} ${c.temporada}! 🏆 #CraqueDaVez`,
                        };
                      }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : <p className="muted small" style={{ textAlign: 'center' }}>Quando um campeonato terminar com título, marque “Campeão” na tela do campeonato e o troféu entra na estante.</p>}

      {craques.length > 0 && (
        <button type="button" className="pn-caixa vit-craque" onClick={() => setVerCraque(!verCraque)}>
          <b className="pn-grande">{craques.length}×</b>
          <span className="cresce"><b>Craque da partida</b><br /><span className="pn-rotulo">Último: {craques[0].jogo.gols_pro} × {craques[0].jogo.gols_contra} {craques[0].jogo.adversario}</span></span>
          <span className="pn-rotulo">{verCraque ? 'fechar' : 'ver ›'}</span>
        </button>
      )}
      {verCraque && craques.map((l) => (
        <Link key={l.jogo.id} to={`/jogo/${l.jogo.id}`} className="muted small premio-jogo">{dataCurta(l.jogo.data_hora)} · {l.jogo.gols_pro}×{l.jogo.gols_contra} {l.jogo.adversario}</Link>
      ))}

      {premios.length > 0 && (
        <section className="pn-caixa pilha" style={{ gap: 4 }}>
          <span className="pn-rotulo">Prêmios individuais</span>
          {premios.map((p) => {
            const c = campeonatos.find((x) => x.id === p.campeonato_id);
            return (
              <div key={p.id} className="premio-linha">
                <span className="premio-icone"><Ic n={iconeDoPremio(p.tipo)} t={22} /></span>
                <span className="cresce"><b>{nomePremio(p)}</b><small className="muted"> · {c ? `${c.nome} ${c.temporada}` : ''}{p.tipo === 'artilheiro' && p.gols != null ? ` · ${p.gols} gols` : ''}</small></span>
                {miniatura('premio:' + p.id)}
              </div>
            );
          })}
        </section>
      )}

      <Medalhas jogadorId={jogadorId} anos={anosMedalhas} responsavel={podeEditar} />
      {editando && (
        <EditorFotosTitulo titulo={editando.nome} sub={`${rotulo(editando.situacao)} · ${editando.temporada}`}
          fundo={{ link: fotoDe('fundo:' + editando.id), ajuste: ajusteDe('fundo:' + editando.id) }}
          atleta={{ link: fotoDe('camp:' + editando.id), ajuste: ajusteDe('camp:' + editando.id) }}
          onSalvar={(r) => salvarFotosTitulo(editando, r)} onFechar={() => setEditando(null)} />
      )}
      <Erro msg={erro} />

      {aberta && (() => {
        const f = fotos.find((x) => x.chave === aberta);
        const titulo = aberta.startsWith('camp:') ? campeonatos.find((c) => 'camp:' + c.id === aberta) : undefined;
        const fundo = titulo ? fotoDe('fundo:' + titulo.id) : undefined;
        const mostrar = verFundo && fundo ? fundo : f && links[f.caminho];
        return mostrar ? (
          <div className="ajustar-foto" role="dialog" aria-modal="true" onClick={() => setAberta(null)}>
            <div className="pilha" style={{ alignItems: 'center', gap: 10, width: '100%', maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <img src={mostrar} alt="Foto da conquista" className="vit-grande" />
              {titulo && (
                <div style={{ textAlign: 'center' }}>
                  <b className="vit-grande-nome">{apelido} · {rotulo(titulo.situacao)}</b>
                  <small className="muted">{titulo.nome} {titulo.temporada} · {nomeDoTime(titulo.time_id)}</small>
                </div>
              )}
              <div className="grade-2" style={{ width: '100%' }}>
                {titulo
                  ? (fundo ? <button className="btn btn-fantasma" onClick={() => setVerFundo(!verFundo)}><Ic n="imagem" t={16} /> {verFundo ? 'Foto do atleta' : 'Foto do time'}</button> : <span />)
                  : podeEditar ? <button className="btn btn-fantasma" onClick={() => tirarFoto(aberta)}><Ic n="lixeira" t={16} /> Tirar foto</button> : <span />}
                <button className="btn btn-primario" onClick={() => setAberta(null)}>Fechar</button>
              </div>
              <small className="muted">Toque fora para fechar</small>
            </div>
          </div>
        ) : null;
      })()}
    </>
  );
}

/** Taça desenhada para a estante. */
function Taca({ metal, grande }: { metal: 'ouro' | 'prata' | 'bronze' | 'vazia'; grande?: boolean }) {
  const cor = { ouro: '#e3bb54', prata: '#b9c3d0', bronze: '#c08457', vazia: 'rgba(255,255,255,0.15)' }[metal];
  const w = grande ? 50 : 38;
  return (
    <svg viewBox="0 0 40 48" width={w} height={(w * 48) / 40} style={{ color: cor }} className="taca">
      <path d="M10 4h20v12c0 7-4.5 12-10 12S10 23 10 16z" fill="currentColor" />
      <path d="M10 8H4c0 7 3 10 7 11M30 8h6c0 7-3 10-7 11" fill="none" stroke="currentColor" strokeWidth="3" />
      <rect x="17" y="27" width="6" height="9" fill="currentColor" />
      <path d="M11 44h18l-2-8H13z" fill="currentColor" />
      {metal !== 'vazia' && <path d="M14 7v9c0 3 1 5 3 7" stroke="#fff" strokeOpacity=".5" strokeWidth="2" fill="none" />}
    </svg>
  );
}
