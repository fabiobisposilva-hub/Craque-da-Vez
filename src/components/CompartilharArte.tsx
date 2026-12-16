import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './Icone';
import { Erro } from './Comuns';
import { AjustarFoto } from './AjustarFoto';
import { ApagarRecorte } from './ApagarRecorte';
import { compartilharImagem } from '../lib/cartaoJogo';
import { mensagemDeErro } from '../lib/supabase';

/**
 * Botão que monta uma arte com a foto que o pai escolher (a original, da galeria) e abre o compartilhar.
 * A foto é usada só no celular: não é enviada para o servidor.
 */
export function CompartilharArte({ rotulo, classe = 'btn btn-fantasma btn-pequeno', fotoSugerida, montar, recortar, nomeArquivo, formato = 'retrato' }: {
  rotulo: React.ReactNode; classe?: string; fotoSugerida?: string | null; nomeArquivo: string;
  /** como a pessoa enquadra a foto: a arte inteira (retrato) ou o círculo do convite */
  formato?: 'retrato' | 'circulo';
  montar: (foto: Blob | null) => Promise<{ imagem: Blob; texto: string }>;
  /** se existir, a foto escolhida é recortada (sem fundo) no celular e a arte é montada com o recorte */
  recortar?: (recorte: Blob) => Promise<{ imagem: Blob; texto: string }>;
}) {
  const [aberto, setAberto] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // arte pronta: o celular só deixa abrir o "Compartilhar" logo depois de um toque,
  // então primeiro monta e mostra a prévia, e o compartilhar sai do toque no botão
  const [ajustar, setAjustar] = useState<Blob | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [pronta, setPronta] = useState<{ imagem: Blob; texto: string; url: string } | null>(null);
  const [etapa, setEtapa] = useState<string | null>(null);
  const [revisar, setRevisar] = useState<Blob | null>(null);
  const [usouRecorte, setUsouRecorte] = useState(false);

  function fechar() {
    if (pronta) URL.revokeObjectURL(pronta.url);
    setPronta(null); setAberto(false); setErro(null); setCopiado(false); setRevisar(null);
    // nada fica no celular: apaga a ferramenta de recorte e libera a memória
    if (usouRecorte) { setUsouRecorte(false); import('../lib/recorte').then((m) => m.limparRecorte()).catch(() => {}); }
  }
  /** foto escolhida: recorta (se a arte usa recorte) ou abre o ajuste */
  function escolhida(f: Blob) {
    if (!recortar) { setAjustar(f); return; }
    void recortarFoto(f);
  }
  async function recortarFoto(f: Blob) {
    setGerando(true); setErro(null); setUsouRecorte(true);
    try {
      const { recortarPessoa } = await import('../lib/recorte');
      const r = await recortarPessoa(f, (fase, pct) => setEtapa(fase === 'baixando'
        ? `Baixando a ferramenta de recorte${pct ? ` (${pct}%)` : ''}…`
        : 'Recortando a foto…'));
      setRevisar(r);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally { setGerando(false); setEtapa(null); }
  }
  async function montarRecorte(r: Blob) {
    setRevisar(null); setGerando(true); setErro(null);
    try {
      const { imagem, texto } = await recortar!(r);
      setPronta({ imagem, texto, url: URL.createObjectURL(imagem) });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally { setGerando(false); }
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
    // o link vai junto no texto; e fica copiado, porque o WhatsApp (principalmente no iPhone) às vezes tira o texto da imagem
    if (/https?:\/\//.test(pronta.texto)) { try { await navigator.clipboard?.writeText(pronta.texto); setCopiado(true); } catch { /* sem área de transferência */ } }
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
    try { escolhida(await (await fetch(fotoSugerida!)).blob()); } catch { setErro('Não consegui abrir essa foto. Escolha da galeria.'); }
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
            {revisar ? (
              <ApagarRecorte recorte={revisar} onCancelar={() => setRevisar(null)} onPronto={(b) => void montarRecorte(b)} />
            ) : pronta ? (
              <>
                <h3>Arte pronta!</h3>
                <img src={pronta.url} alt="Prévia da arte" style={{ width: '100%', maxHeight: '55vh', objectFit: 'contain', borderRadius: 12 }} />
                {/https?:\/\//.test(pronta.texto) ? (
                  <>
                    <button type="button" className="btn btn-primario" onClick={compartilhar}><Ic n="whatsapp" t={18} /> Enviar a arte com o link</button>
                    <p className="aviso small" style={{ textAlign: 'center' }}>O link já fica <b>copiado</b>. Se no WhatsApp a arte chegar sem o link, é só <b>colar na conversa</b> (segure o dedo e toque em Colar): a pessoa toca no link e abre o app.</p>
                    <button type="button" className="btn btn-fantasma" onClick={enviarLink}><Ic n="compartilhar" t={18} /> Enviar só o link</button>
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
            <p className="muted small">{recortar
              ? 'Escolha uma foto do atleta de corpo inteiro. O app tira o fundo sozinho, aqui no seu celular: a foto não é enviada para ninguém.'
              : 'Use a foto original da galeria: a arte sai nítida. A foto fica só no seu celular.'}</p>
            {gerando ? <p className="muted" style={{ textAlign: 'center' }}>{etapa ?? 'Montando a arte…'}</p> : (
              <>
                <label className="btn btn-primario" style={{ cursor: 'pointer' }}>
                  <Ic n="imagem" t={18} /> Escolher da galeria
                  <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolhida(f); }} />
                </label>
                {fotoSugerida && <button type="button" className="btn btn-fantasma" onClick={daSugerida}><Ic n="trofeu" t={18} /> Usar a foto do troféu</button>}
                <button type="button" className="btn btn-fantasma" onClick={() => usar(null)}>Sem foto</button>
                <button type="button" className="btn btn-fantasma" onClick={fechar}>Cancelar</button>
                {recortar && <p className="muted small" style={{ textAlign: 'center' }}>Na primeira vez o app baixa a ferramenta de recorte (cerca de 65 MB) e apaga tudo ao fechar. Prefira o Wi-Fi.</p>}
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
