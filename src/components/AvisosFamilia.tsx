import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ehFuturo } from './Confronto';
import { type Dados } from '../lib/dados';
import { useFamiliaPro } from '../lib/pro';
import { supabase } from '../lib/supabase';
import { chamarDe, emAndamento, VERSAO_TERMOS } from '../lib/tipos';

const DIA = 86400000;

/**
 * Pede à família, num toque, para liberar o diário e o bem-estar ao técnico.
 * Aparece uma vez por atleta que está num time de técnico e ainda não tem decisão.
 * Nada vem marcado: só vale com o toque em "Autorizar" (LGPD).
 */
export function PedidoDiarioTecnico({ d }: { d: Dados }) {
  const [decididos, setDecididos] = useState<Set<string> | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    supabase.from('consentimentos').select('jogador_id').eq('tipo', 'bem_estar_tecnico').is('revogado_em', null)
      .then(({ data, error }) => setDecididos(error ? null : new Set((data ?? []).map((c) => c.jogador_id as string))));
  }, []);
  if (!decididos) return null;
  const alvo = d.jogadores.find((j) => (d.papeis[j.id] === 'titular' || d.papeis[j.id] === 'responsavel') && !decididos.has(j.id)
    && d.vinculos.some((v) => v.jogador_id === j.id && v.status === 'ativo' && d.times.find((t) => t.id === v.time_id && t.tipo === 'tecnico' && t.dono_id !== d.meuId)));
  if (!alvo) return null;
  const time = d.times.find((t) => t.tipo === 'tecnico' && d.vinculos.some((v) => v.jogador_id === alvo.id && v.time_id === t.id && v.status === 'ativo'));
  const nome = chamarDe(alvo);
  async function decidir(valor: 'aceito' | 'recusado') {
    setSalvando(true);
    await supabase.rpc('registrar_consentimento', { p_jogador: alvo!.id, p_tipo: 'bem_estar_tecnico', p_valor: valor, p_versao: VERSAO_TERMOS });
    setSalvando(false);
    setDecididos(new Set([...decididos!, alvo!.id]));
  }
  return (
    <section className="cartao pilha pedido-diario">
      <b>📔 O técnico do {time?.nome ?? 'time'} pode acompanhar o diário de {nome}?</b>
      <p className="muted small" style={{ margin: 0 }}>
        Ele passa a ver como {nome} se sentiu nos jogos e as respostas de “fora do jogo”. Ajuda o técnico a cuidar melhor do atleta.
        O que {nome} escrever só vai para ele quando {nome} marcar “Família e professor”. Não é avaliação nem diagnóstico. Dá para retirar quando quiser em Conta → Privacidade.
      </p>
      <div className="grade-2">
        <button className="btn btn-primario" disabled={salvando} onClick={() => decidir('aceito')}>Autorizar</button>
        <button className="btn btn-fantasma" disabled={salvando} onClick={() => decidir('recusado')}>Agora não</button>
      </div>
    </section>
  );
}

/** Depois do jogo, convida o atleta a contar como foi (resenha + como se sentiu). Só para famílias Pro. */
export function ConviteDiario({ d }: { d: Dados }) {
  const [feitos, setFeitos] = useState<Set<string> | null>(null);
  const agora = Date.now();
  const candidatos = d.participacoes
    .filter((p) => d.papeis[p.jogador_id])
    .map((p) => ({ p, g: d.jogos.find((g) => g.id === p.jogo_id) }))
    .filter((x): x is { p: typeof x.p; g: NonNullable<typeof x.g> } => !!x.g && !x.g.substituido_por && !ehFuturo(x.g) && !emAndamento(x.g)
      && agora - new Date(x.g.data_hora).getTime() < 7 * DIA)
    .sort((a, b) => b.g.data_hora.localeCompare(a.g.data_hora));
  const chave = candidatos.map((x) => x.g.id + x.p.jogador_id).join();
  useEffect(() => {
    if (!candidatos.length) return;
    const ids = [...new Set(candidatos.map((x) => x.g.id))];
    Promise.all([
      supabase.from('diario').select('jogo_id, jogador_id').in('jogo_id', ids),
      supabase.from('bem_estar').select('jogo_id, jogador_id').in('jogo_id', ids),
    ]).then(([a, b]) => setFeitos(new Set([...(a.data ?? []), ...(b.data ?? [])].map((r) => r.jogo_id + r.jogador_id))));
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const x = feitos ? candidatos.find((c) => !feitos.has(c.g.id + c.p.jogador_id)) : undefined;
  if (!x) return null;
  const j = d.jogadores.find((y) => y.id === x.p.jogador_id);
  return j ? <CartaoConvite jogadorId={j.id} nome={chamarDe(j)} jogoId={x.g.id} adversario={x.g.adversario} /> : null;
}

function CartaoConvite({ jogadorId, nome, jogoId, adversario }: { jogadorId: string; nome: string; jogoId: string; adversario: string }) {
  const pro = useFamiliaPro(jogadorId);
  if (!pro) return null;
  return (
    <Link to={`/jogo/${jogoId}/diario/${jogadorId}`} className="cartao linha convite-diario" style={{ color: 'inherit', textDecoration: 'none' }}>
      <span className="convite-diario-ic" aria-hidden="true">📔</span>
      <span className="cresce">
        <b>{nome}, conta como foi o jogo contra o {adversario}?</b>
        <small className="muted" style={{ display: 'block' }}>Sua resenha e como você se sentiu. Leva 1 minuto.</small>
      </span>
      <span className="seta" aria-hidden="true">›</span>
    </Link>
  );
}
