import { Botao } from './Botao';
import { vibrar } from '../lib/vibrar';
import { Ic } from './Icone';
import { problemaDaSenha, REGRA_SENHA } from '../lib/senha';
import { useNavigate } from 'react-router-dom';
import { iniciais, type Jogador } from '../lib/tipos';

export function Topo({ titulo, voltar = true, children }: { titulo: string; voltar?: boolean; children?: React.ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="topo">
      {voltar && (
        <button className="voltar" onClick={() => nav(-1)} aria-label="Voltar">
          ←
        </button>
      )}
      <h1>{titulo}</h1>
      {children}
    </header>
  );
}

export function Avatar({ jogador, grande, numero }: { jogador: Pick<Jogador, 'nome' | 'foto_link'>; grande?: boolean; numero?: number | null }) {
  return (
    <div className={'avatar' + (grande ? ' grande' : '')}>
      {jogador.foto_link ? <img src={jogador.foto_link} alt="" /> : numero != null && !grande ? numero : iniciais(jogador.nome)}
    </div>
  );
}

/** Escudo de time ou adversário: a imagem, ou as iniciais na cor do time. */
export function Escudo({ nome, url, cor, tamanho = 56 }: { nome: string; url?: string | null; cor?: string | null; tamanho?: number }) {
  const fundo = cor ?? 'var(--surface-2)';
  const claro = ['#FFFFFF', '#FFC928'].includes((cor ?? '').toUpperCase());
  return (
    <div className="escudo" style={{ width: tamanho, height: tamanho, background: url ? 'var(--surface-2)' : fundo, color: claro ? '#01162C' : '#fff', fontSize: tamanho * 0.34 }} aria-hidden="true">
      {url ? <img src={url} alt="" /> : nome.trim().slice(0, 2).toUpperCase()}
    </div>
  );
}

/** Botão que abre a galeria/câmera do celular para escolher uma imagem. */
export function EscolherImagem({ id, onArquivo, children, className = 'btn btn-fantasma btn-pequeno', desativado }: {
  id: string; onArquivo: (f: File) => void; children: React.ReactNode; className?: string; desativado?: boolean;
}) {
  return (
    <label htmlFor={id} className={className} style={{ cursor: desativado ? 'default' : 'pointer', opacity: desativado ? 0.6 : 1 }}>
      {children}
      <input id={id} type="file" accept="image/*" hidden disabled={desativado}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onArquivo(f); }} />
    </label>
  );
}

/** V/E/D do jogo, ou "Em andamento" quando o resultado final ainda não foi salvo. */
export function ResultadoDoJogo({ jogo }: { jogo: { resultado: 'V' | 'E' | 'D'; encerrado?: boolean; data_hora: string } }) {
  if (jogo.encerrado === false && new Date(jogo.data_hora).getTime() <= Date.now())
    return <span className="res res-andamento" title="Em andamento" aria-label="Em andamento"><Ic n="relogio" t={16} /></span>;
  return <Resultado r={jogo.resultado} />;
}

export function Resultado({ r }: { r: 'V' | 'E' | 'D' }) {
  const nome = r === 'V' ? 'Vitória' : r === 'E' ? 'Empate' : 'Derrota';
  return (
    <span className={'res res-' + r} title={nome} aria-label={nome}>
      {r}
    </span>
  );
}

export function Erro({ msg }: { msg: string | null }) {
  return msg ? (
    <div className="erro" role="alert">
      {msg}
    </div>
  ) : null;
}

/** Menos e mais. `bloqueio` devolve um aviso curto quando o novo valor não pode: o número não muda e vibra como erro. */
export function Contador({ valor, onChange, max, rotulo, bloqueio, onBloqueio }: {
  valor: number; onChange: (n: number) => void; max?: number; rotulo: string;
  bloqueio?: (n: number) => string | null; onBloqueio?: (aviso: string | null) => void;
}) {
  function mudar(n: number) {
    if (n < 0 || (max != null && n > max)) return;
    const aviso = bloqueio?.(n) ?? null;
    vibrar(aviso ? 'erro' : 'toque');
    onBloqueio?.(aviso);
    if (!aviso) onChange(n);
  }
  return (
    <div className="contador" role="group" aria-label={rotulo}>
      <Botao vibra={false} onClick={() => mudar(valor - 1)} aria-label={`Diminuir ${rotulo}`}>−</Botao>
      <b className="num" aria-live="polite">{valor}</b>
      <Botao vibra={false} onClick={() => mudar(valor + 1)} aria-label={`Aumentar ${rotulo}`}>+</Botao>
    </div>
  );
}

export function dataCurta(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
}

