import { useState } from 'react';
import { Ic } from './Icone';
import { Erro } from './Comuns';
import { compartilharImagem } from '../lib/cartaoJogo';
import { mensagemDeErro } from '../lib/supabase';

/**
 * Botão que monta uma arte com a foto que o pai escolher (a original, da galeria) e abre o compartilhar.
 * A foto é usada só no celular: não é enviada para o servidor.
 */
export function CompartilharArte({ rotulo, classe = 'btn btn-fantasma btn-pequeno', fotoSugerida, montar, nomeArquivo }: {
  rotulo: React.ReactNode; classe?: string; fotoSugerida?: string | null; nomeArquivo: string;
  montar: (foto: Blob | null) => Promise<{ imagem: Blob; texto: string }>;
}) {
  const [aberto, setAberto] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function usar(foto: Blob | null) {
    setGerando(true); setErro(null);
    try {
      const { imagem, texto } = await montar(foto);
      await compartilharImagem(imagem, nomeArquivo, texto);
      setAberto(false);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setErro(mensagemDeErro(e));
    } finally { setGerando(false); }
  }
  async function daSugerida() {
    try { usar(await (await fetch(fotoSugerida!)).blob()); } catch { setErro('Não consegui abrir essa foto. Escolha da galeria.'); }
  }

  return (
    <>
      <button type="button" className={classe} onClick={() => setAberto(true)}>{rotulo}</button>
      {aberto && (
        <div className="ajustar-foto" role="dialog" aria-modal="true" aria-label="Escolher foto da arte" onClick={() => !gerando && setAberto(false)}>
          <div className="cartao pilha" style={{ width: 'min(92vw, 380px)', gap: 10 }} onClick={(e) => e.stopPropagation()}>
            <h3>Qual foto usar?</h3>
            <p className="muted small">Use a foto original da galeria: a arte sai nítida. A foto fica só no seu celular.</p>
            {gerando ? <p className="muted" style={{ textAlign: 'center' }}>Montando a arte…</p> : (
              <>
                <label className="btn btn-primario" style={{ cursor: 'pointer' }}>
                  <Ic n="imagem" t={18} /> Escolher da galeria
                  <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) usar(f); }} />
                </label>
                {fotoSugerida && <button type="button" className="btn btn-fantasma" onClick={daSugerida}><Ic n="trofeu" t={18} /> Usar a foto do troféu</button>}
                <button type="button" className="btn btn-fantasma" onClick={() => usar(null)}>Sem foto</button>
                <button type="button" className="btn btn-fantasma" onClick={() => setAberto(false)}>Cancelar</button>
              </>
            )}
            <Erro msg={erro} />
          </div>
        </div>
      )}
    </>
  );
}
