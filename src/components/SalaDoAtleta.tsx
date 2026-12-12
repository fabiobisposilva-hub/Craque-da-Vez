import { Ic } from './Icone';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dataCurta, Erro } from './Comuns';
import { enviarFotoTrofeu, linksDasFotos } from '../lib/imagens';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { golsDoJogador, type Linha } from '../lib/estatisticas';
import { CompartilharArte } from './CompartilharArte';
import { gerarArteCampeao, type Colocacao } from '../lib/artes';
import { iconeDoPremio, nomePremio, type Campeonato, type Premio, type TemporadaAntiga } from '../lib/tipos';

type Foto = { chave: string; caminho: string };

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
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function carregar() {
    const { data } = await supabase.from('trofeu_fotos').select('chave, caminho').eq('jogador_id', jogadorId);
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

  const porAno = new Map<number, { t: number; v: number }>();
  const conta = (ano: number, t: number, v: number) => { const x = porAno.get(ano) ?? { t: 0, v: 0 }; x.t += t; x.v += v; porAno.set(ano, x); };
  for (const c of titulos) conta(c.temporada, c.situacao === 'campeao' ? 1 : 0, c.situacao === 'vice' ? 1 : 0);
  for (const a of antigas) if (a.titulos || a.vices) conta(a.ano, a.titulos, a.vices);
  const anos = [...porAno].sort((a, b) => a[0] - b[0]);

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

  return (
    <>
      <div className="numeros numeros-3">
        <div className="numero"><b>{nTit}</b><span>Título{nTit === 1 ? '' : 's'}</span></div>
        <div className="numero"><b style={{ color: '#c8d2e1' }}>{nVice}</b><span>Vice{nVice === 1 ? '' : 's'}</span></div>
        <div className="numero"><b style={{ color: 'var(--traj-society)' }}>{nPremios}</b><span>Prêmio{nPremios === 1 ? '' : 's'}</span></div>
      </div>

      {anos.length > 0 && (
        <section className="cartao pilha">
          <span className="selo">Títulos / vices por ano</span>
          <div className="trofeus-anos">
            {anos.map(([ano, x]) => <div key={ano}><span className="muted small">{ano}</span><b className="num">{x.t} / {x.v}</b></div>)}
          </div>
        </section>
      )}

      <section className="cartao pilha">
        <span className="selo">Títulos do time</span>
        {titulos.length ? (
          <div className="trofeus">
            {titulos.map((c) => (
              <div key={c.id} className={'trofeu ' + (c.situacao === 'campeao' ? 'trofeu-campeao' : c.situacao === 'vice' ? 'trofeu-vice' : 'trofeu-terceiro')}>
                <span className="trofeu-icone"><Ic n={c.situacao === 'campeao' ? 'trofeu' : 'medalha'} t={40} /></span>
                <Link to={`/campeonato/${c.id}`} className="trofeu-titulo" style={{ color: 'inherit' }}>{c.nome}</Link>
                <small>{c.situacao === 'campeao' ? 'Campeão' : c.situacao === 'vice' ? 'Vice' : '3º lugar'} · {c.temporada}</small>
                <small>{nomeDoTime(c.time_id)}{c.categoria ? ` · ${c.categoria}` : ''}</small>
                {miniatura('camp:' + c.id)}
                <CompartilharArte rotulo={<><Ic n="compartilhar" t={15} /> Arte</>} classe="trofeu-mini" nomeArquivo={`craque-da-vez-${c.nome}.jpg`}
                  fotoSugerida={(() => { const f = fotos.find((x) => x.chave === 'camp:' + c.id); return f ? links[f.caminho] : null; })()}
                  montar={async (foto) => {
                    const ls = linhas.filter((l) => l.jogo.campeonato_id === c.id);
                    const titulo = c.situacao === 'campeao' ? 'Campeão' : c.situacao === 'vice' ? 'Vice-campeão' : '3º lugar';
                    return {
                      imagem: await gerarArteCampeao({ foto, apelido, time: nomeDoTime(c.time_id) ?? '', categoria: c.categoria, campeonato: c.nome, temporada: c.temporada,
                        colocacao: c.situacao as Colocacao, jogos: ls.length, gols: ls.reduce((t, l) => t + golsDoJogador(l.jogo, l.part), 0), craque: ls.filter((l) => l.part.craque_do_jogo).length }),
                      texto: `${titulo} da ${c.nome} ${c.temporada}! 🏆 #CraqueDaVez`,
                    };
                  }}
                  recortar={async (recorte) => {
                    const titulo = c.situacao === 'campeao' ? 'Campeão' : c.situacao === 'vice' ? 'Vice-campeão' : '3º lugar';
                    const t = timeDe?.(c.time_id);
                    return {
                      imagem: await (await import('../lib/arteCampeao')).gerarArteCampeaoRecorte({ recorte, apelido, time: nomeDoTime(c.time_id) ?? '', categoria: c.categoria,
                        campeonato: c.nome, temporada: c.temporada, colocacao: c.situacao as Colocacao, escudoTime: t?.escudo_url, corTime: t?.cor }),
                      texto: `${titulo} da ${c.nome} ${c.temporada}! 🏆 #CraqueDaVez`,
                    };
                  }} />
              </div>
            ))}
          </div>
        ) : <p className="muted small">Quando um campeonato terminar com título, marque “Campeão” na tela do campeonato e o troféu aparece aqui.</p>}
      </section>

      <section className="cartao pilha">
        <span className="selo">Prêmios individuais</span>
        {craques.length > 0 && (
          <button type="button" className="premio-linha" onClick={() => setVerCraque(!verCraque)}>
            <span className="premio-icone"><Ic n="estrela" t={22} /></span>
            <span className="cresce"><b>Craque da partida</b><small className="muted"> · {craques.length}×</small></span>
            <span className="muted small">{verCraque ? 'fechar' : 'ver jogos ›'}</span>
          </button>
        )}
        {verCraque && craques.map((l) => (
          <Link key={l.jogo.id} to={`/jogo/${l.jogo.id}`} className="muted small premio-jogo">{dataCurta(l.jogo.data_hora)} · {l.jogo.gols_pro}×{l.jogo.gols_contra} {l.jogo.adversario}</Link>
        ))}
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
        {!craques.length && !premios.length && (
          <p className="muted small">Melhor do campeonato, melhor goleiro, destaque, artilheiro, revelação… Registre na tela do campeonato e o prêmio aparece aqui. O craque da partida vem sozinho dos jogos.</p>
        )}
      </section>
      <Erro msg={erro} />

      {aberta && (() => {
        const f = fotos.find((x) => x.chave === aberta);
        return f && links[f.caminho] ? (
          <div className="ajustar-foto" role="dialog" aria-modal="true" onClick={() => setAberta(null)}>
            <div className="pilha" style={{ alignItems: 'center', gap: 10 }} onClick={(e) => e.stopPropagation()}>
              <img src={links[f.caminho]} alt="Foto da conquista" style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 14 }} />
              <div className="grade-2" style={{ width: '100%' }}>
                {podeEditar ? <button className="btn btn-fantasma" onClick={() => tirarFoto(aberta)}><Ic n="lixeira" t={16} /> Tirar foto</button> : <span />}
                <button className="btn btn-primario" onClick={() => setAberta(null)}>Fechar</button>
              </div>
            </div>
          </div>
        ) : null;
      })()}
    </>
  );
}
