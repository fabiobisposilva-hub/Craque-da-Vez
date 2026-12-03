import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BotaoGoogle } from '../components/BotaoGoogle';
import { Erro } from '../components/Comuns';
import { Logo } from '../components/Logo';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { VERSAO_TERMOS } from '../lib/tipos';

/** Cadastro rápido: nome, e-mail, senha e um toque. A pessoa já entra no app. */
export function CriarConta() {
  const [f, setF] = useState({ nome: '', email: '', senha: '' });
  const [aceitou, setAceitou] = useState(false);
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (f.senha.length < 8) return setErro('A senha precisa ter pelo menos 8 caracteres.');
    if (!aceitou) return setErro('Marque a caixinha: tenho 18 anos ou mais e aceito os termos.');
    setEnviando(true);
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.senha,
      options: { data: { nome: f.nome.trim(), maior_18: 'true', aceitou_termos: 'true', versao_termos: VERSAO_TERMOS, user_agent: navigator.userAgent.slice(0, 300) }, emailRedirectTo: location.origin },
    });
    setEnviando(false);
    if (error) return setErro(mensagemDeErro(error));
    if (!data.session) setEnviado(true);
  }

  if (enviado) {
    return (
      <main className="tela sem-menu">
        <h1>Quase lá</h1>
        <p>Enviamos um link para <b>{f.email}</b>. Toque nele para ativar a conta. Não achou? Veja a caixa de spam.</p>
      </main>
    );
  }

  return (
    <main className="tela sem-menu" style={{ paddingTop: 32 }}>
      <Logo compacto />
      <div className="pilha" style={{ gap: 4 }}>
        <h1>Criar conta</h1>
        <p className="muted small">Leva menos de 1 minuto. Depois você cadastra o seu craque.</p>
      </div>
      <BotaoGoogle />
      <form className="pilha" onSubmit={criar}>
        <label className="campo">
          Seu nome
          <input id="nome" required autoComplete="name" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </label>
        <label className="campo">
          E-mail
          <input id="email-novo" type="email" inputMode="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </label>
        <label className="campo">
          Senha (8 ou mais caracteres)
          <span className="campo-senha">
            <input id="senha-nova" type={verSenha ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
            <button type="button" className="link" onClick={() => setVerSenha(!verSenha)}>{verSenha ? 'Esconder' : 'Mostrar'}</button>
          </span>
        </label>
        <label className="aceite">
          <input id="aceite" type="checkbox" checked={aceitou} onChange={(e) => setAceitou(e.target.checked)} />
          <span>Tenho <b>18 anos ou mais</b> e aceito os <Link to="/termos" target="_blank">Termos</Link> e a <Link to="/privacidade" target="_blank">Política de Privacidade</Link>.</span>
        </label>
        <Erro msg={erro} />
        <button className="btn btn-primario" disabled={enviando}>{enviando ? 'Criando…' : 'Criar conta e entrar'}</button>
        <Link to="/" className="link" style={{ textAlign: 'center' }}>Já tenho conta</Link>
      </form>
    </main>
  );
}
