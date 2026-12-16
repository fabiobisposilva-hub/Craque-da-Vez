import { ConfigAvisos } from '../components/Avisos';
import { atualizarDados } from '../lib/dados';
import { ConfigDigital } from '../components/Digital';
import { Ic } from '../components/Icone';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Erro, Rodape, Topo } from '../components/Comuns';
import { useAuth } from '../lib/auth';
import { esquecerConvite, mensagemDeErro, supabase } from '../lib/supabase';
import { PARENTESCOS } from '../lib/tipos';
import { Familia } from '../components/Familia';
import { Seguidores } from '../components/Seguidores';
import { podeEditar, useDados } from '../lib/dados';

export function Conta() {
  const { sessao } = useAuth();
  const nav = useNavigate();
  const [nome, setNome] = useState('');
  const loc = useLocation();
  const [codigo, setCodigo] = useState(() => new URLSearchParams(loc.search).get('convite') ?? '');
  const [celular, setCelular] = useState('');
  const [salvoCel, setSalvoCel] = useState(false);
  const [parentesco, setParentesco] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [avisoConvite, setAvisoConvite] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const [pendentes, setPendentes] = useState(0);
  const d = useDados();
  const meus = d.jogadores.filter((j) => podeEditar(d, j.id));
  const [aberto, setAberto] = useState<string | null>(null);
  useEffect(() => {
    supabase.rpc('eh_admin').then(({ data }) => {
      setAdmin(data === true);
      if (data === true) supabase.rpc('contar_pendentes').then(({ data: n }) => setPendentes(Number(n) || 0));
    });
  }, []);

  useEffect(() => {
    if (!sessao) return;
    supabase.from('usuarios').select('nome, telefone').eq('id', sessao.user.id).single().then(({ data }) => { setNome(data?.nome ?? ''); setCelular(data?.telefone ?? ''); });
  }, [sessao]);

  async function aceitar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!parentesco) {
      const { data: deTime } = await supabase.rpc('eh_codigo_de_time', { p_codigo: codigo });
      if (deTime === true) return nav(`/times?codigo=${encodeURIComponent(codigo.trim().toUpperCase())}`);
      return setErro('Escolha o que você é do atleta.');
    }
    // Código de time de técnico digitado aqui? Leva direto para "Entrar no time"
    const { data: deTime } = await supabase.rpc('eh_codigo_de_time', { p_codigo: codigo });
    if (deTime === true) return nav(`/times?codigo=${encodeURIComponent(codigo.trim().toUpperCase())}`);
    const { data, error } = await supabase.rpc('aceitar_convite', { p_codigo: codigo, p_parentesco: parentesco });
    if (error) setErro(mensagemDeErro(error));
    else {
      esquecerConvite(); await atualizarDados();
      // torcida: fica aguardando a aprovação de um responsável
      const { data: meu } = await supabase.from('jogador_responsaveis').select('status').eq('jogador_id', data).eq('usuario_id', sessao?.user.id ?? '').maybeSingle();
      if (meu?.status === 'convidado') { setErro(null); setAvisoConvite('Pedido enviado! Assim que um responsável aprovar, você passa a acompanhar o atleta.'); return; }
      nav(`/jogador/${data}`);
    }
  }

  const [codigoAberto, setCodigoAberto] = useState(() => !!new URLSearchParams(loc.search).get('convite'));
  return (
    <main className="tela">
      <Topo titulo="Perfil" voltar={false} />
      {admin && (
        <Link to="/admin" className="btn btn-fantasma"><Ic n="grafico" /> Painel do administrador{pendentes > 0 && <span className="bolinha" aria-label={`${pendentes} aguardando liberação`}>{pendentes}</span>}</Link>
      )}

      <span className="selo grupo-titulo">Minha conta</span>
      <section className="cartao pilha" style={{ gap: 10 }}>
        <div><h2>{nome || 'Responsável'}</h2><p className="muted small">{sessao?.user.email}</p></div>
        <form className="linha" style={{ gap: 8 }} onSubmit={async (e) => { e.preventDefault(); await supabase.rpc('atualizar_meu_celular', { p_telefone: celular }); setSalvoCel(true); }}>
          <input id="conta-celular" type="tel" inputMode="tel" placeholder="Seu celular (opcional)" value={celular} onChange={(e) => { setCelular(e.target.value); setSalvoCel(false); }} aria-label="Celular (opcional)" />
          <button className="btn btn-fantasma btn-pequeno">{salvoCel ? 'Salvo' : 'Salvar'}</button>
        </form>
      </section>
      <ConfigDigital />
      <ConfigAvisos />

      <span className="selo grupo-titulo">Família</span>
      {meus.map((j) => (
        aberto === j.id || meus.length === 1 ? (
          <div key={j.id} className="pilha">
            <Familia jogadorId={j.id} nome={j.apelido || j.nome.split(' ')[0]} />
            <Seguidores jogadorId={j.id} nome={j.apelido || j.nome.split(' ')[0]} />
          </div>
        ) : (
          <button key={j.id} className="cartao clicavel linha" style={{ font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => setAberto(j.id)}>
            <b className="cresce">Família de {j.apelido || j.nome.split(' ')[0]}</b>
            <span className="muted small">Abrir ›</span>
          </button>
        )
      ))}
      {codigoAberto ? (
        <form id="convite" className="cartao pilha" onSubmit={aceitar}>
          <h3>Tenho um código</h3>
          <input id="conta-codigo" required placeholder="Ex.: 3FA9C21B" autoCapitalize="characters" value={codigo} onChange={(e) => setCodigo(e.target.value)} aria-label="Código" />
          <span className="selo">O que você é do atleta?</span>
          <div className="chips">
            {PARENTESCOS.map(([k, v]) => (
              <button key={k} type="button" className="chip" aria-pressed={parentesco === k} onClick={() => setParentesco(k)}>{v}</button>
            ))}
          </div>
          <p className="muted small">Serve para convite da família e para código de time de técnico.</p>
          <Erro msg={erro} />
          {avisoConvite && <p className="aviso">{avisoConvite}</p>}
          <button className="btn btn-primario">Usar código</button>
        </form>
      ) : (
        <div className="grade-2">
          <button className="btn btn-fantasma" onClick={() => setCodigoAberto(true)}>Tenho um código</button>
          <Link to="/jogador/novo" className="btn btn-fantasma">+ Outro atleta</Link>
        </div>
      )}

      <span className="selo grupo-titulo">Privacidade e segurança</span>
      <Link to="/conta/privacidade" className="cartao clicavel linha" style={{ textDecoration: 'none' }}>
        <Ic n="cadeado" />
        <span className="cresce"><b>Privacidade</b><br /><span className="muted small">Quem vê o quê, autorizações, baixar ou apagar dados</span></span>
        <span className="muted">›</span>
      </Link>
      <div className="chips">
        <Link to="/termos" className="link">Termos de Uso</Link>
        <Link to="/privacidade" className="link">Política de Privacidade</Link>
      </div>

      <button className="btn btn-contorno" onClick={() => supabase.auth.signOut()}>Sair</button>
      <Rodape />
    </main>
  );
}
