import { ConviteAvisos } from '../components/Avisos';
import { PerfilJogador } from './PerfilJogador';
import { ConviteDigital } from '../components/Digital';
import { QuemEuSigo } from '../components/Seguidores';
import { Ic } from '../components/Icone';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, Escudo, Rodape } from '../components/Comuns';
import { dataDoJogo, ehFuturo } from '../components/Confronto';
import { Logo } from '../components/Logo';
import { categoriaNatural, idadeEmAnos } from '../lib/categorias';
import { useDados } from '../lib/dados';
import { supabase } from '../lib/supabase';
import { type Notificacao } from '../lib/tipos';
import { guardarModo, lerModo, PainelTecnico, timesDoTecnico, TrocaModo, type Modo } from './PainelTecnico';

function textoNotificacao(n: Notificacao): string {
  const p = n.payload as Record<string, string | number>;
  if (n.tipo === 'jogo_lancado_tecnico')
    return `O técnico do ${p.time} lançou o jogo contra o ${p.adversario}: ${p.jogador} fez ${p.gols} gol${p.gols === 1 ? '' : 's'}${Number(p.assistencias) ? ` e ${p.assistencias} assistência${p.assistencias === 1 ? '' : 's'}` : ''}.`;
  if (n.tipo === 'divergencia')
    return `O técnico do ${p.time} lançou um jogo que você também tinha lançado. A versão do técnico passou a valer como oficial. Confira as diferenças em Jogos.`;
  return 'Nova notificação.';
}

