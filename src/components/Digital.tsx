import { useEffect, useState } from 'react';
import { Ic } from './Icone';
import { ativarDigital, desligarDigital, digitalLigada, entrarComDigital, temDigital } from '../lib/digital';
import { supabase } from '../lib/supabase';

/** Botão "Entrar com digital" (tela de entrada). Aparece quando o aparelho já tem a digital ligada. */
export function BotaoEntrarDigital() {
  const [mostrar, setMostrar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { temDigital().then((t) => setMostrar(t && digitalLigada())); }, []);
  if (!mostrar) return null;
  return (
    <>
      <button type="button" className="btn btn-primario btn-digital" disabled={ocupado} onClick={async () => {
        setOcupado(true); setErro(null);
        try { await entrarComDigital(); } catch (e) { const m = (e as Error).message; if (m !== 'Cancelado.') setErro(m); } finally { setOcupado(false); }
      }}><Ic n="digital" t={22} /> {ocupado ? 'Confirmando…' : 'Entrar com digital'}</button>
      {erro && <div className="erro">{erro}</div>}
    </>
  );
}

/** Convite para ligar a digital (Início, depois de entrar com senha). Some se a pessoa disser "Agora não". */
export function ConviteDigital() {
  const [mostrar, setMostrar] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let dispensou = false;
    try { dispensou = localStorage.getItem('craque:digital-dispensado') === '1'; } catch { /* */ }
    if (dispensou || digitalLigada()) return;
    temDigital().then(setMostrar);
  }, []);
  if (!mostrar) return msg ? <p className="aviso">{msg}</p> : null;
  return (
    <section className="cartao pilha convite-digital">
      <div className="linha" style={{ gap: 12 }}>
        <span className="convite-digital-ic"><Ic n="digital" t={26} /></span>
        <div className="cresce"><b>Entrar com digital da próxima vez?</b><p className="muted small">Mais rápido que a senha. A digital fica só no seu celular.</p></div>
      </div>
      <div className="grade-2">
        <button className="btn btn-fantasma" onClick={() => { try { localStorage.setItem('craque:digital-dispensado', '1'); } catch { /* */ } setMostrar(false); }}>Agora não</button>
        <button className="btn btn-primario" onClick={async () => {
          try { await ativarDigital(); setMostrar(false); setMsg('Pronto! Da próxima vez é só usar a digital.'); }
          catch (e) { const m = (e as Error).message; if (m !== 'Cancelado.') setMsg(m); }
        }}>Ativar</button>
      </div>
    </section>
  );
}

/** Perfil: ligar ou desligar a entrada com digital neste aparelho. */
export function ConfigDigital() {
  const [tem, setTem] = useState(false);
  const [ligada, setLigada] = useState(digitalLigada());
  const [qtd, setQtd] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    temDigital().then(setTem);
    supabase.from('chaves_acesso').select('id', { count: 'exact', head: true }).then(({ count }) => setQtd(count ?? 0));
  }, [ligada]);
  if (!tem && !qtd) return null;
  return (
    <section className="cartao pilha">
      <h3 className="linha" style={{ gap: 8 }}><Ic n="digital" /> Entrar com digital</h3>
      <p className="muted small">{ligada ? 'Ligada neste celular.' : qtd ? `Ligada em ${qtd} aparelho${qtd > 1 ? 's' : ''}.` : 'Entre sem digitar a senha, usando a digital ou o rosto.'}</p>
      {tem && !ligada && <button className="btn btn-primario" onClick={async () => { try { await ativarDigital(); setLigada(true); setMsg('Digital ligada.'); } catch (e) { const m = (e as Error).message; if (m !== 'Cancelado.') setMsg(m); } }}>Ativar digital</button>}
      {(ligada || qtd > 0) && <button className="btn btn-contorno" onClick={async () => { await desligarDigital(); setLigada(false); setQtd(0); setMsg('Digital desligada em todos os aparelhos.'); }}>Desligar digital</button>}
      {msg && <p className="small">{msg}</p>}
    </section>
  );
}
