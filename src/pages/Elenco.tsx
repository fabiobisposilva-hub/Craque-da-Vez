import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Erro, Topo } from '../components/Comuns';
import { Ic } from '../components/Icone';
import { ehFuturo } from '../components/Confronto';
import { BotaoConvidar } from '../components/ConvidarAtletas';
import { chamar, dataAniversario, diasAte, linkWhats, mascaraTelefone, useElenco, type AtletaElenco } from '../lib/elenco';
import { souDonoDoTime, useDados } from '../lib/dados';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { contaNasEstatisticas, POSICOES, type Time } from '../lib/tipos';
import { Seletores, useEscolhas } from './PainelTecnico';
import { numerosDosAtletas } from '../lib/campanha';

const sem = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** Foto (ou iniciais) com o número da camisa. */
export function FotoAtleta({ a, t = 52 }: { a: AtletaElenco; t?: number }) {
  return (
    <span className="el-foto" style={{ width: t, height: t }}>
      {a.foto_link ? <img src={a.foto_link} alt="" /> : <b style={{ fontSize: t * 0.36 }}>{chamar(a).slice(0, 2).toUpperCase()}</b>}
      {a.numero != null && <i>{a.numero}</i>}
    </span>
  );
}

/** Botão que abre o WhatsApp do responsável, com o começo da mensagem pronto. */
export function BotaoResponsavel({ a, time, rotulo = 'Responsável', texto }: { a: AtletaElenco; time: string; rotulo?: string; texto?: string }) {
  if (!a.telefone) return <span className="btn btn-fantasma btn-pequeno el-semtel" title="A família ainda não informou o telefone">Sem telefone</span>;
  const msg = texto ?? `Olá! Aqui é o professor do ${time}. Queria falar com vocês sobre o ${chamar(a)}: `;
  return <a className="btn btn-fantasma btn-pequeno el-whats" href={linkWhats(a.telefone, msg)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}><Ic n="whatsapp" /> {rotulo}</a>;
}

/** Aniversários de hoje e dos próximos 7 dias (para o painel). */
export function AvisoAniversario({ lista, time }: { lista: AtletaElenco[]; time: string }) {
  const prox = lista.map((a) => ({ a, d: diasAte(a.aniversario) })).filter((x) => x.d != null && x.d <= 7).sort((x, y) => x.d! - y.d!);
  if (!prox.length) return null;
  const hoje = prox.filter((x) => x.d === 0);
  return (
    <section className="cartao pilha el-niver">
      <b>🎂 {hoje.length ? `Hoje é aniversário ${hoje.length > 1 ? 'de ' + hoje.map((x) => chamar(x.a)).join(' e ') : 'do ' + chamar(hoje[0].a)}!` : 'Aniversários da semana'}</b>
      {prox.map(({ a, d }) => (
        <div key={a.chave} className="linha" style={{ gap: 10 }}>
          <FotoAtleta a={a} t={36} />
          <span className="cresce small"><b>{chamar(a)}</b> · {d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `${dataAniversario(a.aniversario)} (em ${d} dias)`}{a.categoria ? ` · ${a.categoria}` : ''}</span>
          {d === 0 && <BotaoResponsavel a={a} time={time} rotulo="Parabéns" texto={`Parabéns, ${chamar(a)}! 🎉⚽ Feliz aniversário! Todo o ${time} deseja um dia incrível pra você. Abraço do professor!`} />}
        </div>
      ))}
    </section>
  );
}

