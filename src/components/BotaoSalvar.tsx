import { Botao } from './Botao';

export type EstadoSalvar = 'parado' | 'salvando' | 'salvo' | 'falhou';

/** Salvar com resposta na hora: "Salvando…" ao tocar e verde "Jogo salvo" só quando o banco confirma. Quem salva cuida da vibração. */
export function BotaoSalvar({ texto, estado, onSalvar }: { texto: string; estado: EstadoSalvar; onSalvar: () => void }) {
  const ocupado = estado === 'salvando' || estado === 'salvo';
  return (
    <>
      <Botao className={`btn btn-primario btn-salvar ${estado}`} vibra={false} aria-disabled={ocupado} onClick={() => { if (!ocupado) onSalvar(); }}>
        {estado === 'salvando' && <i className="salvar-roda" aria-hidden="true" />}
        {estado === 'salvo' && <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
        {estado === 'salvando' ? 'Salvando…' : estado === 'salvo' ? 'Jogo salvo' : estado === 'falhou' ? 'Tentar de novo' : texto}
      </Botao>
      <span className="so-leitor" role="status">{estado === 'salvando' ? 'Salvando…' : estado === 'salvo' ? 'Jogo salvo' : ''}</span>
    </>
  );
}
