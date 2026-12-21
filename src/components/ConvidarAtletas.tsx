import { useState } from 'react';
import { Ic } from './Icone';
import { linkDoTime } from '../lib/supabase';

/** Botões do técnico para mandar o convite do time. */
export function ConvidarAtletas({ nome, codigo, compacto }: { nome: string; codigo: string; compacto?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const link = linkDoTime(codigo);
  const texto = `⚽ O ${nome} agora está no Craque da Vez!\n\nToque no link para colocar seu filho no time e acompanhar jogos, gols e assistências:\n${link}\n\nCódigo do time: ${codigo}`;
  async function enviar() {
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch { return; } }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  }
  if (compacto) return <button type="button" className="btn btn-fantasma btn-pequeno" onClick={enviar}><Ic n="whatsapp" /> Convidar</button>;
  return (
    <div className="grade-2" style={{ marginTop: 10 }}>
      <button type="button" className="btn btn-primario" onClick={enviar}><Ic n="whatsapp" /> Convidar pelo WhatsApp</button>
      <button type="button" className="btn btn-fantasma" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* */ } }}>{copiado ? 'Link copiado ✓' : 'Copiar link'}</button>
    </div>
  );
}
