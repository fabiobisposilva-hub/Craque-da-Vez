import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Erro, Topo } from '../components/Comuns';
import { Ic } from '../components/Icone';
import { carregarSeguido, linksDoSeguido, type PerfilSeguido } from '../lib/seguido';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { FASES, iconeDoPremio, iniciais, nomePremio, type TipoPremio } from '../lib/tipos';

const COR_TITULO = { campeao: 'var(--ouro, #E9C46A)', vice: '#DCE3EC', terceiro: '#D9A27A' } as const;
const NOME_TITULO = { campeao: 'Campeão', vice: 'Vice', terceiro: '3º lugar' } as const;

/** Perfil do atleta para o amigo aprovado: foto, papel de parede, jogos que já aconteceram e Sala de troféus. */
export function Seguido() {
  const { id } = useParams();
  const nav = useNavigate();
  const [p, setP] = useState<PerfilSeguido | null>(null);
  const [links, setLinks] = useState<{ foto?: string; papel?: string; trofeus: Record<string, string> }>({ trofeus: {} });
  const [aba, setAba] = useState<'jogos' | 'trofeus'>('jogos');
  const [erro, setErro] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const [verTodos, setVerTodos] = useState(false);

  useEffect(() => {
    if (!id) return;
    carregarSeguido(id).then(async (x) => { setP(x); setLinks(await linksDoSeguido(x)); }).catch((e) => setErro(mensagemDeErro(e)));
  }, [id]);

  // papel de parede do atleta atrás da tela, como no app da família
  useEffect(() => {
    document.body.classList.toggle('com-papel', !!links.papel);
    return () => document.body.classList.remove('com-papel');
  }, [links.papel]);

  async function deixar() {
    await supabase.rpc('deixar_de_seguir', { p_jogador: id });
    nav('/', { replace: true });
  }

  if (erro) return <main className="tela"><Topo titulo="Seguindo" /><Erro msg={erro} /></main>;
  if (!p) return <main className="tela" aria-busy="true"><Topo titulo="Seguindo" /></main>;

  const lista = verTodos ? p.lista : p.lista.slice(0, 15);
  const nomeFase = (f: string | null) => (f && f !== 'grupos' ? FASES.find(([k]) => k === f)?.[1] : null);

  return (
    <main className="tela">
      {links.papel && (
        <>
          <div className="papel-de-parede" style={{ backgroundImage: `url(${links.papel})` }} aria-hidden="true" />
          <div className="papel-de-parede-veu" aria-hidden="true" />
        </>
      )}
      <Topo titulo="Seguindo" />

      <section className="cartao pilha" style={{ alignItems: 'center', textAlign: 'center', gap: 6 }}>
        <div className="avatar grande">{links.foto ? <img src={links.foto} alt="" /> : iniciais(p.apelido)}</div>
        <h2 style={{ fontFamily: 'var(--fonte-display, "Barlow Condensed")', fontSize: 40, lineHeight: 1 }}>{p.apelido.toUpperCase()}</h2>
        <p className="muted small">{[p.categoria, p.time].filter(Boolean).join(' · ')}</p>
      </section>

      <div className="numeros">
        <div className="numero"><b>{p.jogos}</b><span>Jogos</span></div>
        <div className="numero"><b>{p.gols}</b><span>Gols</span></div>
        <div className="numero"><b>{p.assistencias}</b><span>Assist.</span></div>
        <div className="numero"><b>{p.craque}</b><span>Craque</span></div>
      </div>

      <div className="abas" role="tablist" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <button role="tab" className={'aba' + (aba === 'jogos' ? ' ativa' : '')} aria-selected={aba === 'jogos'} onClick={() => setAba('jogos')}>Jogos</button>
        <button role="tab" className={'aba' + (aba === 'trofeus' ? ' ativa' : '')} aria-selected={aba === 'trofeus'} onClick={() => setAba('trofeus')}>Sala de troféus</button>
      </div>

      {aba === 'jogos' ? (
        <section className="cartao pilha" style={{ gap: 0, paddingTop: 4, paddingBottom: 4 }}>
          {p.lista.length === 0 && <p className="muted small" style={{ padding: '12px 0' }}>Nenhum jogo lançado ainda.</p>}
          {lista.map((j, i) => (
            <div key={i} className="linha" style={{ gap: 10, padding: '10px 0', borderBottom: i < lista.length - 1 ? '1px solid var(--border)' : 0 }}>
              <span className={'resultado ' + (j.resultado ?? '')} style={{ width: 30, height: 30, borderRadius: 8, display: 'grid', placeItems: 'center', fontWeight: 800, flex: 'none',
                background: j.resultado === 'V' ? 'var(--vitoria, #1f8a4c)' : j.resultado === 'D' ? 'var(--derrota, #b3261e)' : 'var(--surface-2, #33465E)', color: '#fff' }}>{j.resultado ?? '–'}</span>
              <div className="cresce" style={{ minWidth: 0 }}>
                <b>{j.adversario}</b>
                <p className="muted small">{j.dia}{j.campeonato ? ` · ${j.campeonato}` : ''}{nomeFase(j.fase) ? ` · ${nomeFase(j.fase)}` : ''}</p>
                {(j.gols > 0 || j.assistencias > 0 || j.craque) && (
                  <p className="small">{[j.gols > 0 && `${j.gols} gol${j.gols > 1 ? 's' : ''}`, j.assistencias > 0 && `${j.assistencias} assist.`, j.craque && '⭐ craque do jogo'].filter(Boolean).join(' · ')}</p>
                )}
              </div>
              <b className="num" style={{ fontSize: 20 }}>{j.pro}–{j.contra}{j.penaltis && j.pen_pro != null ? <span className="muted small"> ({j.pen_pro}–{j.pen_contra})</span> : null}</b>
            </div>
          ))}
          {!verTodos && p.lista.length > 15 && <button className="link small" style={{ padding: '10px 0' }} onClick={() => setVerTodos(true)}>Ver todos os {p.lista.length} jogos</button>}
        </section>
      ) : (
        <>
          <section className="cartao pilha" style={{ gap: 10 }}>
            <h3>Títulos</h3>
            {p.titulos.length === 0 ? <p className="muted small">Ainda sem títulos registrados.</p> : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {p.titulos.map((t) => (
                  <div key={t.id} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, background: 'rgba(255,255,255,0.04)' }}>
                    {links.trofeus['camp:' + t.id] && <img src={links.trofeus['camp:' + t.id]} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8, marginBottom: 6 }} />}
                    <b style={{ color: COR_TITULO[t.situacao], display: 'flex', gap: 4, alignItems: 'center' }}><Ic n="trofeu" t={16} /> {NOME_TITULO[t.situacao]}</b>
                    <div className="small">{t.nome}</div>
                    <div className="muted small">{t.temporada} · {t.time}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="cartao pilha" style={{ gap: 8 }}>
            <h3>Prêmios individuais</h3>
            {p.craque > 0 && <p className="linha" style={{ gap: 10 }}><span className="premio-icone"><Ic n="estrela" t={20} /></span><span className="cresce">Craque da partida</span><b className="num">{p.craque}×</b></p>}
            {p.premios.map((pr, i) => (
              <p key={i} className="linha" style={{ gap: 10 }}>
                <span className="premio-icone"><Ic n={iconeDoPremio(pr.tipo as TipoPremio)} t={20} /></span>
                <span className="cresce">{nomePremio({ tipo: pr.tipo as TipoPremio, descricao: pr.descricao })}<br /><span className="muted small">{[pr.campeonato, pr.temporada].filter(Boolean).join(' ')}{pr.gols != null ? ` · ${pr.gols} gols` : ''}</span></span>
              </p>
            ))}
            {p.craque === 0 && p.premios.length === 0 && <p className="muted small">Ainda sem prêmios registrados.</p>}
          </section>
        </>
      )}

      <p className="muted small"><Ic n="cadeado" t={14} /> Nome completo, data de nascimento, cidade e local e horário dos próximos jogos ficam só com a família.</p>
      {saindo ? (
        <div className="chips" style={{ justifyContent: 'center' }}>
          <span className="small">Deixar de seguir {p.apelido}?</span>
          <button className="chip" onClick={deixar}>Sim</button>
          <button className="chip" onClick={() => setSaindo(false)}>Cancelar</button>
        </div>
      ) : <button className="link small" style={{ alignSelf: 'center' }} onClick={() => setSaindo(true)}>Deixar de seguir</button>}
    </main>
  );
}
