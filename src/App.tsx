import { Acompanhamento } from './pages/PainelTecnico';
import { MeusAtletas } from './pages/Elenco';
import { Convocacao } from './pages/Convocacao';
import { Ic } from './components/Icone';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { ConfirmaIdadeETermos, faltaConfirmar } from './components/Comuns';
import { Logo } from './components/Logo';
import { Menu } from './components/Menu';
import { colabGuardado, conviteGuardado, guardarConviteDoLink, supabase, timeGuardado } from './lib/supabase';
import { VERSAO_TERMOS } from './lib/tipos';
import { SeguirPendente } from './components/Seguidores';

guardarConviteDoLink();

// Telas usadas de vez em quando: baixadas só quando abertas (app abre mais rápido)
const pro = () => import('./pages/Pro');
const Planos = lazy(() => pro().then((m) => ({ default: m.Planos })));
const CardDoCraque = lazy(() => pro().then((m) => ({ default: m.CardDoCraque })));
const EstatisticasPro = lazy(() => pro().then((m) => ({ default: m.EstatisticasPro })));
const DiarioLista = lazy(() => pro().then((m) => ({ default: m.DiarioLista })));
const DiarioJogo = lazy(() => pro().then((m) => ({ default: m.DiarioJogo })));
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })));
const Instalar = lazy(() => import('./pages/Instalar').then((m) => ({ default: m.Instalar })));
const PrivacidadeConfig = lazy(() => import('./pages/PrivacidadeConfig').then((m) => ({ default: m.PrivacidadeConfig })));
const EditarJogador = lazy(() => import('./pages/EditarJogador').then((m) => ({ default: m.EditarJogador })));
const LancarJogo = lazy(() => import('./pages/LancarJogo').then((m) => ({ default: m.LancarJogo })));
const Seguido = lazy(() => import('./pages/Seguido').then((m) => ({ default: m.Seguido })));
const CampeonatoDetalhe = lazy(() => import('./pages/CampeonatoDetalhe').then((m) => ({ default: m.CampeonatoDetalhe })));
const Termos = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Termos })));
const Privacidade = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacidade })));

import { CONTATO_WHATSAPP_LINK } from './pages/contato';
import { PapelDeParede } from './components/PapelDeParede';
import { AuthProvider, useAuth } from './lib/auth';
import { configurado } from './lib/supabase';
import { Abertura } from './pages/Abertura';
import { AberturaAnimada } from './components/AberturaAnimada';
import { Conta } from './pages/Conta';
import { Colaborar } from './pages/Colaborar';
import { CriarConta } from './pages/CriarConta';
import { Entrar, NovaSenha } from './pages/Entrar';
import { Inicio } from './pages/Inicio';
import { Agenda } from './pages/Agenda';
import { JogoDetalhe } from './pages/JogoDetalhe';
import { PerfilJogador } from './pages/PerfilJogador';
import { NovoTime, TimeDetalhe, Times } from './pages/Times';
import { Retrospectiva } from './pages/Retrospectiva';
import { MinhaTemporada } from './pages/MinhaTemporada';
import { Relatorio } from './pages/Relatorio';

function ComMenu() {
  return (
    <>
      <Outlet />
      <Menu />
    </>
  );
}

/** Avisa o banco que a pessoa está usando o app (para o painel do administrador). */
function MarcarAcesso() {
  useEffect(() => {
    const marcar = () => { if (document.visibilityState === 'visible') supabase.rpc('marcar_acesso').then(() => {}); };
    marcar();
    const t = setInterval(marcar, 120000);
    document.addEventListener('visibilitychange', marcar);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', marcar); };
  }, []);
  return null;
}

/** Conta nova espera o administrador liberar. */
function useAprovacao(usuario: string | undefined): [string | null, (s: string) => void] {
  const [s, setS] = useState<string | null>(null);
  useEffect(() => {
    if (!usuario) return setS(null);
    let vivo = true;
    const ver = () => supabase.rpc('minha_aprovacao').then(({ data, error }) => vivo && setS(error ? 'liberado' : (data as string) ?? 'liberado'));
    ver();
    const t = setInterval(ver, 60000);
    return () => { vivo = false; clearInterval(t); };
  }, [usuario]);
  return [s, setS];
}

/** Quem entrou com Google aceita os termos aqui, num toque. */
function AceiteTermos({ onPronto }: { onPronto: () => void }) {
  const [maior, setMaior] = useState(false);
  const [ok, setOk] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function aceitar() {
    const falta = faltaConfirmar(maior, ok);
    if (falta) return setErro(falta);
    const { error } = await supabase.rpc('aceitar_termos_conta', { p_versao: VERSAO_TERMOS, p_user_agent: navigator.userAgent.slice(0, 300) });
    if (error) return setErro(error.message);
    onPronto();
  }
  return (
    <main className="tela sem-menu pilha" style={{ paddingTop: 40 }}>
      <Logo compacto />
      <h1>Bem-vindo!</h1>
      <p className="muted">Só falta um toque para começar.</p>
      <ConfirmaIdadeETermos maior={maior} termos={ok} onMaior={setMaior} onTermos={setOk} />
      {erro && <div className="erro">{erro}</div>}
      <button className="btn btn-primario" onClick={aceitar}>Começar</button>
      <button className="btn btn-contorno" onClick={() => supabase.auth.signOut()}>Sair</button>
    </main>
  );
}

/** Chegou por um link de convite? Leva para aceitar o convite assim que entrar. */
function ConvitePendente() {
  const nav = useNavigate();
  useEffect(() => {
    const c = conviteGuardado();
    if (c) nav(`/conta?convite=${encodeURIComponent(c)}#convite`, { replace: true });
  }, [nav]);
  return null;
}

