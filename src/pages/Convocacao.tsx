import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Erro, Topo } from '../components/Comuns';
import { Ic } from '../components/Icone';
import { compartilharImagem } from '../lib/cartaoJogo';
import { escudoDoAdversario, souDonoDoTime, useDados } from '../lib/dados';
import { chamar, useElenco, type AtletaElenco } from '../lib/elenco';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { FASES } from '../lib/tipos';
import { FotoAtleta } from './Elenco';

const hhmm = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Convocação: o técnico marca quem vai ao jogo, horário de chegada e manda a arte no WhatsApp. */
export function Convocacao() {
  const { id } = useParams();
  const d = useDados();
  const jogo = d.jogos.find((g) => g.id === id);
  const time = d.times.find((t) => t.id === jogo?.time_id);
  const [elenco] = useElenco(time?.id);
  const [chegada, setChegada] = useState('');
  const [local, setLocal] = useState('');
  const [obs, setObs] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [todas, setTodas] = useState(false);
  const [carregou, setCarregou] = useState(false);
  const [previa, setPrevia] = useState<string | null>(null);
  const [estado, setEstado] = useState<'pronto' | 'salvando' | 'salvo'>('pronto');
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!jogo || carregou || !elenco) return;
    supabase.from('convocacoes').select('*').eq('jogo_id', jogo.id).maybeSingle().then(({ data }) => {
      const inicio = new Date(jogo.data_hora);
      setChegada(data?.chegada ?? hhmm(new Date(inicio.getTime() - 45 * 60000)));
      setObs(data?.observacao ?? '');
      setLocal(jogo.local ?? '');
      setMarcados(new Set(data ? (data.convocados as { chave: string }[]).map((c) => c.chave) : elenco.filter((a) => a.categoria === jogo.categoria).map((a) => a.chave)));
      setCarregou(true);
    });
  }, [jogo, elenco, carregou]);

  const lista = useMemo(() => (elenco ?? []).filter((a) => todas || !jogo?.categoria || a.categoria === jogo.categoria || !a.categoria || marcados.has(a.chave))
    .sort((a, b) => (a.numero ?? 99) - (b.numero ?? 99) || chamar(a).localeCompare(chamar(b))), [elenco, todas, jogo, marcados]);
  const convocados = (elenco ?? []).filter((a) => marcados.has(a.chave)).sort((a, b) => (a.numero ?? 99) - (b.numero ?? 99) || chamar(a).localeCompare(chamar(b)));

  const dados = () => {
    const ini = new Date(jogo!.data_hora);
    const camp = d.campeonatos.find((c) => c.id === jogo!.campeonato_id);
    const fase = FASES.find(([k]) => k === jogo!.fase)?.[1];
    return {
      time: time!.nome, escudo: time!.escudo_url, cor: time!.cor, adversario: jogo!.adversario, escudoAdversario: escudoDoAdversario(d, jogo!.adversario),
      categoria: jogo!.categoria, competicao: [camp?.nome, fase].filter(Boolean).join(' · ') || null,
      data: ini.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '').replace(',', ''),
      horaJogo: hhmm(ini).replace(':', 'h'), chegada: chegada ? chegada.replace(':', 'h') : null, local: local || null,
      convocados: convocados.map((a) => ({ nome: chamar(a), numero: a.numero })), observacao: obs.trim() || null,
    };
  };

  // prévia da arte (atualiza quando muda algo)
  const chavePrevia = [carregou, chegada, local, obs, [...marcados].sort().join()].join('|');
  useEffect(() => {
    if (!carregou || !jogo || !time) return;
    let vivo = true, url: string | null = null;
    const t = setTimeout(() => {
      import('../lib/convocacaoImagem').then(({ gerarConvocacao }) => gerarConvocacao(dados())).then((b) => {
        if (!vivo) return; url = URL.createObjectURL(b); setPrevia((velha) => { if (velha) URL.revokeObjectURL(velha); return url; });
      }).catch(() => {});
    }, 350);
    return () => { vivo = false; clearTimeout(t); };
  }, [chavePrevia]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    setEstado('salvando'); setErro(null);
    const linha = { jogo_id: jogo!.id, chegada: chegada || null, observacao: obs.trim() || null, atualizado_em: new Date().toISOString(),
      convocados: convocados.map((a) => ({ chave: a.chave, nome: chamar(a), numero: a.numero })) };
    const r = await supabase.from('convocacoes').upsert(linha);
    if (!r.error && local !== (jogo!.local ?? '')) await supabase.from('jogos').update({ local: local || null }).eq('id', jogo!.id);
    if (r.error) { setEstado('pronto'); setErro(mensagemDeErro(r.error)); return false; }
    setEstado('salvo'); return true;
  }
  async function enviar() {
    if (!convocados.length) return setErro('Marque pelo menos um atleta.');
    if (!(await salvar())) return;
    try {
      const { gerarConvocacao } = await import('../lib/convocacaoImagem');
      const x = dados();
      const texto = `📋 *Convocação · ${x.time}${x.categoria ? ' ' + x.categoria : ''} × ${x.adversario}*\n📅 ${x.data} · jogo ${x.horaJogo}${x.chegada ? ` · chegada ${x.chegada}` : ''}${x.local ? `\n📍 ${x.local}` : ''}`;
      await compartilharImagem(await gerarConvocacao(x), `convocacao-${x.adversario.replace(/\W+/g, '-').toLowerCase()}.png`, texto);
    } catch (e) { if (!/abort|cancel/i.test(String(e))) setErro(mensagemDeErro(e)); }
  }

  if (!jogo || !time) return <main className="tela" aria-busy="true" />;
  if (!souDonoDoTime(d, time)) return <main className="tela"><Topo titulo="Convocação" /><p className="aviso">A convocação e o contato com as famílias ficam com o técnico dono do time.</p></main>;
  const alternar = (a: AtletaElenco) => { const s = new Set(marcados); if (s.has(a.chave)) s.delete(a.chave); else s.add(a.chave); setMarcados(s); setEstado('pronto'); };
  return (
    <main className="tela">
      <Topo titulo="Convocação" />
      <section className="cartao pilha" style={{ gap: 10 }}>
        <b>{time.nome}{jogo.categoria ? ` · ${jogo.categoria}` : ''} × {jogo.adversario}</b>
        <span className="muted small">{new Date(jogo.data_hora).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })} · jogo às {hhmm(new Date(jogo.data_hora))}</span>
        <div className="grade-2">
          <label className="campo">Chegada dos atletas<input type="time" value={chegada} onChange={(e) => { setChegada(e.target.value); setEstado('pronto'); }} /></label>
          <label className="campo">Local<input value={local} onChange={(e) => { setLocal(e.target.value); setEstado('pronto'); }} placeholder="Ginásio, quadra…" /></label>
        </div>
        <label className="campo">Recado (opcional)
          <input value={obs} maxLength={120} onChange={(e) => { setObs(e.target.value); setEstado('pronto'); }} placeholder="Ex.: uniforme laranja, levar caneleira e garrafa" />
        </label>
      </section>

      <div className="secao-titulo"><h2>Atletas · {convocados.length} convocado{convocados.length === 1 ? '' : 's'}</h2>
        <button type="button" className="link small" onClick={() => setMarcados(new Set(lista.map((a) => a.chave)))}>Marcar todos</button>
      </div>
      {!elenco ? <p className="muted">Carregando…</p> : (
        <div className="conv-lista">
          {lista.map((a) => (
            <button key={a.chave} type="button" className="conv-atleta" aria-pressed={marcados.has(a.chave)} onClick={() => alternar(a)}>
              <FotoAtleta a={a} t={44} />
              <span className="cresce" style={{ textAlign: 'left', minWidth: 0 }}><b>{chamar(a)}</b><small className="muted">{a.posicoes.join(', ') || a.categoria || ''}</small></span>
              <span className="conv-check" aria-hidden="true">{marcados.has(a.chave) ? '✓' : ''}</span>
            </button>
          ))}
        </div>
      )}
      {jogo.categoria && !todas && <button type="button" className="link small" onClick={() => setTodas(true)}>Mostrar atletas de outras categorias</button>}

      {previa && <img src={previa} alt="Arte da convocação" className="convite-previa" style={{ maxWidth: 360 }} />}
      <Erro msg={erro} />
      <button type="button" className="btn btn-primario" onClick={enviar} disabled={estado === 'salvando'}><Ic n="whatsapp" /> Enviar convocação no WhatsApp</button>
      <button type="button" className="btn btn-fantasma" onClick={salvar} disabled={estado !== 'pronto'}>{estado === 'salvo' ? 'Convocação salva ✓' : estado === 'salvando' ? 'Salvando…' : 'Salvar sem enviar'}</button>
    </main>
  );
}
