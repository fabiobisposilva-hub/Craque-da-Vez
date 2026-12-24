import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Erro, Escudo, Topo } from '../components/Comuns';
import { definirModo } from '../lib/modo';
import { useDados } from '../lib/dados';
import { esquecerColab, mensagemDeErro, supabase } from '../lib/supabase';

type Convite = { situacao: 'valido' | 'invalido' | 'cancelado' | 'usado' | 'vencido' | 'dono' | 'ja_colabora'; time?: string; escudo_url?: string | null; cor?: string | null; modalidade?: string; tecnico?: string };

const AVISOS: Record<string, string> = {
  invalido: 'Este link de convite não existe. Confira se copiou o link inteiro.',
  cancelado: 'O técnico cancelou este convite. Peça um novo.',
  usado: 'Este convite já foi usado. Cada convite vale para uma pessoa só: peça um novo ao técnico.',
  vencido: 'Este convite venceu (vale 7 dias). Peça um novo ao técnico.',
  dono: 'Você é o técnico deste time. Mande este link para quem vai ajudar você.',
  ja_colabora: 'Você já ajuda neste time.',
};

/** Convite para ser colaborador do técnico: mostra o que pode e o que não pode, e aceita. */
export function Colaborar() {
  const { codigo = '' } = useParams();
  const nav = useNavigate();
  const d = useDados();
  const [c, setC] = useState<Convite | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aceitando, setAceitando] = useState(false);
  useEffect(() => {
    supabase.rpc('ver_convite_colaborador', { p_codigo: codigo }).then(({ data, error }) => {
      if (error) setErro(mensagemDeErro(error)); else setC(data as Convite);
      if (data && (data as Convite).situacao !== 'valido') esquecerColab();
    });
  }, [codigo]);

  async function aceitar() {
    setAceitando(true); setErro(null);
    const { data, error } = await supabase.rpc('aceitar_convite_colaborador', { p_codigo: codigo });
    if (error) { setAceitando(false); return setErro(mensagemDeErro(error)); }
    esquecerColab();
    await d.recarregar();
    definirModo('tecnico');
    nav(`/times/${data as string}`, { replace: true });
  }

  return (
    <main className="tela">
      <Topo titulo="Convite de colaborador" />
      {!c && !erro && <p className="muted" aria-busy="true">Carregando…</p>}
      {c && c.situacao !== 'valido' && (
        <section className="cartao pilha">
          <p className="aviso">{AVISOS[c.situacao]}</p>
          <Link to="/" className="btn btn-fantasma">Ir para o início</Link>
        </section>
      )}
      {c?.situacao === 'valido' && (
        <section className="cartao pilha" style={{ gap: 12 }}>
          <div className="linha" style={{ gap: 12 }}>
            <Escudo nome={c.time ?? ''} url={c.escudo_url ?? null} cor={c.cor ?? undefined} tamanho={52} />
            <div className="cresce"><b>{c.time}</b><p className="muted small" style={{ margin: 0 }}>{c.tecnico ? `${c.tecnico} convidou você para ajudar no time.` : 'Você foi convidado para ajudar no time.'}</p></div>
          </div>
          <div className="pilha" style={{ gap: 4 }}>
            <b className="small">Você vai poder</b>
            <span className="small">✅ Lançar e editar jogos do time</span>
            <span className="small">✅ Montar a escalação e a súmula</span>
            <span className="small">✅ Cuidar do elenco (número, posição e categoria)</span>
            <span className="small">✅ Criar e editar campeonatos e prêmios</span>
          </div>
          <div className="pilha" style={{ gap: 4 }}>
            <b className="small">Fica só com o técnico</b>
            <span className="small muted">✖ Excluir jogos, campeonatos ou o time</span>
            <span className="small muted">✖ Convidar ou remover colaboradores</span>
            <span className="small muted">✖ Convocação e contato com as famílias (telefone e aniversário)</span>
            <span className="small muted">✖ Diário e bem-estar dos atletas</span>
          </div>
          <p className="muted small" style={{ margin: 0 }}>Seu primeiro nome aparece nos jogos que você lançar ou editar. Só maiores de 18 anos. Você pode sair do time quando quiser.</p>
          <button type="button" className="btn btn-primario" disabled={aceitando} onClick={aceitar}>{aceitando ? 'Entrando…' : 'Aceitar e ajudar no time'}</button>
          <button type="button" className="link" onClick={() => { esquecerColab(); nav('/', { replace: true }); }}>Agora não</button>
        </section>
      )}
      <Erro msg={erro} />
    </main>
  );
}