/** Chegou pelo link do time do técnico? Abre o convite do time assim que entrar. */
function TimePendente() {
  const nav = useNavigate();
  useEffect(() => {
    const c = timeGuardado();
    if (c && !conviteGuardado()) nav(`/times?codigo=${encodeURIComponent(c)}`, { replace: true });
  }, [nav]);
  return null;
}

/** Chegou pelo link de colaborador? Abre o convite assim que entrar. */
function ColabPendente() {
  const nav = useNavigate();
  useEffect(() => {
    const c = colabGuardado();
    if (c && location.pathname !== `/colaborar/${c}`) nav(`/colaborar/${c}`, { replace: true });
  }, [nav]);
  return null;
}

function EmAnalise({ recusado }: { recusado: boolean }) {
  return (
    <main className="tela sem-menu pilha" style={{ paddingTop: 40, textAlign: 'center' }}>
      <Logo compacto />
      {recusado ? (
        <>
          <h2>Cadastro não liberado</h2>
          <p className="muted">O administrador não liberou esta conta. Se acha que foi engano, fale com a gente pelo WhatsApp.</p>
        </>
      ) : (
        <>
          <div className="bola" aria-hidden="true" style={{ fontSize: 48 }}>⏳</div>
          <h2>Seu cadastro está em análise</h2>
          <p className="muted">Para proteger as crianças, cada conta nova é conferida antes de entrar. Assim que o administrador liberar, o app abre sozinho aqui.</p>
        </>
      )}
      <a className="btn btn-fantasma" href={CONTATO_WHATSAPP_LINK} target="_blank" rel="noopener noreferrer"><Ic n="whatsapp" /> Fale conosco no WhatsApp</a>
      <button className="btn btn-contorno" onClick={() => supabase.auth.signOut()}>Sair</button>
    </main>
  );
}

function Rotas() {
  const { sessao, carregando } = useAuth();
  const [aprovacao, setAprovacao] = useAprovacao(sessao?.user.id);
  if (carregando) return <Abertura />;
  if (!sessao)
    return (
      <Routes>
        <Route path="/criar-conta" element={<CriarConta />} />
        <Route path="/termos" element={<Termos />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="/instalar" element={<Instalar />} />
        <Route path="*" element={<Entrar />} />
      </Routes>
    );
  if (!aprovacao) return <Abertura />;
  if (aprovacao === 'termos') return <AceiteTermos onPronto={() => setAprovacao('liberado')} />;
  if (aprovacao !== 'liberado')
    return (
      <Routes>
        <Route path="/termos" element={<Termos />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="*" element={<EmAnalise recusado={aprovacao === 'recusado'} />} />
      </Routes>
    );
  return (
    <>
    <MarcarAcesso />
    <ConvitePendente />
    <TimePendente />
    <ColabPendente />
    <SeguirPendente />
    <PapelDeParede />
    <Routes>
      <Route element={<ComMenu />}>
        <Route path="/" element={<Inicio />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/jogos" element={<Navigate to="/agenda" replace />} />
        <Route path="/jogo/:id" element={<JogoDetalhe />} />
        <Route path="/jogo/:id/editar" element={<LancarJogo key="editar" />} />
        <Route path="/lancar" element={<LancarJogo />} />
        <Route path="/times" element={<Times />} />
        <Route path="/times/:id" element={<TimeDetalhe />} />
        <Route path="/campeonato/:id" element={<CampeonatoDetalhe />} />
        <Route path="/seguindo/:id" element={<Seguido />} />
        <Route path="/jogador/:id" element={<PerfilJogador />} />
        <Route path="/conta" element={<Conta />} />
        <Route path="/tecnico/atletas" element={<MeusAtletas />} />
        <Route path="/tecnico/acompanhamento" element={<Acompanhamento />} />
        <Route path="/jogo/:id/convocacao" element={<Convocacao />} />
        <Route path="/times/:id/retrospectiva" element={<Retrospectiva modo="time" />} />
        <Route path="/times/:id/relatorio" element={<Relatorio />} />
        <Route path="/jogador/:id/retrospectiva" element={<Retrospectiva modo="atleta" />} />
        <Route path="/jogador/:id/temporada" element={<MinhaTemporada />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/planos" element={<Planos />} />
        <Route path="/jogador/:id/card" element={<CardDoCraque />} />
        <Route path="/jogador/:id/estatisticas-pro" element={<EstatisticasPro />} />
        <Route path="/jogador/:id/conquistas" element={<Navigate to=".." relative="path" replace />} />
        <Route path="/jogador/:id/diario" element={<DiarioLista />} />
        <Route path="/jogo/:jogoId/diario/:jogadorId" element={<DiarioJogo />} />
        <Route path="/conta/privacidade" element={<PrivacidadeConfig />} />
        <Route path="/colaborar/:codigo" element={<Colaborar />} />
      </Route>
      <Route path="/jogador/novo" element={<EditarJogador />} />
      <Route path="/jogador/:id/editar" element={<EditarJogador />} />
      <Route path="/times/novo" element={<NovoTime />} />
      <Route path="/nova-senha" element={<NovaSenha />} />
      <Route path="/termos" element={<Termos />} />
      <Route path="/privacidade" element={<Privacidade />} />
      <Route path="/instalar" element={<Instalar />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}

export default function App() {
  if (!configurado) {
    return (
      <main className="tela sem-menu" style={{ paddingTop: 40 }}>
        <h1>Falta configurar o Supabase</h1>
        <p className="muted">
          Crie o arquivo <code>.env.local</code> com <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> (veja <code>.env.example</code>) e reinicie o app.
        </p>
      </main>
    );
  }
  return (
    <div className="app">
      <AberturaAnimada />
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<Abertura />}><Rotas /></Suspense>
        </BrowserRouter>
      </AuthProvider>
    </div>
  );
}