/** Meus atletas: elenco por categoria, com foto, camisa, posições, aniversário e contato do responsável. */
export function MeusAtletas() {
  const d = useDados();
  const e = useEscolhas(d);
  const { time, categoria } = e;
  const [lista, recarregar] = useElenco(time?.id);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<AtletaElenco | 'novo' | null>(null);
  const ano = new Date().getFullYear();
  const nums = useMemo(() => numerosDosAtletas(d, d.jogos.filter((g) => time && g.time_id === time.id && !g.substituido_por && contaNasEstatisticas(g) && !ehFuturo(g)
    && new Date(g.data_hora).getFullYear() === ano)), [d, time, ano]);
  const numDe = (a: AtletaElenco) => nums.find((n) => (a.jogador_id && n.jogador_id === a.jogador_id) || sem(n.nome) === sem(chamar(a)) || sem(n.nome) === sem(a.nome));
  const q = sem(busca.trim());
  const filtrados = (lista ?? []).filter((a) => (!q || sem(a.nome).includes(q) || sem(a.apelido ?? '').includes(q))
    && (categoria === 'Todas' || a.categoria === categoria || !a.categoria));
  const grupos = categoria === 'Todas'
    ? [...new Set(filtrados.map((a) => a.categoria ?? 'Sem categoria'))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
    : [categoria];
  const semApp = (lista ?? []).filter((a) => !a.no_app).length;
  // colaborador: sem telefone, aniversário, contato com a família e acompanhamento (só o dono)
  const dono = souDonoDoTime(d, time);

  if (editando && time)
    return <FormAtleta dono={dono} time={time} cats={e.cats} atleta={editando === 'novo' ? null : editando} catInicial={categoria === 'Todas' ? e.cats[0] ?? null : categoria}
      onPronto={() => { setEditando(null); recarregar(); }} onCancelar={() => setEditando(null)} />;

  return (
    <main className="tela">
      <Topo titulo="Meus atletas">
        <button type="button" className="btn btn-primario btn-pequeno" onClick={() => setEditando('novo')}>+ Atleta</button>
      </Topo>
      <Seletores e={e} />
      <input type="search" placeholder="Buscar por nome ou apelido" value={busca} onChange={(x) => setBusca(x.target.value)} aria-label="Buscar atleta" />
      {time && dono && semApp > 0 && (
        <div className="cartao linha tec-convidar">
          <span className="cresce small"><b>{semApp} atleta{semApp === 1 ? '' : 's'} sem o app.</b> Convide as famílias: entram com foto, aniversário e telefone.</span>
          <BotaoConvidar time={time} categoria={categoria === 'Todas' ? null : categoria} />
        </div>
      )}
      {!lista ? <p className="muted">Carregando…</p> : grupos.map((g) => {
        const doGrupo = filtrados.filter((a) => (a.categoria ?? 'Sem categoria') === g || (categoria !== 'Todas' && !a.categoria));
        if (!doGrupo.length) return null;
        return (
          <section key={g} className="pilha" style={{ gap: 8 }}>
            <div className="secao-titulo"><h2>{g}</h2><span className="muted small">{doGrupo.length} atleta{doGrupo.length === 1 ? '' : 's'}</span></div>
            {doGrupo.sort((x, y) => (x.numero ?? 99) - (y.numero ?? 99)).map((a) => {
              const n = numDe(a);
              const niver = diasAte(a.aniversario);
              return (
                <div key={a.chave} className="cartao el-atleta">
                  <Link to={dono && a.jogador_id ? `/tecnico/acompanhamento?atleta=${a.jogador_id}` : '#'} className="linha el-topo" onClick={(ev) => { if (!dono || !a.jogador_id) { ev.preventDefault(); setEditando(a); } }}>
                    <FotoAtleta a={a} />
                    <span className="cresce" style={{ minWidth: 0 }}>
                      <b className="el-apelido">{chamar(a)}</b>
                      <small className="muted el-nome">{a.nome}</small>
                      <span className="el-tags">
                        {a.posicoes.map((p) => <em key={p}>{p}</em>)}
                        {a.aniversario && <em className={niver === 0 ? 'hoje' : ''}>🎂 {dataAniversario(a.aniversario)}</em>}
                        {!a.no_app && <em className="fora">só na súmula</em>}
                      </span>
                    </span>
                    <span className="tec-mini"><span><b>{n?.jogos ?? 0}</b>J</span><span><b>{n?.gols ?? 0}</b>G</span><span><b>{n?.assist ?? 0}</b>A</span></span>
                  </Link>
                  <div className="el-acoes">
                    {dono && <BotaoResponsavel a={a} time={time!.nome} />}
                    <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => setEditando(a)}><Ic n="editar" /> Ficha</button>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
      {lista && !filtrados.length && <p className="muted">Nenhum atleta encontrado.</p>}
    </main>
  );
}

/** Ficha do atleta: o técnico cadastra (súmula) ou completa (atleta do app). */
function FormAtleta({ dono, time, cats, atleta, catInicial, onPronto, onCancelar }: {
  dono: boolean; time: Time; cats: string[]; atleta: AtletaElenco | null; catInicial: string | null; onPronto: () => void; onCancelar: () => void;
}) {
  const doApp = !!atleta?.no_app;
  const [f, setF] = useState({
    nome: atleta?.nome ?? '', numero: atleta?.numero != null ? String(atleta.numero) : '', categoria: atleta?.categoria ?? catInicial ?? '',
    posicoes: atleta?.posicoes ?? [], dia: atleta?.aniversario?.slice(3, 5) ?? '', mes: atleta?.aniversario?.slice(0, 2) ?? '',
    telefone: atleta?.telefone ? mascaraTelefone(atleta.telefone) : '',
  });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const opcoes = POSICOES[time.modalidade as keyof typeof POSICOES] ?? POSICOES.campo;

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!doApp && !f.nome.trim()) return setErro('Escreva o nome do atleta.');
    const numero = f.numero === '' ? null : Number(f.numero);
    if (numero != null && (numero < 0 || numero > 99)) return setErro('A camisa vai de 0 a 99.');
    const aniversario = f.dia && f.mes ? `${f.mes.padStart(2, '0')}-${f.dia.padStart(2, '0')}` : null;
    setSalvando(true); setErro(null);
    try {
      let colegaId = atleta?.colega_id ?? null;
      if (!doApp && !colegaId) {
        const { data, error } = await supabase.from('time_colegas').insert({ time_id: time.id, nome: f.nome.trim(), numero, posicao: f.posicoes[0] ?? null }).select('id').single();
        if (error) throw error;
        colegaId = data.id;
      } else if (!doApp && colegaId) {
        const { error } = await supabase.from('time_colegas').update({ nome: f.nome.trim(), numero, posicao: f.posicoes[0] ?? null }).eq('id', colegaId);
        if (error) throw error;
      }
      if (!dono) {
        // colaborador: só número, posições e categoria (telefone e aniversário ficam com o técnico dono)
        const { error } = await supabase.rpc('salvar_ficha_basica', { p_time: time.id, p_jogador: doApp ? atleta!.jogador_id : null, p_colega: doApp ? null : colegaId,
          p_numero: numero, p_posicoes: f.posicoes, p_categoria: f.categoria || null });
        if (error) throw error;
        return onPronto();
      }
      const ficha = { time_id: time.id, jogador_id: doApp ? atleta!.jogador_id : null, colega_id: doApp ? null : colegaId, posicoes: f.posicoes, numero,
        categoria: f.categoria || null, telefone: f.telefone.replace(/\D/g, '') || null, ...(doApp ? {} : { aniversario }), atualizado_em: new Date().toISOString() };
      const col = doApp ? 'jogador_id' : 'colega_id';
      const { data: existe } = await supabase.from('ficha_atleta').select('id').eq('time_id', time.id).eq(col, doApp ? atleta!.jogador_id! : colegaId!).maybeSingle();
      const r = existe ? await supabase.from('ficha_atleta').update(ficha).eq('id', existe.id) : await supabase.from('ficha_atleta').insert(ficha);
      if (r.error) throw r.error;
      onPronto();
    } catch (e) { setErro(mensagemDeErro(e)); } finally { setSalvando(false); }
  }

  return (
    <main className="tela">
      <Topo titulo={atleta ? 'Ficha do atleta' : 'Novo atleta'} />
      <form className="pilha" onSubmit={salvar}>
        {doApp ? (
          <div className="cartao linha" style={{ gap: 12 }}>
            <FotoAtleta a={atleta!} t={64} />
            <span className="cresce"><b className="el-apelido">{chamar(atleta!)}</b><small className="muted el-nome">{atleta!.nome}</small>
              {dono && <small className="muted" style={{ display: 'block' }}>Nome, foto e aniversário vêm do cadastro da família.</small>}</span>
          </div>
        ) : (
          <label className="campo">Nome do atleta<input required value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Pedro Henrique" /></label>
        )}
        <div className="grade-2">
          <label className="campo">Camisa<input inputMode="numeric" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value.replace(/\D/g, '').slice(0, 2) })} placeholder="10" /></label>
          <label className="campo">Categoria
            <select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>
              <option value="">—</option>{cats.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <div className="pilha" style={{ gap: 6 }}>
          <span className="small"><b>Posições</b> <span className="muted">(pode marcar mais de uma)</span></span>
          <div className="chips">
            {opcoes.map((p) => (
              <button key={p} type="button" className="chip" aria-pressed={f.posicoes.includes(p)}
                onClick={() => setF({ ...f, posicoes: f.posicoes.includes(p) ? f.posicoes.filter((x) => x !== p) : [...f.posicoes, p] })}>{p}</button>
            ))}
          </div>
        </div>
        {dono && !doApp && (
          <div className="pilha" style={{ gap: 6 }}>
            <span className="small"><b>Aniversário</b> <span className="muted">(só dia e mês: o app avisa você no dia)</span></span>
            <div className="grade-2">
              <select aria-label="Dia" value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })}>
                <option value="">Dia</option>{Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((x) => <option key={x}>{x}</option>)}
              </select>
              <select aria-label="Mês" value={f.mes} onChange={(e) => setF({ ...f, mes: e.target.value })}>
                <option value="">Mês</option>{['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
              </select>
            </div>
          </div>
        )}
        {dono ? <>
        <label className="campo">Telefone do responsável (WhatsApp)
          <input inputMode="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: mascaraTelefone(e.target.value) })} placeholder="(61) 99999-9999" />
        </label>
        <p className="muted small" style={{ margin: 0 }}>🔒 Telefone e aniversário ficam só com você, técnico do time. As outras famílias não veem.</p>
        </> : <p className="muted small" style={{ margin: 0 }}>🔒 Telefone e aniversário ficam só com o técnico dono do time.</p>}
        <Erro msg={erro} />
        <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar ficha'}</button>
        <button type="button" className="link" onClick={onCancelar}>Cancelar</button>
      </form>
    </main>
  );
}
