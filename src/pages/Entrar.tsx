import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DicaSenha, Erro, Rodape } from '../components/Comuns';
import { Logo } from '../components/Logo';
import { BotaoGoogle } from '../components/BotaoGoogle';
import { BotaoEntrarDigital } from '../components/Digital';
import { mensagemDeErro, supabase, timeGuardado } from '../lib/supabase';
import { problemaDaSenha } from '../lib/senha';

export function Entrar() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error) setErro(mensagemDeErro(error));
    setEnviando(false);
  }

  async function esqueci() {
    setErro(null);
    if (!email) return setErro('Digite seu e-mail acima para receber o link de nova senha.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/nova-senha' });
    if (error) setErro(mensagemDeErro(error));
    else setInfo('Enviamos um link para ' + email + ' criar uma nova senha.');
  }

  return (
    <main className="tela sem-menu" style={{ paddingTop: 40 }}>
      <Logo compacto />
      {timeGuardado() && (
        <div className="aviso convite-entrar">
          <b style={{ color: 'var(--text)' }}>⚽ Você recebeu o convite de um time!</b><br />
          Crie sua conta grátis (ou entre) para colocar seu filho no time. Depois disso, o convite abre sozinho.
        </div>
      )}
      <BotaoEntrarDigital />
      <Link to="/criar-conta" className="btn btn-primario" style={{ marginTop: 8 }}>Criar conta grátis</Link>
      <BotaoGoogle />
      <form className="pilha" onSubmit={entrar}>
        <p className="selo">Já tenho conta</p>
        <label className="campo">
          E-mail
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="campo">
          Senha
          <input id="senha" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        <div style={{ textAlign: 'right' }}>
          <button type="button" className="link" onClick={esqueci}>
            Esqueci minha senha
          </button>
        </div>
        <Erro msg={erro} />
        {info && <div className="aviso">{info}</div>}
        <button className="btn btn-contorno" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <Rodape />
    </main>
  );
}

export function NovaSenha() {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [outrosSairam, setOutrosSairam] = useState(false);
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const fraca = problemaDaSenha(senha);
    if (fraca) return setErro(fraca);
    setErro(null);
    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (error) { setSalvando(false); return setErro(mensagemDeErro(error)); }
    // Segurança: a senha nova desconecta a conta dos outros aparelhos (este continua conectado)
    const saida = await supabase.auth.signOut({ scope: 'others' });
    setOutrosSairam(!saida.error);
    setSalvando(false);
    setOk(true);
  }
  return (
    <main className="tela sem-menu" style={{ paddingTop: 40 }}>
      <h1>Nova senha</h1>
      <form className="pilha" onSubmit={salvar}>
        <label className="campo">
          Nova senha
          <input id="nova-senha" type="password" autoComplete="new-password" aria-describedby="regra-nova-senha" required value={senha} onChange={(e) => { setSenha(e.target.value); setErro(null); }} />
          <DicaSenha id="regra-nova-senha" senha={senha} />
        </label>
        <Erro msg={erro} />
        {ok ? (
          <>
            <p className="aviso small" role="status">
              {outrosSairam
                ? 'Senha alterada. Por segurança, sua conta foi desconectada dos outros aparelhos: neles, entre de novo com a senha nova.'
                : 'Senha alterada. Se você usa o app em outro aparelho, entre de novo lá com a senha nova.'}
            </p>
            <Link className="btn btn-primario" to="/">Ir para o início</Link>
          </>
        ) : (
          <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar senha'}</button>
        )}
      </form>
    </main>
  );
}
