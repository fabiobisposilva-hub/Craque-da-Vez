import { useState } from 'react';
import { Escudo } from './Comuns';

const chave = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Campo "Adversário" com sugestões dos times que já têm escudo (catálogo e escudos das famílias).
 * A pessoa toca numa sugestão ou continua escrevendo o nome que quiser.
 */
export function CampoAdversario({ valor, onChange, comEscudo }: {
  valor: string; onChange: (v: string) => void; comEscudo: { nome: string; escudo_url: string }[];
}) {
  const [aberto, setAberto] = useState(false);
  const t = chave(valor);
  const unicos = new Map<string, { nome: string; escudo_url: string }>();
  for (const x of comEscudo) if (x.escudo_url && !unicos.has(chave(x.nome))) unicos.set(chave(x.nome), x);
  const sugestoes = t.length < 1 ? [] : [...unicos.values()]
    .filter((x) => chave(x.nome).includes(t) && chave(x.nome) !== t)
    .sort((a, b) => Number(!chave(a.nome).startsWith(t)) - Number(!chave(b.nome).startsWith(t)) || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 6);
  return (
    <div className="campo-adv">
      <input id="lj-adv" required autoComplete="off" value={valor} placeholder="Digite o nome do time"
        onChange={(e) => { onChange(e.target.value); setAberto(true); }}
        onFocus={() => setAberto(true)} onBlur={() => setTimeout(() => setAberto(false), 150)} />
      {aberto && sugestoes.length > 0 && (
        <ul className="sugestoes" role="listbox" aria-label="Times com escudo">
          {sugestoes.map((s) => (
            <li key={s.nome} role="option" aria-selected="false">
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(s.nome); setAberto(false); }}>
                <Escudo nome={s.nome} url={s.escudo_url} tamanho={32} />
                <span>{s.nome}</span>
              </button>
            </li>
          ))}
          <li className="sugestoes-dica">Não achou? Continue escrevendo o nome.</li>
        </ul>
      )}
    </div>
  );
}