/** Etiqueta do tipo de jogo: campeonato (com nome e fase), amistoso ou treino. */
export function TipoJogo({ jogo, campeonato }: {
  jogo: { tipo: 'amistoso' | 'treino' | 'pelada' | 'campeonato'; fase: string | null };
  campeonato?: { nome: string } | null;
}) {
  const fases: Record<string, string> = { grupos: 'Grupos', oitavas: 'Oitavas', quartas: 'Quartas', semifinal: 'Semifinal', terceiro: 'Disputa de 3º e 4º', final: 'Final' };
  if (jogo.tipo === 'campeonato')
    return (
      <span className="tipo-jogo tipo-campeonato">
        <Ic n="trofeu" t={14} /> {campeonato?.nome ?? 'Campeonato'}{jogo.fase ? ` · ${fases[jogo.fase] ?? jogo.fase}` : ''}
      </span>
    );
  if (jogo.tipo === 'treino') return <span className="tipo-jogo tipo-treino"><Ic n="apito" t={14} /> Treino</span>;
  if (jogo.tipo === 'pelada') return <span className="tipo-jogo tipo-treino"><Ic n="bola" t={14} /> Pelada</span>;
  return <span className="tipo-jogo tipo-amistoso"><Ic n="usuarios" t={14} /> Amistoso</span>;
}

/** Quem fez o app (um lugar só para o texto). */
export function QuemFez() {
  return <p className="quem-fez">Desenvolvido por <b>Miguel</b> e <b>Fábio Bispo</b></p>;
}

/** Rodapé com créditos e links legais. */
export function Rodape() {
  const ano = new Date().getFullYear();
  return (
    <footer className="rodape">
      <p className="rodape-marca">Craque da Vez <span>· Hoje o destaque é você</span></p>
      <QuemFez />
      <p><a className="rodape-zap" href="https://wa.me/5561992195242" target="_blank" rel="noopener noreferrer"><Ic n="whatsapp" t={16} /> Fale conosco no WhatsApp</a></p>
      <p>© {ano === 2026 ? '2026' : `2026–${ano}`} Craque da Vez. Todos os direitos reservados.</p>
      <p className="rodape-links">
        <a href="/termos">Termos de Uso</a>
        <span aria-hidden="true">·</span>
        <a href="/privacidade">Política de Privacidade</a>
        <span aria-hidden="true">·</span>
        <a href="/instalar">Como instalar</a>
      </p>
      <p className="rodape-versao">Versão 1.0</p>
    </footer>
  );
}

/** Faixa forte só para jogos decisivos: Final (ouro), Semifinal (prata) e Disputa de 3º e 4º (bronze). Fase de grupos fica limpa. */
export function SeloDecisivo({ fase }: { fase: string | null | undefined }) {
  if (fase === 'final') return <div className="faixa-decisiva final"><Ic n="trofeu" t={22} /> Grande final <Ic n="trofeu" t={22} /></div>;
  if (fase === 'semifinal') return <div className="faixa-decisiva semi"><Ic n="medalha" t={22} /> Semifinal</div>;
  if (fase === 'terceiro') return <div className="faixa-decisiva terceiro"><Ic n="medalha" t={22} /> Disputa de 3º e 4º lugar</div>;
  return null;
}
export const classeDecisivo = (fase: string | null | undefined) => (fase === 'final' ? ' jogo-final' : fase === 'semifinal' ? ' jogo-semi' : fase === 'terceiro' ? ' jogo-terceiro' : '');

/** Cadastro: duas confirmações separadas — maior de idade (com aviso para menores) e aceite dos termos. */
export function ConfirmaIdadeETermos({ maior, termos, onMaior, onTermos }: {
  maior: boolean; termos: boolean; onMaior: (v: boolean) => void; onTermos: (v: boolean) => void;
}) {
  return (
    <div className="pilha" style={{ gap: 10 }}>
      <label className="aceite">
        <input id="maior-18" type="checkbox" checked={maior} onChange={(e) => onMaior(e.target.checked)} />
        <span>Tenho <b>18 anos ou mais</b>.</span>
      </label>
      <p className="aviso-idade small">
        <b>Menor de 18 anos?</b> Peça para seu pai, mãe ou responsável criar a conta e cadastrar você como atleta.
      </p>
      <label className="aceite">
        <input id="aceite" type="checkbox" checked={termos} onChange={(e) => onTermos(e.target.checked)} />
        <span>Li e aceito os <a href="/termos" target="_blank" rel="noopener">Termos de Uso</a> e a <a href="/privacidade" target="_blank" rel="noopener">Política de Privacidade</a>.</span>
      </label>
    </div>
  );
}

/** Mensagem quando falta alguma das duas confirmações. */
export function faltaConfirmar(maior: boolean, termos: boolean): string | null {
  if (!maior) return 'Só adultos (18 anos ou mais) criam conta. Menor de idade: peça para seu responsável criar.';
  if (!termos) return 'Para continuar, aceite os Termos de Uso e a Política de Privacidade.';
  return null;
}

/** Regra da senha nova, visível antes de enviar. Fica verde quando a senha já atende. */
export function DicaSenha({ id, senha }: { id: string; senha: string }) {
  const boa = senha.length > 0 && !problemaDaSenha(senha);
  return (
    <span id={id} className={'dica-senha small' + (boa ? ' ok' : '')} aria-live="polite">
      {boa ? '✓ Senha boa: 8 ou mais caracteres, com letras e números.' : REGRA_SENHA}
    </span>
  );
}
