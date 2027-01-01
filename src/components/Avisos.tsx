import { useEffect, useState } from 'react';
import { Botao } from './Botao';
import { Ic } from './Icone';
import { avisosLigados, avisosSuportados, desligarAvisos, ligarAvisos } from '../lib/avisos';
import { digitalLigada, temDigital } from '../lib/digital';
import { ligarSomAbertura, somAberturaLigado } from '../lib/somAbertura';
import { escolherVibracao, nivelVibracao, vibrar, type NivelVibracao } from '../lib/vibrar';

const DISPENSA = 'craque:avisos-dispensado';
const dispensado = () => { try { return localStorage.getItem(DISPENSA) === '1'; } catch { return false; } };

/** Convite para ligar os avisos (Início). Só aparece depois que a pergunta da digital já foi resolvida: um aviso por vez. */
export function ConviteAvisos() {
  const [mostrar, setMostrar] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!avisosSuportados() || avisosLigados() || dispensado() || Notification.permission === 'denied') return;
    let digitalResolvida = digitalLigada();
    try { digitalResolvida ||= localStorage.getItem('craque:digital-dispensado') === '1'; } catch { /* */ }
    if (digitalResolvida) setMostrar(true);
    else temDigital().then((t) => setMostrar(!t));
  }, []);
  if (!mostrar) return msg ? <p className="aviso">{msg}</p> : null;
  return (
    <section className="cartao pilha convite-digital">
      <div className="linha" style={{ gap: 12 }}>
        <span className="convite-digital-ic"><Ic n="sino" t={24} /></span>
        <div className="cresce"><b>Receber avisos dos jogos?</b><p className="muted small">Véspera do jogo, lembrete do placar e curtidas da família.</p></div>
      </div>
      <div className="grade-2">
        <button className="btn btn-fantasma" onClick={() => { try { localStorage.setItem(DISPENSA, '1'); } catch { /* */ } setMostrar(false); }}>Agora não</button>
        <button className="btn btn-primario" onClick={async () => {
          try { await ligarAvisos(); setMostrar(false); setMsg('Pronto! Você vai receber os avisos dos jogos.'); }
          catch (e) { setMostrar(false); setMsg((e as Error).message); }
        }}>Ativar</button>
      </div>
    </section>
  );
}

/** Perfil: ligar ou desligar os avisos neste aparelho. */
export function ConfigAvisos() {
  const [ligado, setLigado] = useState(avisosLigados());
  const [msg, setMsg] = useState<string | null>(null);
  if (!avisosSuportados()) return null;
  return (
    <section className="cartao pilha">
      <h3 className="linha" style={{ gap: 8 }}><Ic n="sino" /> Avisos no celular</h3>
      <p className="muted small">{ligado ? 'Ligados neste celular: véspera do jogo, lembrete do placar e curtidas da família.' : 'Desligados neste celular.'}</p>
      {ligado
        ? <button className="btn btn-contorno" onClick={async () => { await desligarAvisos(); setLigado(false); setMsg('Avisos desligados.'); }}>Desligar avisos</button>
        : <button className="btn btn-primario" onClick={async () => { try { await ligarAvisos(); setLigado(true); setMsg('Avisos ligados.'); } catch (e) { setMsg((e as Error).message); } }}>Ligar avisos</button>}
      {msg && <p className="small">{msg}</p>}
    </section>
  );
}

/** Som da torcida ao tocar na abertura do app (fica guardado neste aparelho). */
export function ConfigSomAbertura() {
  const [ligado, setLigado] = useState(somAberturaLigado);
  return (
    <section className="cartao pilha" style={{ gap: 6 }}>
      <label className="aceite">
        <input type="checkbox" checked={ligado} onChange={(e) => { ligarSomAbertura(e.target.checked); setLigado(e.target.checked); }} />
        <span><b>Som da torcida na abertura</b>: ao tocar na tela de abertura, a torcida comemora. Vale para este aparelho.</span>
      </label>
    </section>
  );
}

const NIVEIS: [NivelVibracao, string][] = [['desligada', 'Desligada'], ['suave', 'Suave'], ['media', 'Média']];
/** Perfil: força da vibração ao tocar (fica guardada neste aparelho). */
export function ConfigVibracao() {
  const [nivel, setNivel] = useState(nivelVibracao);
  return (
    <section className="cartao pilha" style={{ gap: 10 }}>
      <b>Vibração</b>
      <div className="chips" role="group" aria-label="Vibração">
        {NIVEIS.map(([k, v]) => (
          <Botao key={k} className="chip" aria-pressed={nivel === k} vibra={false}
            onClick={() => { escolherVibracao(k); setNivel(k); vibrar('toque'); }}>{v}</Botao>
        ))}
      </div>
      <p className="muted small">Ao tocar nos botões. Vale para este aparelho; alguns celulares não vibram pelo navegador.</p>
    </section>
  );
}
