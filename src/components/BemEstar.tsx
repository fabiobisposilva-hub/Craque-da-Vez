import { useEffect, useState } from 'react';
import { Erro } from './Comuns';
import { mensagemDeErro, supabase } from '../lib/supabase';

/**
 * Bem-estar depois do jogo: 3 perguntas de um toque e um texto opcional.
 * Não é diagnóstico. A família lê; o professor só vê se a família autorizar
 * (e o texto, só se o atleta escolher "família e professor").
 */

export const NO_JOGO: [string, string][] = [
  ['confiante', '😎 Confiante e tranquilo'], ['bem', '🙂 Bem, me diverti'], ['ansioso', '😬 Ansioso ou nervoso'],
  ['medo', '😟 Com medo de errar'], ['sem_vontade', '😔 Sem vontade, não curti'],
];
export const foraOpcoes = (adulto: boolean): [string, string][] => adulto
  ? [['tudo_bem', '😄 Tudo bem: dormindo bem e tranquilo'], ['cansado', '😴 Cansado ou dormindo mal'], ['escola', '💼 Preocupado com trabalho ou estudos'], ['casa', '😢 Triste ou preocupado com algo pessoal']]
  : [['tudo_bem', '😄 Tudo bem: dormindo bem, casa e escola tranquilas'], ['cansado', '😴 Cansado ou dormindo mal'], ['escola', '📚 Preocupado com a escola'], ['casa', '😢 Triste ou preocupado com algo de casa']];
export const CONVERSAR: [string, string][] = [['nao', '👍 Não precisa'], ['familia', '👨‍👩‍👦 Com minha família'], ['professor', '🧢 Com o professor']];

export interface RespostaBemEstar { no_jogo: string | null; fora: string | null; conversar: string | null; texto?: string | null }
/** Resposta "difícil" (para o alerta amarelo quando se repete em 2 jogos seguidos). */
export const dificil = (r: RespostaBemEstar) => ['ansioso', 'medo', 'sem_vontade'].includes(r.no_jogo ?? '') || ['cansado', 'escola', 'casa'].includes(r.fora ?? '');
/** 🔴 pediu o professor no último jogo · 🟡 resposta difícil em 2 jogos seguidos · 🟢 tudo bem. */
export function sinal(entradas: RespostaBemEstar[]): 'vermelho' | 'amarelo' | 'verde' | null {
  const com = entradas.filter((e) => e.no_jogo || e.fora || e.conversar);
  if (!com.length) return null;
  if (com[0].conversar === 'professor') return 'vermelho';
  if (com.length > 1 && dificil(com[0]) && dificil(com[1])) return 'amarelo';
  return 'verde';
}

export function PerguntasBemEstar({ jogoId, jogadorId, adulto, podeEscrever }: { jogoId: string; jogadorId: string; adulto: boolean; podeEscrever: boolean }) {
  const [r, setR] = useState({ no_jogo: '', fora: '', conversar: '', texto: '', leitores: 'familia' });
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'salvando' | 'enviado'>('carregando');
  const [erro, setErro] = useState<string | null>(null);
  const [autorizado, setAutorizado] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.from('bem_estar').select('no_jogo, fora, conversar, texto, leitores').eq('jogo_id', jogoId).eq('jogador_id', jogadorId).maybeSingle()
      .then(({ data }) => {
        if (data) setR({ no_jogo: data.no_jogo ?? '', fora: data.fora ?? '', conversar: data.conversar ?? '', texto: data.texto ?? '', leitores: data.leitores ?? 'familia' });
        setEstado('pronto');
      });
    supabase.rpc('bem_estar_autorizado', { j: jogadorId }).then(({ data }) => setAutorizado(data === true));
  }, [jogoId, jogadorId]);

  async function enviar() {
    setEstado('salvando'); setErro(null);
    const { error } = await supabase.from('bem_estar').upsert({
      jogo_id: jogoId, jogador_id: jogadorId, no_jogo: r.no_jogo || null, fora: r.fora || null, conversar: r.conversar || null,
      texto: r.texto.trim() || null, leitores: r.leitores, atualizado_em: new Date().toISOString(),
    }, { onConflict: 'jogo_id,jogador_id' });
    if (error) { setErro(mensagemDeErro(error)); setEstado('pronto'); return; }
    setEstado('enviado');
  }

  const grupo = (titulo: string, campo: 'no_jogo' | 'fora' | 'conversar', opcoes: [string, string][]) => (
    <div className="pilha" style={{ gap: 6 }}>
      <b>{titulo}</b>
      <div className="be-opcoes" role="group" aria-label={titulo}>
        {opcoes.map(([v, t]) => (
          <button key={v} type="button" disabled={!podeEscrever} aria-pressed={r[campo] === v} onClick={() => setR({ ...r, [campo]: r[campo] === v ? '' : v })}>{t}</button>
        ))}
      </div>
    </div>
  );

  if (estado === 'carregando') return null;
  return (
    <section className="cartao pilha be-caixa" aria-label="Como você está?">
      <h2 className="lj-titulo" style={{ margin: 0 }}>🧠 Como você está?</h2>
      {estado === 'enviado' ? (
        <div className="pilha" style={{ gap: 8, textAlign: 'center' }}>
          <p className="be-valeu">Valeu por contar! Cuidar da cabeça também é treinar. 💪</p>
          {r.conversar === 'professor' && (autorizado
            ? <p className="muted small">O professor vai ver que você quer conversar.</p>
            : <p className="aviso">Para o professor ver, a família precisa autorizar em <b>Conta → Privacidade</b>. Enquanto isso, conte para alguém da família. 💙</p>)}
          {r.conversar === 'familia' && <p className="muted small">Sua família vai ver que você quer conversar.</p>}
          {podeEscrever && <button type="button" className="link" onClick={() => setEstado('pronto')}>Mudar respostas</button>}
        </div>
      ) : (
        <>
          {grupo('Como você se sentiu no jogo?', 'no_jogo', NO_JOGO)}
          {grupo('E fora do futebol, como você está?', 'fora', foraOpcoes(adulto))}
          {grupo('Quer conversar com alguém?', 'conversar', CONVERSAR)}
          <label className="pilha" style={{ gap: 6 }}>
            <b>Quer contar mais alguma coisa? <span className="muted small">(opcional)</span></b>
            <textarea rows={3} maxLength={1000} disabled={!podeEscrever} value={r.texto} onChange={(e) => setR({ ...r, texto: e.target.value })}
              placeholder="Escreva do seu jeito o que está acontecendo." />
          </label>
          {r.texto.trim() && (
            <div className="pilha" style={{ gap: 6 }}>
              <span className="small">Quem pode ler esse texto?</span>
              <div className="chips">
                <button type="button" className="chip" aria-pressed={r.leitores === 'familia'} onClick={() => setR({ ...r, leitores: 'familia' })}>Só minha família</button>
                <button type="button" className="chip" aria-pressed={r.leitores === 'familia_professor'} onClick={() => setR({ ...r, leitores: 'familia_professor' })}>Família e professor</button>
              </div>
            </div>
          )}
          <Erro msg={erro} />
          {podeEscrever && (
            <button type="button" className="btn btn-primario" disabled={estado === 'salvando' || !(r.no_jogo || r.fora || r.conversar || r.texto.trim())} onClick={enviar}>
              {estado === 'salvando' ? 'Enviando…' : 'Enviar'}
            </button>
          )}
          <p className="muted small" style={{ margin: 0 }}>🔒 Sua família lê. O professor só vê se a família autorizar. Não é uma avaliação: é só para cuidar de você.</p>
        </>
      )}
    </section>
  );
}
