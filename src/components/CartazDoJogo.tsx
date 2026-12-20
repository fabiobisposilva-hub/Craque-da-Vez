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

type Estilo = EstiloCartaz | 'chamada';
const ESTILOS: { id: Estilo; nome: string }[] = [{ id: 'chamada', nome: 'Chamada do jogo' }, { id: 'nome', nome: 'Nome gigante' }, { id: 'energia', nome: 'Energia' }];
type Pronto = { estilo: Estilo; blob: Blob; url: string };

/**
 * Cartaz do jogo ("dia de jogo"): a chamada sem foto sai na hora; com a foto do atleta recortada saem mais dois modelos.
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
  const [escolhido, setEscolhido] = useState<Estilo>('chamada');
  // a família pediu para fazer também com a foto (tela de escolher a foto)
  const [pedirFoto, setPedirFoto] = useState(false);
  const [usouFoto, setUsouFoto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const atleta = meus.find((j) => j.id === (atletaId ?? meus[0]?.id));
  const time = d.times.find((t) => t.id === jogo.time_id);
  // o técnico do time faz a chamada mesmo sem atleta dele no elenco (ex.: time de adultos que ele treina)
  const souTecnico = !!time && time.tipo === 'tecnico' && time.dono_id === d.meuId;

  // monta (ou remonta, ao marcar "mostrar local") a chamada e, se tiver foto, os modelos com o atleta
  useEffect(() => {
    if (!aberto || (!atleta && !souTecnico)) return;
    let vivo = true;
    (async () => {
      setEtapa(recorte ? 'Montando os cartazes…' : 'Montando a chamada…');
      try {
        const camp0 = d.campeonatos.find((c) => c.id === jogo.campeonato_id);
        const { gerarChamadaJogo } = await import('../lib/chamadaJogo');
        const chamada = await gerarChamadaJogo({
          time: time?.nome ?? 'Meu time', escudoTime: time?.escudo_url, corTime: time?.cor, adversario: jogo.adversario,
          escudoAdversario: escudoDoAdversario(d, jogo.adversario), dataHora: jogo.data_hora, local: mostrarLocal ? jogo.local : null,
          campeonato: camp0?.nome ?? (jogo.tipo === 'amistoso' ? 'Amistoso' : null), fase: jogo.fase, categoria: jogo.categoria, modalidade: time?.modalidade,
        });
        const feitos: Pronto[] = [{ estilo: 'chamada', blob: chamada, url: URL.createObjectURL(chamada) }];
        if (!recorte || !atleta) {
          if (!vivo) return feitos.forEach((f) => URL.revokeObjectURL(f.url));
          setProntos((velhos) => { velhos.forEach((v) => URL.revokeObjectURL(v.url)); return feitos; });
          return;
        }
        const { gerarCartaz } = await import('../lib/cartaz');
        const vinculo = d.vinculos.find((v) => v.jogador_id === atleta.id && v.time_id === jogo.time_id);
        const camp = d.campeonatos.find((c) => c.id === jogo.campeonato_id);
        const dados: DadosCartaz = {
          recorte, apelido: chamarDe(atleta), numero: vinculo?.numero_camisa ?? null, time: time?.nome ?? 'Meu time', escudoTime: time?.escudo_url,
          corTime: time?.cor ?? '#FF7A00', adversario: jogo.adversario, escudoAdversario: escudoDoAdversario(d, jogo.adversario), dataHora: jogo.data_hora,
          local: mostrarLocal ? jogo.local : null, campeonato: camp?.nome ?? (jogo.tipo === 'amistoso' ? 'Amistoso' : null), fase: jogo.fase, categoria: jogo.categoria,
        };
        for (const e of ESTILOS) {
          if (e.id === 'chamada') continue;
          const blob = await gerarCartaz(dados, e.id); feitos.push({ estilo: e.id, blob, url: URL.createObjectURL(blob) });
        }
        if (!vivo) return feitos.forEach((f) => URL.revokeObjectURL(f.url));
        setProntos((velhos) => { velhos.forEach((v) => URL.revokeObjectURL(v.url)); return feitos; });
      } catch (e) { if (vivo) setErro(mensagemDeErro(e)); }
      finally { if (vivo) setEtapa(null); }
    })();
    return () => { vivo = false; };
  }, [aberto, recorte, atleta?.id, mostrarLocal]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!meus.length && !souTecnico) return null;

  async function escolherFoto(f: File) {
    setErro(null); setUsouFoto(true);
    try {
      const { recortarPessoa } = await import('../lib/recorte');
      const r = await recortarPessoa(f, (fase, pct) => setEtapa(fase === 'baixando'
        ? `Baixando a ferramenta de recorte${pct ? ` (${pct}%)` : ''}…`
        : 'Recortando a foto…'));
      setEtapa(null); setRevisar(r); setPedirFoto(false);
    } catch (e) { setErro(mensagemDeErro(e)); setEtapa(null); }
  }
  function fechar() {
    if (etapa) return;
    prontos.forEach((p) => URL.revokeObjectURL(p.url));
    setProntos([]); setRecorte(null); setRevisar(null); setAberto(false); setErro(null); setPedirFoto(false); setEscolhido('chamada');
    // nada fica no celular: apaga a ferramenta de recorte e libera a memória
    if (usouFoto) { setUsouFoto(false); import('../lib/recorte').then((m) => m.limparRecorte()).catch(() => {}); }
  }
  const atual = prontos.find((p) => p.estilo === escolhido) ?? prontos[0];
  const nomeArq = `cartaz-${jogo.adversario.replace(/\W+/g, '-').toLowerCase()}.jpg`;
  const fase = FASES.find(([k]) => k === jogo.fase)?.[1];
  const quando = new Date(jogo.data_hora);
  const dataTexto = `${quando.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  const texto = atual?.estilo === 'chamada'
    ? `${fase === 'Final' ? 'É FINAL! ' : 'Dia de jogo! '}${time?.nome ?? ''} x ${jogo.adversario}, ${dataTexto}. ⚽`
    : atleta ? `${fase === 'Final' ? 'É FINAL! ' : 'Dia de jogo! '}${chamarDe(atleta)} em campo: ${time?.nome ?? ''} x ${jogo.adversario}, ${quando.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Vem torcer! ⚽` : '';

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
            ) : pedirFoto ? (
              <>
                <p className="muted small">Escolha uma foto de {atleta ? chamarDe(atleta) : 'o atleta'} — de corpo inteiro fica melhor. O app tira o fundo sozinho, aqui no seu celular: a foto não é enviada para ninguém.</p>
                <label className="btn btn-primario" style={{ cursor: 'pointer' }}>
                  <Ic n="imagem" t={18} /> Escolher da galeria
                  <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolherFoto(f); }} />
                </label>
                <p className="muted small" style={{ textAlign: 'center' }}>O app baixa a ferramenta de recorte (cerca de 65 MB) e apaga tudo ao fechar: não ocupa espaço no seu celular. Prefira o Wi-Fi.</p>
                <button type="button" className="btn btn-fantasma" onClick={() => setPedirFoto(false)}>Voltar</button>
              </>
            ) : atual ? (
              <>
                <div className={prontos.length > 1 ? 'grade-2' : 'pilha'} style={{ gap: 8 }}>
                  {prontos.map((p) => (
                    <button key={p.estilo} type="button" onClick={() => setEscolhido(p.estilo)}
                      style={{ padding: 0, border: `3px solid ${p.estilo === atual.estilo ? 'var(--accent)' : 'transparent'}`, borderRadius: 12, background: 'none', overflow: 'hidden' }}>
                      <img src={p.url} alt={ESTILOS.find((e) => e.id === p.estilo)?.nome} style={{ width: '100%', display: 'block' }} />
                    </button>
                  ))}
                </div>
                {prontos.length > 1 && <p className="muted small" style={{ textAlign: 'center' }}>Toque no modelo que preferir.</p>}
                {recorte && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => setRevisar(recorte)}>Apagar partes do recorte</button>}
                {jogo.local && (
                  <label className="linha small" style={{ gap: 8 }}>
                    <input type="checkbox" style={{ width: 22, height: 22, minHeight: 0, padding: 0, flex: 'none', accentColor: 'var(--accent)' }} checked={mostrarLocal} onChange={(e) => setMostrarLocal(e.target.checked)} /> Mostrar o local do jogo no cartaz
                  </label>
                )}
                <button type="button" className="btn btn-primario" onClick={compartilhar}><Ic n="compartilhar" t={18} /> Compartilhar</button>
                <button type="button" className="btn btn-fantasma" onClick={salvar}>Salvar no celular</button>
                {recorte ? (
                  <label className="btn btn-fantasma" style={{ cursor: 'pointer' }}>
                    Trocar a foto
                    <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolherFoto(f); }} />
                  </label>
                ) : atleta && (
                  <button type="button" className="btn btn-fantasma" onClick={() => setPedirFoto(true)}><Ic n="imagem" t={18} /> Fazer também com a foto de {atleta ? chamarDe(atleta) : 'o atleta'}</button>
                )}
                <button type="button" className="btn btn-fantasma" onClick={fechar}>Fechar</button>
              </>
            ) : (
              <button type="button" className="btn btn-fantasma" onClick={fechar}>Fechar</button>
            )}
            <Erro msg={erro} />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
