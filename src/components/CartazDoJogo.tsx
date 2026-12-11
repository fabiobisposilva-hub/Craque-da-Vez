import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './Icone';
import { Erro } from './Comuns';
import { ApagarRecorte } from './ApagarRecorte';
import { compartilharImagem } from '../lib/cartaoJogo';
import { mensagemDeErro } from '../lib/supabase';
import { escudoDoAdversario, podeEditar, type Dados } from '../lib/dados';
import { chamarDe, FASES, type Jogo } from '../lib/tipos';
import type { DadosCartaz, EstiloCartaz } from '../lib/cartaz';

const ESTILOS: { id: EstiloCartaz; nome: string }[] = [{ id: 'nome', nome: 'Nome gigante' }, { id: 'energia', nome: 'Energia' }];
type Pronto = { estilo: EstiloCartaz; blob: Blob; url: string };

/**
 * Cartaz do jogo ("dia de jogo") com a foto do atleta recortada.
 * O recorte e a montagem acontecem no celular: a foto não é enviada para o servidor, e ao fechar tudo é apagado.
 */
export function CartazDoJogo({ jogo, d, classe = 'btn btn-primario' }: { jogo: Jogo; d: Dados; classe?: string }) {
  const meus = d.jogadores.filter((j) => podeEditar(d, j.id) && d.vinculos.some((v) => v.jogador_id === j.id && v.time_id === jogo.time_id && v.status === 'ativo'));
  const [aberto, setAberto] = useState(false);
  const [atletaId, setAtletaId] = useState<string | null>(null);
  const [recorte, setRecorte] = useState<Blob | null>(null);
  // recorte esperando a conferência (apagar outro jogador que tenha sobrado)
  const [revisar, setRevisar] = useState<Blob | null>(null);
  const [etapa, setEtapa] = useState<string | null>(null);
  const [mostrarLocal, setMostrarLocal] = useState(false);
  const [prontos, setProntos] = useState<Pronto[]>([]);
  const [escolhido, setEscolhido] = useState<EstiloCartaz>('nome');
  const [erro, setErro] = useState<string | null>(null);

  const atleta = meus.find((j) => j.id === (atletaId ?? meus[0]?.id));
  const time = d.times.find((t) => t.id === jogo.time_id);

  // monta (ou remonta, ao marcar "mostrar local") os dois modelos
  useEffect(() => {
    if (!recorte || !atleta) return;
    let vivo = true;
    (async () => {
      setEtapa('Montando os cartazes…');
      try {
        const { gerarCartaz } = await import('../lib/cartaz');
        const vinculo = d.vinculos.find((v) => v.jogador_id === atleta.id && v.time_id === jogo.time_id);
        const camp = d.campeonatos.find((c) => c.id === jogo.campeonato_id);
        const dados: DadosCartaz = {
          recorte, apelido: chamarDe(atleta), numero: vinculo?.numero_camisa ?? null, time: time?.nome ?? 'Meu time', escudoTime: time?.escudo_url,
          corTime: time?.cor ?? '#FF7A00', adversario: jogo.adversario, escudoAdversario: escudoDoAdversario(d, jogo.adversario), dataHora: jogo.data_hora,
          local: mostrarLocal ? jogo.local : null, campeonato: camp?.nome ?? (jogo.tipo === 'amistoso' ? 'Amistoso' : null), fase: jogo.fase, categoria: jogo.categoria,
        };
        const feitos: Pronto[] = [];
        for (const e of ESTILOS) { const blob = await gerarCartaz(dados, e.id); feitos.push({ estilo: e.id, blob, url: URL.createObjectURL(blob) }); }
        if (!vivo) return feitos.forEach((f) => URL.revokeObjectURL(f.url));
        setProntos((velhos) => { velhos.forEach((v) => URL.revokeObjectURL(v.url)); return feitos; });
      } catch (e) { if (vivo) setErro(mensagemDeErro(e)); }
      finally { if (vivo) setEtapa(null); }
    })();
    return () => { vivo = false; };
  }, [recorte, atleta?.id, mostrarLocal]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!meus.length) return null;

  async function escolherFoto(f: File) {
    setErro(null); setProntos([]);
    try {
      const { recortarPessoa } = await import('../lib/recorte');
      const r = await recortarPessoa(f, (fase, pct) => setEtapa(fase === 'baixando'
        ? `Baixando a ferramenta de recorte${pct ? ` (${pct}%)` : ''}…`
        : 'Recortando a foto…'));
      setEtapa(null); setRevisar(r);
    } catch (e) { setErro(mensagemDeErro(e)); setEtapa(null); }
  }
  function fechar() {
    if (etapa) return;
    prontos.forEach((p) => URL.revokeObjectURL(p.url));
    setProntos([]); setRecorte(null); setRevisar(null); setAberto(false); setErro(null);
    // nada fica no celular: apaga a ferramenta de recorte e libera a memória
    import('../lib/recorte').then((m) => m.limparRecorte()).catch(() => {});
  }
  const atual = prontos.find((p) => p.estilo === escolhido) ?? prontos[0];
  const nomeArq = `cartaz-${jogo.adversario.replace(/\W+/g, '-').toLowerCase()}.jpg`;
  const fase = FASES.find(([k]) => k === jogo.fase)?.[1];
  const quando = new Date(jogo.data_hora);
  const texto = atleta ? `${fase === 'Final' ? 'É FINAL! ' : 'Dia de jogo! '}${chamarDe(atleta)} em campo: ${time?.nome ?? ''} x ${jogo.adversario}, ${quando.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Vem torcer! ⚽` : '';

  async function compartilhar() {
    if (!atual) return;
    setErro(null);
    try { await compartilharImagem(atual.blob, nomeArq, texto); }
    catch (e) { if ((e as Error)?.name !== 'AbortError') setErro(mensagemDeErro(e)); }
  }
  function salvar() {
    if (!atual) return;
    const a = document.createElement('a'); a.href = atual.url; a.download = nomeArq; document.body.appendChild(a); a.click(); a.remove();
  }

  return (
    <>
      <button type="button" className={classe} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAberto(true); }}>
        <Ic n="imagem" t={18} /> Cartaz do jogo
      </button>
      {aberto && createPortal(
        <div className="ajustar-foto" role="dialog" aria-modal="true" aria-label="Cartaz do jogo" onClick={fechar}>
          <div className="cartao pilha" style={{ width: 'min(94vw, 420px)', gap: 10, maxHeight: '94dvh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h3>Cartaz do jogo</h3>
            {meus.length > 1 && (
              <div className="chips" style={{ gap: 6 }}>
                {meus.map((j) => (
                  <button key={j.id} type="button" className="chip" aria-pressed={j.id === atleta?.id} disabled={!!etapa} onClick={() => setAtletaId(j.id)}>{chamarDe(j)}</button>
                ))}
              </div>
            )}
            {etapa ? (
              <div className="pilha" style={{ alignItems: 'center', gap: 8, padding: '24px 0' }}>
                <div className="girando" aria-hidden="true"><Ic n="bola" t={36} /></div>
                <p className="muted" style={{ textAlign: 'center' }}>{etapa}</p>
              </div>
            ) : revisar ? (
              <ApagarRecorte recorte={revisar} onCancelar={() => setRevisar(null)}
                onPronto={(b) => { setRevisar(null); setRecorte(b); }} />
            ) : atual ? (
              <>
                <div className="grade-2" style={{ gap: 8 }}>
                  {prontos.map((p) => (
                    <button key={p.estilo} type="button" onClick={() => setEscolhido(p.estilo)}
                      style={{ padding: 0, border: `3px solid ${p.estilo === atual.estilo ? 'var(--accent)' : 'transparent'}`, borderRadius: 12, background: 'none', overflow: 'hidden' }}>
                      <img src={p.url} alt={ESTILOS.find((e) => e.id === p.estilo)?.nome} style={{ width: '100%', display: 'block' }} />
                    </button>
                  ))}
                </div>
                <p className="muted small" style={{ textAlign: 'center' }}>Toque no modelo que preferir.</p>
                <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => recorte && setRevisar(recorte)}>Apagar partes do recorte</button>
                {jogo.local && (
                  <label className="linha small" style={{ gap: 8 }}>
                    <input type="checkbox" style={{ width: 22, height: 22, minHeight: 0, padding: 0, flex: 'none', accentColor: 'var(--accent)' }} checked={mostrarLocal} onChange={(e) => setMostrarLocal(e.target.checked)} /> Mostrar o local do jogo no cartaz
                  </label>
                )}
                <button type="button" className="btn btn-primario" onClick={compartilhar}><Ic n="compartilhar" t={18} /> Compartilhar</button>
                <button type="button" className="btn btn-fantasma" onClick={salvar}>Salvar no celular</button>
                <label className="btn btn-fantasma" style={{ cursor: 'pointer' }}>
                  Trocar a foto
                  <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolherFoto(f); }} />
                </label>
                <button type="button" className="btn btn-fantasma" onClick={fechar}>Fechar</button>
              </>
            ) : (
              <>
                <p className="muted small">Escolha uma foto de {atleta ? chamarDe(atleta) : 'o atleta'} — de corpo inteiro fica melhor. O app tira o fundo sozinho, aqui no seu celular: a foto não é enviada para ninguém.</p>
                <label className="btn btn-primario" style={{ cursor: 'pointer' }}>
                  <Ic n="imagem" t={18} /> Escolher da galeria
                  <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolherFoto(f); }} />
                </label>
                <p className="muted small" style={{ textAlign: 'center' }}>O app baixa a ferramenta de recorte (cerca de 65 MB) e apaga tudo ao fechar: não ocupa espaço no seu celular. Prefira o Wi-Fi.</p>
                <button type="button" className="btn btn-fantasma" onClick={fechar}>Cancelar</button>
              </>
            )}
            <Erro msg={erro} />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