export function Inicio() {
  const d = useDados();
  const nav = useNavigate();
  // Conta nova sem atleta: vai direto para "Cadastre seu craque" (uma vez)
  useEffect(() => {
    if (d.carregando || d.jogadores.length) return;
    try { if (sessionStorage.getItem('craque:boas-vindas')) return; sessionStorage.setItem('craque:boas-vindas', '1'); } catch { return; }
    nav('/jogador/novo');
  }, [d.carregando, d.jogadores.length, nav]);
  const souTecnico = timesDoTecnico(d).length > 0;
  // Sem escolha salva: quem tem atleta da família começa no modo jogador
  const [escolhido, setEscolhido] = useState<Modo | null>(() => lerModo(null));
  const modo: Modo = escolhido ?? (d.jogadores.some((j) => d.papeis[j.id]) ? 'jogador' : 'tecnico');
  const setModo = (m: Modo) => { setEscolhido(m); guardarModo(m); };
  const troca = souTecnico ? <TrocaModo modo={modo} onChange={setModo} /> : null;
  const [notas, setNotas] = useState<Notificacao[]>([]);
  const [autorizados, setAutorizados] = useState<Set<string> | null>(null);
  useEffect(() => {
    supabase.from('consentimentos').select('jogador_id').eq('tipo', 'tratamento_dados_menor').is('revogado_em', null)
      .then(({ data, error }) => setAutorizados(error ? null : new Set((data ?? []).map((c) => c.jogador_id as string))));
  }, []);
  useEffect(() => {
    supabase.from('notificacoes').select('*').eq('lida', false).order('criado_em', { ascending: false })
      .then(({ data }) => setNotas((data as Notificacao[]) ?? []));
  }, []);

  async function marcarLidas() {
    await supabase.from('notificacoes').update({ lida: true }).in('id', notas.map((n) => n.id));
    setNotas([]);
  }

  // Avisos do topo (no máximo um de cada tipo)
  const avisos = (
    <>
      {troca && <div className="linha" style={{ justifyContent: 'flex-end' }}>{troca}</div>}
      <ConviteDigital />
      <ConviteAvisos />
      {notas.length > 0 && (
        <section className="cartao pilha" aria-label="Novidades">
          <div className="secao-titulo">
            <h3 className="linha" style={{ gap: 6 }}><Ic n="sino" /> Novidades</h3>
            <button className="link" onClick={marcarLidas}>Ok, vi</button>
          </div>
          {notas.map((n) => <p key={n.id} className="small">{textoNotificacao(n)}</p>)}
        </section>
      )}

      {autorizados && d.jogadores.filter((j) => (d.papeis[j.id] === 'titular' || d.papeis[j.id] === 'responsavel') && idadeEmAnos(j.data_nascimento) < 18 && !autorizados.has(j.id)).slice(0, 1).map((j) => (
        <Link key={j.id} to={`/conta/privacidade#atleta-${j.id}`} className="aviso" style={{ textDecoration: 'none', display: 'block' }}>
          <b style={{ color: 'var(--text)' }}>Falta a sua autorização</b> para o uso dos dados de {j.apelido}, como pede a LGPD. Toque aqui para revisar e autorizar.
        </Link>
      ))}

      <QuemEuSigo meuId={d.meuId} excluir={new Set(d.jogadores.map((j) => j.id))} />
    </>
  );

  if (!d.carregando && souTecnico && modo === 'tecnico') return <PainelTecnico troca={troca} />;

  // Só um atleta: o Início já é a tela dele (um toque a menos)
  const meus = d.jogadores.filter((j) => d.papeis[j.id]);
  if (!d.carregando && meus.length === 1 && d.jogadores.length === 1) {
    try { sessionStorage.setItem('craque:inicio-atleta', '1'); } catch { /* */ }
    return <PerfilJogador jogadorId={meus[0].id} topo={avisos} />;
  }
  try { sessionStorage.removeItem('craque:inicio-atleta'); } catch { /* */ }

  return (
    <main className="tela">
      <div className="marca-dagua" aria-hidden="true" />
      <Logo />

      {avisos}
      {d.erro && <div className="erro">{d.erro}</div>}
      {!d.carregando && d.jogadores.length === 0 && (
        <div className="vazio">
          <div className="bola"><Ic n="bola" t={40} /></div>
          <h3>Cadastre o primeiro jogador</h3>
          <p className="muted small">A categoria sai pelo ano de nascimento.</p>
          <Link to="/jogador/novo" className="btn btn-primario">Cadastrar jogador</Link>
          <Link to="/conta#convite" className="link">Tenho um código de convite</Link>
        </div>
      )}

      <div className="pilha" style={{ gap: 14 }}>
        {d.jogadores.map((j) => {
          const times = d.vinculos.filter((v) => v.jogador_id === j.id && v.status === 'ativo').map((v) => d.times.find((t) => t.id === v.time_id)).filter((t): t is NonNullable<typeof t> => !!t);
          const ids = new Set(times.map((t) => t.id));
          const proximo = d.jogos.filter((g) => ids.has(g.time_id) && !g.substituido_por && ehFuturo(g)).sort((a, b) => a.data_hora.localeCompare(b.data_hora))[0];
          return (
            <Link key={j.id} to={`/jogador/${j.id}`} className="cartao-jogador">
              <div className="linha" style={{ gap: 14 }}>
                <Avatar jogador={j} grande />
                <div className="cresce" style={{ minWidth: 0 }}>
                  <h2>{j.apelido || j.nome.split(' ')[0]}</h2>
                  <p className="muted small">{categoriaNatural(j.data_nascimento)}</p>
                  <div className="linha" style={{ gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                    {times.map((t) => <Escudo key={t.id} nome={t.nome} url={t.escudo_url} cor={t.cor} tamanho={24} />)}
                  </div>
                </div>
                <span className="seta" aria-hidden="true">›</span>
              </div>
              {proximo && <p className="proximo-mini">{proximo.fase === 'final' ? 'Final' : proximo.fase === 'semifinal' ? 'Semifinal' : proximo.fase === 'terceiro' ? 'Disputa de 3º e 4º' : 'Próximo'}: {dataDoJogo(proximo.data_hora)} · vs {proximo.adversario}</p>}
            </Link>
          );
        })}
      </div>

      {d.jogadores.length > 0 && (
        <Link to="/jogador/novo" className="btn btn-fantasma">+ Cadastrar outro jogador</Link>
      )}
      <Rodape />
    </main>
  );
}
