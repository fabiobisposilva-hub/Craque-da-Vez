import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { linkDoPapel } from '../lib/papel';
import { lerJogadorAtivo } from '../lib/ativo';

/**
 * Início: só a logo (marca-d'água). Depois de tocar no jogador, todas as telas mostram o papel de parede
 * que ESTA pessoa escolheu para ele (o jogador ativo). Cada usuário vê só o seu.
 */
/** Páginas abertas (enviadas para quem ainda não usa o app): só a logo, nunca a foto de um atleta. */
const PAGINAS_ABERTAS = ['/instalar', '/termos', '/privacidade'];

function alvoDaRota(caminho: string): string | null {
  if (caminho === '/') { try { return sessionStorage.getItem('craque:inicio-atleta') ? lerJogadorAtivo() : null; } catch { return null; } }
  if (caminho.startsWith('/seguindo/')) return null; // a tela do atleta seguido mostra o papel dele
  if (PAGINAS_ABERTAS.some((p) => caminho === p || caminho.startsWith(p + '/'))) return null;
  if (caminho === '/lancar' || /^\/jogo\/[^/]+\/editar$/.test(caminho)) return null; // formulário: fundo liso, sem a foto
  const m = caminho.match(/^\/jogador\/([0-9a-f-]{36})/);
  return m ? m[1] : lerJogadorAtivo();
}

/** Imagem de fundo atrás da tela inteira, com camada escura para leitura. Cada pessoa escolhe a sua. */
export function PapelDeParede() {
  const { pathname } = useLocation();
  const [ativo, setAtivo] = useState(lerJogadorAtivo);
  const [, setVez] = useState(0);
  useEffect(() => {
    const ouvir = () => { setAtivo(lerJogadorAtivo()); setVez((v) => v + 1); };
    window.addEventListener('craque:jogador-ativo', ouvir);
    return () => window.removeEventListener('craque:jogador-ativo', ouvir);
  }, []);
  const alvo = ativo === undefined ? null : alvoDaRota(pathname);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const carregar = () => {
      if (!alvo) return setUrl(null);
      linkDoPapel(alvo).then((u) => vivo && setUrl(u));
    };
    carregar();
    window.addEventListener('craque:papel', carregar);
    return () => { vivo = false; window.removeEventListener('craque:papel', carregar); };
  }, [alvo]);

  useEffect(() => {
    document.body.classList.toggle('com-papel', !!url);
    return () => document.body.classList.remove('com-papel');
  }, [url]);

  if (!url) return null;
  return (
    <>
      <div className="papel-de-parede" style={{ backgroundImage: `url(${url})` }} aria-hidden="true" />
      <div className="papel-de-parede-veu" aria-hidden="true" />
    </>
  );
}
