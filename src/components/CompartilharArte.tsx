import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './Icone';
import { Erro } from './Comuns';
import { AjustarFoto } from './AjustarFoto';
import { compartilharImagem } from '../lib/cartaoJogo';
import { mensagemDeErro } from '../lib/supabase';

/**
 * Botão que monta uma arte com a foto que o pai escolher (a original, da galeria) e abre o compartilhar.
 * A foto é usada só no celular: não é enviada para o servidor.
 */
export function CompartilharArte({ rotulo, classe = 'btn btn-fantasma btn-pequeno', fotoSugerida, montar, nomeArquivo, formato = 'retrato' }: {
  rotulo: React.ReactNode; classe?: string; fotoSugerida?: string | null; nomeArquivo: string;
  /** como a pessoa enquadra a foto: a arte inteira (retrato) ou o círculo do convite */
  formato?: 'retrato' | 'circulo';
  montar: (foto: Blob | null) => Promise<{ imagem: Blob; texto: string }>;
}) {
  const [aberto, setAberto] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // arte pronta: o celular só deixa abrir o "Compartilhar" logo depois de um toque,
  // então primeiro monta e mostra a prévia, e o compartilhar sai do toque no botão
  const [ajustar, setAjustar] = useState<Blob | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [pronta, setPronta] = useState<{ imagem: Blob; texto: string; url: string } | null>(null);

  function fechar() {
    if (pronta) URL.revokeObjectURL(pronta.url);
    setPronta(null); setAberto(false); setErro(null); setCopiado(false);
  }
  async function usar(foto: Blob | null) {
    setGerando(true); setErro(null);
    try {
      const { imagem, texto } = await montar(foto);
      setPronta({ imagem, texto, url: URL.createObjectURL(imagem) });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally { setGerando(false); }
  }
  async function compartilhar() {
    if (!pronta) return;
    setErro(null);
    // alguns apps (WhatsApp no Android) às vezes não levam o texto junto com a imagem: deixa copiado
    try { await compartilharImagem(pronta.imagem, nomeArquivo, pronta.texto); fechar(); }
    catch (e) { if ((e as Error)?.name !== 'AbortError') setErro(mensagemDeErro(e)); }
  }
  // só a mensagem: no WhatsApp o link chega clicável, com a prévia da logo
  async function enviarLink() {
    if (!pronta) return;
    setErro(null);
    try {
      if (navigator.share) await navigator.share({ text: pronta.texto });
      else { await navigator.clipboard.writeText(pronta.texto); setCopiado(true); }
    } catch (e) { if ((e as Error)?.name !== 'AbortError') setErro(mensagemDeErro(e)); }
  }
  function salvar() {
    if (!pronta) return;
    const a = document.createElement('a'); a.href = pronta.url; a.download = nomeArquivo; document.body.appendChild(a); a.click(); a.remove();
  }
  async function daSugerida() {
    try { setAjustar(await (await fetch(fotoSugerida!)).blob()); } catch { setErro('Não consegui abrir essa foto. Escolha da galeria.'); }
  }

  return (
    <>
      <button type="button" className={classe} onClick={() => setAberto(true)}>{rotulo}</button>
      {ajustar && (
        <AjustarFoto arquivo={ajustar} formato={formato} saida={formato === 'circulo' ? 840 : 1080}
          titulo={formato === 'circulo' ? 'Ajuste a foto no círculo' : 'Ajuste a foto da arte'} confirmar="Montar arte"
          onCancelar={() => setAjustar(null)} onPronto={(f) => { setAjustar(null); usar(f); }} />
      )}
      {aberto && !ajustar && createPortal(
        <div className="ajustar-foto" role="dialog" aria-modal="true" aria-label="Escolher foto da arte" onClick={() => !gerando && fechar()}>
          <div className="cartao pilha" style={{ width: 'min(92vw, 380px)', gap: 10, maxHeight: '92vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            {pronta ? (
              <>
                <h3>Arte pronta!</h3>
                <img src={pronta.url} alt="Prévia da arte" style={{ width: '100%', maxHeight: '55vh', objectFit: 'contain', borderRadius: 12 }} />
                {/https?:\/\//.test(pronta.texto) ? (
                  <>
                    <p className="muted small" style={{ textAlign: 'center' }}>Mande em duas partes: primeiro o link (a pessoa toca e já cai no app), depois a arte.</p>
                    <button type="button" className="btn btn-primario" onClick={enviarLink}><Ic n="whatsapp" t={18} /> 1. Enviar o convite com link</button>
                    <button type="button" className="btn btn-fantasma" onClick={compartilhar}><Ic n="compartilhar" t={18} /> 2. Enviar a arte</button>
                  </>
                ) : <button type="button" className="btn btn-primario" onClick={compartilhar}><Ic n="compartilhar" t={18} /> Compartilhar</button>}
                <button type="button" className="btn btn-fantasma" onClick={salvar}>Salvar no celular</button>
                {/https?:\/\//.test(pronta.texto) && (
                  <button type="button" className="btn btn-fantasma" onClick={() => navigator.clipboard?.writeText(pronta.texto).then(() => setCopiado(true)).catch(() => {})}>
                    {copiado ? 'Mensagem com o link copiada' : 'Copiar mensagem com o link'}
                  </button>
                )}
                <button type="button" className="btn btn-fantasma" onClick={() => { URL.revokeObjectURL(pronta.url); setPronta(null); }}>Trocar a foto</button>
                <button type="button" className="btn btn-fantasma" onClick={fechar}>Fechar</button>
              </>
            ) : <>
            <h3>Qual foto usar?</h3>
            <p className="muted small">Use a foto original da galeria: a arte sai nítida. A foto fica só no seu celular.</p>
            {gerando ? <p className="muted" style={{ textAlign: 'center' }}>Montando a arte…</p> : (
              <>
                <label className="btn btn-primario" style={{ cursor: 'pointer' }}>
                  <Ic n="imagem" t={18} /> Escolher da galeria
                  <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setAjustar(f); }} />
                </label>
                {fotoSugerida && <button type="button" className="btn btn-fantasma" onClick={daSugerida}><Ic n="trofeu" t={18} /> Usar a foto do troféu</button>}
                <button type="button" className="btn btn-fantasma" onClick={() => usar(null)}>Sem foto</button>
                <button type="button" className="btn btn-fantasma" onClick={fechar}>Cancelar</button>
              </>
            )}
            </>}
            <Erro msg={erro} />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
