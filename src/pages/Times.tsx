import { atualizarDados } from '../lib/dados';
import { Ic } from '../components/Icone';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Erro, Escudo, EscolherImagem, Topo } from '../components/Comuns';
import { enviarEscudo } from '../lib/imagens';
import { salvarEscudoTime } from '../lib/escudos';
import { EscolherJogador, FaixaJogador } from '../components/JogadorAtivo';
import { lerJogadorAtivo, useJogadorAtivo } from '../lib/ativo';
import { ADULTAS, categoriaNatural, categoriasDaCarreira, idadeEmAnos, todasCategorias } from '../lib/categorias';
import { timesDoTecnico, useModo } from '../lib/modo';
import { TrocaModo } from './PainelTecnico';
import { buscarSeFaltar, cuidoDoTime, escudoDoAdversario, escudoDoCatalogo, podeEditar, tecnicoVisivel, useDados } from '../lib/dados';
import { golsDoJogador } from '../lib/estatisticas';
import { categoriaGuardada, esquecerTime, mensagemDeErro, supabase } from '../lib/supabase';
import { ConvidarAtletas } from '../components/ConvidarAtletas';
import { mascaraTelefone } from '../lib/elenco';
import { VERSAO_TERMOS } from '../lib/tipos';
import { chamarDe, contaNasEstatisticas, periodoNoTime, POSICOES, SITUACOES, type Campeonato, type Colega, type Time } from '../lib/tipos';
import { LinhaJogo } from '../components/LinhaJogo';
import { PeriodoNoTime } from '../components/PeriodoNoTime';

const CORES = ['#E8000B', '#FFFFFF', '#1E6BFF', '#2FBF71', '#FFC928', '#111111', '#7A3CFF', '#FF7A00'];

function EscudoTime({ t }: { t: Pick<Time, 'nome' | 'cor' | 'escudo_url'> }) {
  return <Escudo nome={t.nome} url={t.escudo_url} cor={t.cor ?? '#E8000B'} />;
}

export function Times() {
  const d = useDados();
  const codigoUrl = new URLSearchParams(useLocation().search).get('codigo') ?? '';
  const [entrando, setEntrando] = useState(!!codigoUrl);
  const meusJogadores = d.jogadores.filter((j) => d.papeis[j.id]);
  const [ativoId, setAtivo] = useJogadorAtivo(meusJogadores.map((j) => j.id));
  const ativo = meusJogadores.find((j) => j.id === ativoId);
  // Times do jogador escolhido + times que eu administro (técnico)
  const doAtivo = new Set(ativo ? d.vinculos.filter((v) => v.jogador_id === ativo.id).map((v) => v.time_id) : []);
  const [modo, setModo, souTec] = useModo(d);
  const tec = modo === 'tecnico';
  const times = tec ? timesDoTecnico(d)
    : d.times.filter((t) => doAtivo.has(t.id) || (t.tipo === 'tecnico' ? tecnicoVisivel(d, t, ativo?.id) : t.dono_id === d.meuId && !ativo));
  const precisaEscolher = !tec && !d.carregando && !ativo && meusJogadores.length > 1;
  return (
    <main className="tela">
      <Topo titulo={tec ? 'Meus times' : 'Times'} voltar={false}>
        {souTec ? <TrocaModo modo={modo} onChange={setModo} /> : <Link to="/times/novo" className="btn btn-primario btn-pequeno">+ Novo time</Link>}
      </Topo>
      {tec && <Link to="/times/novo" className="btn btn-fantasma btn-pequeno" style={{ alignSelf: 'flex-end' }}>+ Novo time</Link>}
      {codigoUrl && entrando && !d.carregando && (
        <EntrarComCodigo jogadores={d.jogadores.filter((j) => podeEditar(d, j.id))} codigoInicial={codigoUrl}
          onPronto={() => { setEntrando(false); d.recarregar(); }} onCancelar={() => { esquecerTime(); setEntrando(false); }} />
      )}
      {!tec && ativo && <FaixaJogador jogador={ativo} jogadores={meusJogadores} onTrocar={setAtivo} />}
      {precisaEscolher && <EscolherJogador jogadores={meusJogadores} onEscolher={setAtivo} titulo="os times" />}
      {!d.carregando && !precisaEscolher && times.length === 0 && !entrando && (
        <div className="vazio">
          <div className="bola"><Ic n="escudo" t={40} /></div>
          <h3>Nenhum time ainda</h3>
          <p className="muted small">Crie o time da família ou, se você é técnico, o time com as categorias. Para entrar no time de um técnico, use o código que ele passar.</p>
        </div>
      )}
      {!precisaEscolher && (() => {
        const vinc = (tid: string) => (ativo && !tec ? d.vinculos.find((v) => v.jogador_id === ativo.id && v.time_id === tid) : undefined);
        const cartao = (t: Time) => {
          const elenco = d.vinculos.filter((v) => v.time_id === t.id && v.status === 'ativo').length;
          const jogos = d.jogos.filter((j) => j.time_id === t.id && !j.substituido_por).length;
          const v = vinc(t.id);
          return (
            <Link key={t.id} to={`/times/${t.id}`} className={'cartao clicavel' + (v?.fim ? ' time-finalizado' : '')}>
              <div className="linha">
                <EscudoTime t={t} />
                <div className="cresce" style={{ minWidth: 0 }}>
                  <h3>{t.nome}</h3>
                  {v && <p className={'small ' + (v.fim ? 'muted' : 'periodo-atual')}>{periodoNoTime(v)}</p>}
                  <p className="muted small">
                    {t.modalidade[0].toUpperCase() + t.modalidade.slice(1)} · {t.tipo === 'tecnico' ? 'time do técnico' : 'particular'} · {elenco} atleta{elenco === 1 ? '' : 's'} · {jogos} jogo{jogos === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
            </Link>
          );
        };
        const ordem = (a: Time, b: Time) => ((vinc(b.id)?.inicio ?? '') + (vinc(b.id)?.fim ?? '')).localeCompare((vinc(a.id)?.inicio ?? '') + (vinc(a.id)?.fim ?? ''));
        const atuais = times.filter((t) => !vinc(t.id)?.fim).sort(ordem);
        const finalizados = times.filter((t) => vinc(t.id)?.fim).sort((a, b) => (vinc(b.id)!.fim!).localeCompare(vinc(a.id)!.fim!));
        return (
          <>
            {atuais.length > 0 && finalizados.length > 0 && <span className="selo">Times atuais</span>}
            {atuais.map(cartao)}
            {finalizados.length > 0 && <span className="selo" style={{ marginTop: 8 }}>Times anteriores</span>}
            {finalizados.map(cartao)}
          </>
        );
      })()}
      {tec || codigoUrl ? null : entrando ? (
        <EntrarComCodigo jogadores={d.jogadores.filter((j) => podeEditar(d, j.id))} codigoInicial={codigoUrl}
          onPronto={() => { setEntrando(false); d.recarregar(); }} onCancelar={() => { esquecerTime(); setEntrando(false); }} />
      ) : (
        d.jogadores.length > 0 && (
          <button className="btn btn-fantasma" onClick={() => setEntrando(true)}>Tenho um código de time</button>
        )
      )}
    </main>
  );
}

interface PreviaTime { nome: string; modalidade: string; cor: string | null; escudo_url: string | null; tecnico: string; categorias: string[] }

const CODIGO_NAO_ACHADO = 'Código de time não encontrado. Confira com o técnico.';

export function EntrarComCodigo({ jogadores, onPronto, onCancelar, codigoInicial = '' }: {
  jogadores: { id: string; nome: string; apelido: string; data_nascimento?: string }[]; onPronto: () => void; onCancelar: () => void; codigoInicial?: string;
}) {
  const [codigo, setCodigo] = useState(codigoInicial);
  const [escolhidos, setEscolhidos] = useState<string[]>(jogadores.length === 1 ? [jogadores[0].id] : []);
  const unico = jogadores.length === 1 ? jogadores[0].id : null;
  useEffect(() => { if (unico) setEscolhidos((x) => (x.length ? x : [unico])); }, [unico]);
  const [diario, setDiario] = useState(false);
  const [aniversario, setAniversario] = useState(false);
  const [telefone, setTelefone] = useState('');
  const [previa, setPrevia] = useState<PreviaTime | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [pronto, setPronto] = useState<string | null>(null);
  const cod = codigo.trim().toUpperCase();
  const [categoria] = useState(() => new URLSearchParams(location.search).get('cat') ?? categoriaGuardada());
  useEffect(() => {
    if (cod.length < 4) return setPrevia(undefined);
    let vivo = true;
    supabase.rpc('time_pelo_codigo', { p_codigo: cod }).then(({ data, error }) => {
      if (!vivo) return;
      setPrevia(error ? undefined : (data as PreviaTime) ?? null);
      if (error && /Muitas tentativas/.test(error.message)) setErro(error.message);
    });
    return () => { vivo = false; };
  }, [cod]);
  const nomeDe = (id: string) => { const j = jogadores.find((x) => x.id === id); return j ? j.apelido || j.nome.split(' ')[0] : ''; };
  // Time só de adultos (Livre, Master…) com criança escolhida: pede confirmação
  const [confirmaAdulto, setConfirmaAdulto] = useState(false);
  const soAdultos = !!previa && previa.categorias.length > 0 && previa.categorias.every((c) => (ADULTAS as readonly string[]).includes(c));
  const menores = soAdultos ? escolhidos.filter((id) => { const j = jogadores.find((x) => x.id === id); return j?.data_nascimento && idadeEmAnos(j.data_nascimento) < 18; }) : [];

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (!escolhidos.length) return setErro('Escolha quem vai entrar no time.');
    if (telefone.replace(/\D/g, '').length < 10) return setErro('Informe o telefone (WhatsApp) do responsável, com DDD.');
    if (menores.length && !confirmaAdulto) return setErro('Confirme que ele joga neste time de adultos.');
    setSalvando(true); setErro(null);
    for (const jid of escolhidos) {
      const { data: entrou, error } = await supabase.rpc('entrar_no_time', { p_codigo: cod, p_jogador: jid, p_telefone: telefone.replace(/\D/g, ''), p_aniversario: aniversario, ...(categoria ? { p_categoria: categoria } : {}) });
      if (error) { setSalvando(false); return setErro(mensagemDeErro(error)); }
      if (!entrou) { setSalvando(false); return setErro(CODIGO_NAO_ACHADO); }
      if (diario) await supabase.rpc('registrar_consentimento', { p_jogador: jid, p_tipo: 'bem_estar_tecnico', p_valor: 'aceito', p_versao: VERSAO_TERMOS });
    }
    esquecerTime();
    setSalvando(false);
    setPronto(escolhidos.map(nomeDe).join(' e '));
  }

  if (pronto)
    return (
      <section className="cartao pilha convite-ok">
        <div className="convite-ok-ic" aria-hidden="true">✅</div>
        <h3>{pronto} entrou no {previa?.nome ?? 'time'}{categoria && previa?.categorias.includes(categoria) ? ` · ${categoria}` : ''}!</h3>
        <p className="muted small">Agora os jogos que o técnico lançar aparecem na Agenda e os gols e assistências vão direto para o perfil.</p>
        <button className="btn btn-primario" onClick={onPronto}>Ver o time</button>
      </section>
    );

  if (!jogadores.length)
    return (
      <section className="cartao pilha">
        <h3>Convite para o time {cod}</h3>
        <p className="muted small">Primeiro, cadastre o atleta (leva 1 minuto). Depois o app volta aqui para colocá-lo no time.</p>
        <Link to="/jogador/novo" className="btn btn-primario">Cadastrar meu filho</Link>
        <button type="button" className="link" onClick={onCancelar}>Agora não</button>
      </section>
    );

  return (
    <form className="cartao pilha convite-time" onSubmit={entrar}>
      {previa ? (
        <div className="convite-time-topo">
          <Escudo nome={previa.nome} url={previa.escudo_url} cor={previa.cor ?? undefined} tamanho={64} />
          <div className="cresce" style={{ minWidth: 0 }}>
            <p className="selo" style={{ margin: 0 }}>Convite do técnico{previa.tecnico ? ` ${previa.tecnico}` : ''}</p>
            <h3 style={{ margin: '2px 0' }}>{previa.nome}</h3>
            <p className="muted small" style={{ margin: 0 }}>{previa.modalidade[0].toUpperCase() + previa.modalidade.slice(1)}{categoria && previa.categorias.includes(categoria) ? '' : previa.categorias.length ? ' · ' + previa.categorias.join(' · ') : ''}</p>
            {categoria && previa.categorias.includes(categoria) && <span className="convite-cat">{categoria}</span>}
          </div>
        </div>
      ) : <h3>Entrar no time de um técnico</h3>}
      {!codigoInicial && <input id="codigo-time" required placeholder="Código do time" autoCapitalize="characters" value={codigo} onChange={(e) => setCodigo(e.target.value)} aria-label="Código do time" />}
      {previa === null && <p className="erro small" style={{ margin: 0 }}>Não achamos um time com esse código. Confira com o técnico.</p>}
      <div className="pilha" style={{ gap: 8 }}>
        <b className="small">Quem vai jogar neste time?</b>
        <div className="chips">
          {jogadores.map((j) => (
            <button key={j.id} type="button" className="chip" aria-pressed={escolhidos.includes(j.id)}
              onClick={() => setEscolhidos(escolhidos.includes(j.id) ? escolhidos.filter((x) => x !== j.id) : [...escolhidos, j.id])}>{nomeDe(j.id)}</button>
          ))}
        </div>
      </div>
      <div className="convite-o-que pilha">
        <b className="small">O que o técnico vai ver</b>
        <p className="small">✅ Nome, apelido, foto de perfil e categoria (que indica a idade)</p>
        <p className="small">✅ O seu telefone, para falar com você quando precisar</p>
        <p className="small">✅ Os jogos deste time: gols, assistências e cartões que ele lançar</p>
        <p className="small">🔒 Outras fotos e outros times continuam só com a família</p>
      </div>
      <label className="campo">Seu telefone (WhatsApp)
        <input inputMode="tel" required value={telefone} onChange={(e) => setTelefone(mascaraTelefone(e.target.value))} placeholder="(61) 99999-9999" />
      </label>
      <label className="linha convite-check">
        <input type="checkbox" checked={aniversario} onChange={(e) => setAniversario(e.target.checked)} />
        <span className="small"><b>Mostrar ao técnico o dia do aniversário</b> (dia e mês), para ele lembrar. Opcional, dá para mudar depois em Conta → Privacidade.</span>
      </label>
      <label className="linha convite-check">
        <input type="checkbox" checked={diario} onChange={(e) => setDiario(e.target.checked)} />
        <span className="small"><b>Também autorizo o técnico a acompanhar o diário e o bem-estar</b> (como se sentiu nos jogos). Opcional, dá para mudar depois em Conta → Privacidade.</span>
      </label>
      {menores.length > 0 && (
        <div className="aviso small pilha" style={{ gap: 6 }}>
          <span>⚠️ <b>{previa!.nome}</b> só tem categorias de adultos ({previa!.categorias.join(', ')}) e {menores.map(nomeDe).join(' e ')} {menores.length > 1 ? 'têm' : 'tem'} menos de 18 anos.</span>
          <label className="aceite"><input type="checkbox" checked={confirmaAdulto} onChange={(e) => setConfirmaAdulto(e.target.checked)} /><span>Confirmo que {menores.map(nomeDe).join(' e ')} {menores.length > 1 ? 'jogam' : 'joga'} neste time</span></label>
        </div>
      )}
      <Erro msg={erro} />
      <button className="btn btn-primario" disabled={salvando || previa === null || (menores.length > 0 && !confirmaAdulto)}>{salvando ? 'Entrando…' : escolhidos.length ? `Colocar ${escolhidos.map(nomeDe).join(' e ')} no time` : 'Entrar no time'}</button>
      <button type="button" className="link" onClick={onCancelar}>Cancelar</button>
    </form>
  );
}

export function NovoTime() {
  const nav = useNavigate();
  const [f, setF] = useState({ nome: '', modalidade: 'futsal' as Time['modalidade'], cor: CORES[0], tipo: 'particular' as Time['tipo'] });
  const [cats, setCats] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [escudo, setEscudo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [periodo, setPeriodo] = useState({ inicio: '', fim: '' });
  const d = useDados();
  const ativoId = lerJogadorAtivo();
  const atleta = d.jogadores.find((j) => j.id === ativoId);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (periodo.inicio && periodo.fim && periodo.fim < periodo.inicio) return setErro('A data "Jogou até" não pode ser antes de "Começou a jogar em".');
    if (f.tipo === 'tecnico' && cats.length === 0) return setErro('Escolha pelo menos uma categoria do time.');
    const { data, error } = await supabase.from('times').insert({ ...f, nome: f.nome.trim(), escudo_url: escudo ?? escudoDoCatalogo(d, f.nome) }).select('id').single();
    if (error) return setErro(mensagemDeErro(error));
    if (cats.length) {
      const r = await supabase.from('time_categorias').insert(cats.map((c) => ({ time_id: data.id, categoria: c })));
      if (r.error) return setErro(mensagemDeErro(r.error));
    }
    const ativo = lerJogadorAtivo();
    if (ativo && f.tipo === 'particular')
      await supabase.from('jogador_times').insert({ jogador_id: ativo, time_id: data.id, inicio: periodo.inicio || null, fim: periodo.fim || null });
    await atualizarDados();
    // veio do "Primeiros passos": volta para a tela do atleta, com o passo do time marcado
    const voltar = new URLSearchParams(location.search).get('voltar');
    nav(voltar && voltar.startsWith('/') && !voltar.startsWith('//') ? voltar : `/times/${data.id}`, { replace: true });
  }

  return (
    <main className="tela sem-menu">
      <Topo titulo="Novo time" />
      <form className="pilha" onSubmit={salvar}>
        <label className="campo">
          Nome do time
          <input id="time-nome" required placeholder="Ex.: Magnus" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </label>
        <div className="linha">
          <Escudo nome={f.nome || '?'} url={escudo ?? escudoDoCatalogo(d, f.nome)} cor={f.cor} />
          {!escudo && escudoDoCatalogo(d, f.nome) && <span className="muted small">Escudo do catálogo</span>}
          <EscolherImagem id="novo-escudo" desativado={enviando} onArquivo={async (arq) => {
            setEnviando(true); setErro(null);
            try { setEscudo(await enviarEscudo(arq)); } catch (e) { setErro(mensagemDeErro(e)); } finally { setEnviando(false); }
          }}>{enviando ? 'Enviando…' : escudo ? 'Trocar escudo' : '+ Foto do escudo'}</EscolherImagem>
        </div>
        <fieldset className="pilha" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="selo" style={{ marginBottom: 8 }}>Modalidade</legend>
          <div className="chips">
            {(['futsal', 'campo', 'society'] as const).map((m) => (
              <button type="button" key={m} className="chip" aria-pressed={f.modalidade === m} onClick={() => setF({ ...f, modalidade: m })}>
                {m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="pilha" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="selo" style={{ marginBottom: 8 }}>Cor</legend>
          <div className="chips">
            {CORES.map((c) => (
              <button type="button" key={c} className="chip" aria-pressed={f.cor === c} aria-label={`Cor ${c}`} onClick={() => setF({ ...f, cor: c })}
                style={{ width: 40, padding: 0, justifyContent: 'center' }}>
                <span style={{ width: 22, height: 22, borderRadius: 11, background: c, border: '1px solid var(--border)' }} />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="pilha" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="selo" style={{ marginBottom: 8 }}>Quem cuida do time</legend>
          <div className="grade-2">
            <button type="button" className="chip" aria-pressed={f.tipo === 'particular'} onClick={() => setF({ ...f, tipo: 'particular' })}>Família</button>
            <button type="button" className="chip" aria-pressed={f.tipo === 'tecnico'} onClick={() => setF({ ...f, tipo: 'tecnico' })}>Sou o técnico</button>
          </div>
          <p className="muted small">
            {f.tipo === 'particular'
              ? 'Só os responsáveis dos seus jogadores veem o time. Você lança os jogos.'
              : 'Você cadastra as categorias, passa o código do time às famílias e seus lançamentos valem como oficiais.'}
          </p>
        </fieldset>
        {f.tipo === 'tecnico' && (
          <fieldset className="pilha" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="selo" style={{ marginBottom: 8 }}>Categorias do time</legend>
            <div className="chips">
              {todasCategorias().map((c) => (
                <button type="button" key={c} className="chip" aria-pressed={cats.includes(c)}
                  onClick={() => setCats(cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c])}>{c}</button>
              ))}
            </div>
          </fieldset>
        )}
        {f.tipo === 'particular' && atleta && (
          <fieldset className="pilha" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="selo" style={{ marginBottom: 8 }}>Quando {chamarDe(atleta)} jogou neste time</legend>
            <PeriodoNoTime inicio={periodo.inicio} fim={periodo.fim} onChange={setPeriodo} />
          </fieldset>
        )}
        <Erro msg={erro} />
        <button className="btn btn-primario">Criar time</button>
      </form>
    </main>
  );
}

export function TimeDetalhe() {
  const { id } = useParams();
  const d = useDados();
  const [meuId, setMeuId] = useState<string | null>(null);
  const [cats, setCats] = useState<string[]>([]);
  const [catSel, setCatSel] = useState('');
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMeuId(data.user?.id ?? null));
    if (id) supabase.from('time_categorias').select('categoria').eq('time_id', id).then(({ data }) => setCats((data ?? []).map((c) => c.categoria)));
  }, [id]);
  const time = d.times.find((t) => t.id === id);
  if (d.carregando) return <main className="tela" aria-busy="true" />;
  if (!time && buscarSeFaltar(id)) return <main className="tela" aria-busy="true" />;
  if (!time) return <main className="tela"><Topo titulo="Time" /><p className="muted">Time não encontrado.</p></main>;

  const souDono = time.dono_id === meuId;
  // dono ou colaborador do time do técnico: lança, edita, escalação, elenco e campeonatos
  const cuido = souDono || cuidoDoTime(d, time);
  const jogos = d.jogos.filter((j) => j.time_id === time.id && !j.substituido_por && (!catSel || j.categoria === catSel));
  const elenco = d.vinculos.filter((v) => v.time_id === time.id && v.status === 'ativo')
    .map((v) => ({ v, j: d.jogadores.find((j) => j.id === v.jogador_id) })).filter((x) => x.j);
  const camps = d.campeonatos.filter((c) => c.time_id === time.id);

  // Estatística do time (artilharia, garçons, cartões)
  const ranking = new Map<string, { nome: string; gols: number; assist: number; cartoes: number; jogos: number }>();
  for (const g of jogos.filter(contaNasEstatisticas)) {
    for (const p of d.participacoes.filter((p) => p.jogo_id === g.id)) {
      const j = d.jogadores.find((x) => x.id === p.jogador_id);
      if (!j) continue;
      const r = ranking.get(j.id) ?? { nome: chamarDe(j), gols: 0, assist: 0, cartoes: 0, jogos: 0 };
      r.gols += golsDoJogador(g, p); r.assist += p.assistencias; r.cartoes += p.amarelos + (p.vermelho ? 1 : 0); r.jogos++;
      ranking.set(j.id, r);
    }
  }
  // Jogadores sem conta no app: números da súmula do técnico (escalação)
  for (const g of jogos.filter(contaNasEstatisticas)) {
    const comConta = new Set(d.participacoes.filter((p) => p.jogo_id === g.id).flatMap((p) => {
      const j = d.jogadores.find((x) => x.id === p.jogador_id);
      return j ? [j.apelido, j.nome, j.nome.split(' ')[0]].filter(Boolean).map((n) => n!.trim().toLowerCase()) : [];
    }));
    for (const e of g.escalacao ?? []) {
      const nome = e.nome.trim();
      if (!nome || comConta.has(nome.toLowerCase())) continue;
      const k = 'sumula:' + nome.toLowerCase();
      const r = ranking.get(k) ?? { nome, gols: 0, assist: 0, cartoes: 0, jogos: 0 };
      r.gols += e.gols ?? 0; r.assist += e.assistencias ?? 0; r.jogos++;
      ranking.set(k, r);
    }
  }
  const linhasRanking = [...ranking].filter(([k, r]) => !k.startsWith('sumula:') || r.gols > 0 || r.assist > 0).map(([, r]) => r).sort((a, b) => b.gols - a.gols || b.assist - a.assist);
  const oficiais = jogos.filter(contaNasEstatisticas);
  // Posição usada na última escalação deste time (quando a posição do elenco ainda não foi escolhida)
  const posicaoNaEscalacao = (apelido: string, nome: string) => {
    const alvo = [apelido, nome, nome.split(' ')[0]].map((x) => x.trim().toLowerCase());
    for (const g of d.jogos.filter((x) => x.time_id === time.id)) {
      const e = (g.escalacao ?? []).find((x) => alvo.includes(x.nome.trim().toLowerCase()));
      if (e?.posicao) return e.posicao;
    }
    return null;
  };
  const v = oficiais.filter((j) => j.resultado === 'V').length, e = oficiais.filter((j) => j.resultado === 'E').length;
  const aproveitamento = oficiais.length ? Math.round(((v * 3 + e) / (oficiais.length * 3)) * 100) : 0;

  return (
    <main className="tela">
      <Topo titulo={time.nome} />
      <div className="linha">
        <EscudoTime t={time} />
        <p className="muted small cresce">
          {time.modalidade[0].toUpperCase() + time.modalidade.slice(1)} · {time.tipo === 'tecnico' ? 'time do técnico' : 'particular'}
        </p>
        {souDono && (
          <EscolherImagem id="escudo-time" onArquivo={async (f) => {
            try { await salvarEscudoTime(time.id, f); d.recarregar(); }
            catch (e) { alert(mensagemDeErro(e)); }
          }}>{time.escudo_url ? 'Trocar escudo' : '+ Escudo'}</EscolherImagem>
        )}
      </div>
      {souDono && time.tipo === 'tecnico' && (
        <div className="cartao">
          <p className="selo">Código do time</p>
          <b className="num" style={{ fontSize: 28, letterSpacing: '0.14em' }}>{time.codigo}</b>
          <p className="muted small">Escolha a categoria e mande o convite no grupo das famílias. Quem toca no link entra direto no time, já na categoria certa. Isso vale como a autorização do responsável.</p>
          <ConvidarAtletas time={time} categorias={cats} />
        </div>
      )}
      {souDono && time.tipo === 'tecnico' && (() => {
        const fora = d.jogadores.filter((j) => podeEditar(d, j.id) && !elenco.some((x) => x.j!.id === j.id));
        // depois que um atleta seu entra no elenco, some (as contas não se misturam)
        if (!fora.length || elenco.some((x) => podeEditar(d, x.j!.id))) return null;
        return (
          <div className="cartao pilha" style={{ gap: 8 }}>
            <p className="selo">Também joga neste time?</p>
            <p className="muted small">Se você (ou alguém da sua família) é técnico e jogador, coloque no elenco: os gols da súmula vão para o perfil dele e os jogos aparecem na agenda.</p>
            <div className="chips">
              {fora.map((j) => (
                <button key={j.id} type="button" className="chip" onClick={async () => {
                  const { data: entrou, error } = await supabase.rpc('entrar_no_time', { p_codigo: time.codigo, p_jogador: j.id });
                  if (error) alert(mensagemDeErro(error)); else if (!entrou) alert(CODIGO_NAO_ACHADO); else d.recarregar();
                }}>+ {chamarDe(j)} joga aqui</button>
              ))}
            </div>
          </div>
        );
      })()}
      {cats.length > 0 && (
        <div className="chips" aria-label="Categoria">
          <button className="chip" aria-pressed={!catSel} onClick={() => setCatSel('')}>Todas</button>
          {cats.map((c) => <button key={c} className="chip" aria-pressed={catSel === c} onClick={() => setCatSel(c)}>{c}</button>)}
        </div>
      )}

      <div className="numeros">
        <div className="numero"><b>{oficiais.length}</b><span>Jogos</span></div>
        <div className="numero"><b>{oficiais.reduce((s, j) => s + j.gols_pro, 0)}</b><span>Gols pró</span></div>
        <div className="numero"><b>{oficiais.reduce((s, j) => s + j.gols_contra, 0)}</b><span>Contra</span></div>
        <div className="numero"><b>{aproveitamento}%</b><span>Aprov.</span></div>
      </div>

      {linhasRanking.length > 0 && (
        <section className="cartao" style={{ overflowX: 'auto' }}>
          <h3 style={{ marginBottom: 8 }}>Artilharia e garçons</h3>
          <table className="tabela">
            <thead><tr><th>Atleta</th><th className="n">J</th><th className="n">Gols</th><th className="n">Assist.</th><th className="n">Cart.</th></tr></thead>
            <tbody>
              {linhasRanking.map((r) => (
                <tr key={r.nome}><td>{r.nome}</td><td className="n">{r.jogos}</td><td className="n"><b>{r.gols}</b></td><td className="n">{r.assist}</td><td className="n">{r.cartoes}</td></tr>
              ))}
            </tbody>
          </table>
          {!cuido && <p className="muted small" style={{ marginTop: 8 }}>Mostra só os seus jogadores.</p>}
        </section>
      )}

      <section className="pilha">
        <div className="secao-titulo"><h2>Elenco</h2></div>
        {time.tipo === 'tecnico' && !cuido && <p className="aviso">Time do técnico: só ele lança jogos e altera o time. Você acompanha tudo por aqui.</p>}
        {elenco.length === 0 && <p className="muted small">Ninguém no elenco ainda. Abra o perfil de um jogador e toque em “Colocar num time”.</p>}
        {elenco.map(({ v, j }) => (
          <div key={j!.id} className="cartao pilha" style={{ gap: 10 }}>
            <Link to={time.tipo === 'tecnico' && souDono ? `/tecnico/acompanhamento?atleta=${j!.id}` : `/jogador/${j!.id}`} className="linha" style={{ color: 'inherit', textDecoration: 'none' }}>
              <Avatar jogador={j!} numero={v.numero_camisa} />
              <div className="cresce" style={{ minWidth: 0 }}>
                <h3>{chamarDe(j!)}</h3>
                <p className="muted small">{(() => {
                  const pos = v.posicao ?? posicaoNaEscalacao(j!.apelido, j!.nome);
                  return [v.categoria, pos ?? 'Posição não informada', v.numero_camisa != null && `camisa ${v.numero_camisa}`].filter(Boolean).join(' · ');
                })()}</p>
                <p className={'small ' + (v.fim ? 'muted' : 'periodo-atual')}>{periodoNoTime(v)}</p>
              </div>
            </Link>
            {(time.tipo === 'tecnico' ? cuido : podeEditar(d, j!.id)) && (
              <div className="grade-2 campos-elenco">
                <label className="campo-mini">
                  <span>Posição</span>
                  <select id={`pos-${j!.id}`} value={v.posicao ?? ''} onChange={async (e) => {
                    await supabase.from('jogador_times').update({ posicao: e.target.value || null }).match({ jogador_id: j!.id, time_id: time.id });
                    d.recarregar();
                  }}>
                    <option value="">{posicaoNaEscalacao(j!.apelido, j!.nome) ? `${posicaoNaEscalacao(j!.apelido, j!.nome)} (escalação)` : 'Escolher'}</option>
                    {POSICOES[time.modalidade].map((x) => <option key={x}>{x}</option>)}
                  </select>
                </label>
                <label className="campo-mini">
                  <span>Categoria neste time</span>
                  <select id={`cat-${j!.id}`} value={v.categoria ?? ''} onChange={async (e) => {
                    await supabase.from('jogador_times').update({ categoria: e.target.value || null }).match({ jogador_id: j!.id, time_id: time.id });
                    d.recarregar();
                  }}>
                    <option value="">Automática</option>
                    {categoriasDaCarreira(j!.data_nascimento).map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
              </div>
            )}
            {(time.tipo === 'tecnico' ? cuido : podeEditar(d, j!.id)) && (
              <PeriodoNoTime inicio={v.inicio ?? ''} fim={v.fim ?? ''} onChange={async (p) => {
                if (p.inicio && p.fim && p.fim < p.inicio) return alert('A data "Jogou até" não pode ser antes de "Começou a jogar em".');
                const { error } = await supabase.from('jogador_times').update({ inicio: p.inicio || null, fim: p.fim || null }).match({ jogador_id: j!.id, time_id: time.id });
                if (error) alert(mensagemDeErro(error));
                d.recarregar();
              }} />
            )}
          </div>
        ))}
      </section>

      {(() => {
        const t = camps.filter((c) => c.situacao === 'campeao').length, v = camps.filter((c) => c.situacao === 'vice').length;
        return t + v > 0 ? <p className="linha-trofeus"><Ic n="trofeu" t={16} className="ic-ouro" /> {t} título{t === 1 ? '' : 's'}{v ? ` · ${v} vice${v === 1 ? '' : 's'}` : ''} <span className="muted small">(veja na Sala de troféus do atleta)</span></p> : null;
      })()}

      <ColegasDoTime timeId={time.id} modalidade={time.modalidade} colegas={d.colegas.filter((c) => c.time_id === time.id)}
        podeEditar={cuido || (time.tipo !== 'tecnico' && elenco.some(({ j }) => podeEditar(d, j!.id)))} onMudou={d.recarregar} />

      <Campeonatos timeId={time.id} categorias={cats.length ? cats : [...new Set(elenco.map(({ j }) => categoriaNatural(j!.data_nascimento)))]} camps={camps} podeEditar={cuido || time.tipo === 'particular'} podeExcluir={souDono || time.tipo === 'particular'} onMudou={d.recarregar}
        time={time} jogosPorCamp={(cid) => d.jogos.filter((g) => g.campeonato_id === cid && !g.substituido_por).length} />

      {jogos.length > 0 && (
        <section className="cartao">
          <h3 style={{ marginBottom: 12 }}>Últimos jogos do time {jogos.length > 5 && <span className="muted small">(5 de {jogos.length})</span>}</h3>
          <div className="pilha" style={{ gap: 8 }}>
            {jogos.filter((j) => new Date(j.data_hora).getTime() <= Date.now()).slice(0, 5).map((j) => (
              <LinhaJogo key={j.id} jogo={j} time={time} escudoAdversario={escudoDoAdversario(d, j.adversario)}
                sub={[j.categoria, d.campeonatos.find((c) => c.id === j.campeonato_id)?.nome, j.oficial && time.tipo === 'tecnico' ? 'oficial' : ''].filter(Boolean).join(' · ')} />
            ))}
          </div>
        </section>
      )}
      {time.tipo === 'tecnico' && cuido && (
        <Link to={`/times/${time.id}/relatorio`} className="cartao linha" style={{ gap: 12, textDecoration: 'none', color: 'inherit' }}>
          <Ic n="documento" t={26} />
          <span className="cresce"><b>Relatório da temporada</b><br /><span className="muted small">Campanha, campeonatos e atletas, em PDF para as famílias</span></span>
          <span aria-hidden>›</span>
        </Link>
      )}
      {time.tipo === 'tecnico' && cuido && <Colaboradores time={time} souDono={souDono} onMudou={d.recarregar} />}
      {souDono && <ExcluirTime timeId={time.id} nome={time.nome} jogos={d.jogos.filter((g) => g.time_id === time.id).length} campeonatos={camps.length} />}
    </main>
  );
}

function Campeonatos({ timeId, categorias, camps, podeEditar, podeExcluir, onMudou, time, jogosPorCamp }: {
  timeId: string; categorias: string[]; camps: Campeonato[]; podeEditar: boolean; podeExcluir: boolean; onMudou: () => void;
  time?: Pick<Time, 'nome' | 'escudo_url' | 'cor'>; jogosPorCamp: (id: string) => number;
}) {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ nome: '', temporada: String(new Date().getFullYear()), categoria: '' });
  const [erro, setErro] = useState<string | null>(null);
  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const { error } = await supabase.from('campeonatos').insert({
      time_id: timeId, nome: f.nome.trim(), temporada: Number(f.temporada), categoria: f.categoria || null,
    });
    if (error) return setErro(mensagemDeErro(error));
    setAberto(false);
    setF({ ...f, nome: '' });
    onMudou();
  }
  const [apagando, setApagando] = useState<string | null>(null);
  const [erroApagar, setErroApagar] = useState<string | null>(null);
  async function excluir(c: Campeonato) {
    setErroApagar(null);
    const { error } = await supabase.rpc('excluir_campeonato', { p_id: c.id });
    if (error) return setErroApagar(mensagemDeErro(error));
    setApagando(null);
    onMudou();
  }
  async function mudar(c: Campeonato, situacao: Campeonato['situacao']) {
    await supabase.from('campeonatos').update({ situacao }).eq('id', c.id);
    onMudou();
  }
  return (
    <section className="pilha">
      <div className="secao-titulo">
        <h2>Campeonatos</h2>
        {podeEditar && !aberto && <button className="link" onClick={() => setAberto(true)}>+ Novo campeonato</button>}
      </div>
      {aberto && (
        <form className="cartao pilha" onSubmit={criar}>
          <label className="campo">
            Nome do campeonato
            <input id="camp-nome" required placeholder="Ex.: Copa Brasília" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          </label>
          <div className="grade-2">
            <label className="campo">
              Temporada
              <input id="camp-temp" type="number" inputMode="numeric" min={2000} max={2100} required value={f.temporada} onChange={(e) => setF({ ...f, temporada: e.target.value })} />
            </label>
            <label className="campo">
              Categoria
              <select id="camp-cat" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>
                <option value="">Todas</option>
                {categorias.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <Erro msg={erro} />
          <button className="btn btn-primario">Criar campeonato</button>
          <button type="button" className="link" onClick={() => setAberto(false)}>Cancelar</button>
        </form>
      )}
      {camps.length === 0 && !aberto && <p className="muted small">Nenhum campeonato ainda. Crie aqui ou na hora de lançar um jogo.</p>}
      {camps.map((c) => (
        <div key={c.id} className="cartao pilha" style={{ gap: 10 }}>
          <Link to={`/campeonato/${c.id}`} className="linha" style={{ color: 'inherit', textDecoration: 'none', gap: 10 }}>
            {time && <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={36} />}
            <div className="cresce" style={{ minWidth: 0 }}>
              <h3>{c.nome} {c.temporada}</h3>
              <p className="muted small">{c.categoria ?? 'Todas as categorias'} · {jogosPorCamp(c.id)} jogo{jogosPorCamp(c.id) === 1 ? '' : 's'}</p>
            </div>
            <span className="seta" aria-hidden="true">›</span>
          </Link>
          {podeEditar ? (
            <div className="linha" style={{ gap: 8 }}>
              <label className="campo-mini cresce">
                <select id={`camp-${c.id}`} value={c.situacao} onChange={(e) => mudar(c, e.target.value as Campeonato['situacao'])} aria-label={`Situação do ${c.nome}`}>
                  {Object.entries(SITUACOES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              {podeExcluir && <button className="btn-icone" title="Excluir campeonato" aria-label={`Excluir ${c.nome}`} onClick={() => { setApagando(c.id); setErroApagar(null); }}><Ic n="lixeira" t={18} /></button>}
            </div>
          ) : (
            <span className="etiqueta" style={{ alignSelf: 'flex-start' }}>{SITUACOES[c.situacao]}</span>
          )}
          {apagando === c.id && (
            <div className="pilha" style={{ flexBasis: '100%' }}>
              <p className="small"><b>Excluir “{c.nome}”?</b> Os jogos dele continuam no app, mas passam a contar como amistosos. Não dá para desfazer.</p>
              <div className="grade-2">
                <button className="btn btn-primario btn-pequeno" style={{ width: '100%' }} onClick={() => excluir(c)}>Sim, excluir</button>
                <button className="btn btn-fantasma btn-pequeno" style={{ width: '100%' }} onClick={() => setApagando(null)}>Cancelar</button>
              </div>
              <Erro msg={erroApagar} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function ColegasDoTime({ timeId, modalidade, colegas, podeEditar, onMudou }: {
  timeId: string; modalidade: keyof typeof POSICOES; colegas: Colega[]; podeEditar: boolean; onMudou: () => void;
}) {
  const [f, setF] = useState({ nome: '', posicao: '', numero: '' });
  const [erro, setErro] = useState<string | null>(null);
  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const { error } = await supabase.from('time_colegas').insert({
      time_id: timeId, nome: f.nome.trim(), posicao: f.posicao || null, numero: f.numero === '' ? null : Number(f.numero),
    });
    if (error) return setErro(/time_colegas/.test(error.message) ? 'Falta rodar o SQL da escalação no Supabase (aplicar-escalacao.sql).' : /duplicate|unique/i.test(error.message) ? 'Esse nome já está no elenco.' : mensagemDeErro(error));
    setF({ nome: '', posicao: '', numero: '' });
    onMudou();
  }
  async function remover(id: string) {
    await supabase.from('time_colegas').delete().eq('id', id);
    onMudou();
  }
  if (!podeEditar && !colegas.length) return null;
  return (
    <section className="pilha">
      <div className="secao-titulo"><h2>Colegas do time</h2></div>
      <p className="muted small">Quem joga junto e não tem conta no app. Eles aparecem prontos na escalação de cada jogo.</p>
      {colegas.map((c) => (
        <div key={c.id} className="cartao linha" style={{ padding: '10px 14px' }}>
          <span className="num camisa">{c.numero ?? '–'}</span>
          <b className="cresce">{c.nome}</b>
          <span className="muted small">{c.posicao ?? ''}</span>
          {podeEditar && <button className="link" aria-label={`Remover ${c.nome}`} onClick={() => remover(c.id)}><Ic n="x" t={16} /></button>}
        </div>
      ))}
      {podeEditar && (
        <form className="cartao pilha" onSubmit={adicionar}>
          <div className="escalado" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 7.5rem) 3.6rem' }}>
            <input id="colega-nome" required placeholder="Nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} aria-label="Nome do colega" />
            <select id="colega-pos" value={f.posicao} onChange={(e) => setF({ ...f, posicao: e.target.value })} aria-label="Posição">
              <option value="">Posição</option>
              {POSICOES[modalidade].map((p) => <option key={p}>{p}</option>)}
            </select>
            <input id="colega-num" type="number" inputMode="numeric" min={0} max={99} placeholder="Nº" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} aria-label="Número da camisa" />
          </div>
          <Erro msg={erro} />
          <button className="btn btn-fantasma">+ Adicionar ao elenco</button>
        </form>
      )}
    </section>
  );
}

function ExcluirTime({ timeId, nome, jogos, campeonatos }: { timeId: string; nome: string; jogos: number; campeonatos: number }) {
  const nav = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const temDados = jogos > 0 || campeonatos > 0;
  const confirmado = !temDados || texto.trim().toUpperCase() === 'EXCLUIR';

  async function excluir() {
    setExcluindo(true);
    setErro(null);
    const { error, count } = await supabase.from('times').delete({ count: 'exact' }).eq('id', timeId);
    setExcluindo(false);
    if (error) return setErro(mensagemDeErro(error));
    if (!count) return setErro('Só quem criou o time pode excluí-lo.');
    nav('/times', { replace: true });
  }

  if (!aberto)
    return (
      <button className="btn btn-contorno" style={{ marginTop: 8 }} onClick={() => setAberto(true)}><Ic n="lixeira" /> Excluir time</button>
    );
  return (
    <section className="cartao pilha" style={{ borderColor: 'var(--accent)' }}>
      <h3>Excluir “{nome}”?</h3>
      {temDados ? (
        <>
          <p className="small">
            Isso apaga <b>de vez</b> o time e também{' '}
            <b>{jogos} jogo{jogos === 1 ? '' : 's'}</b>
            {campeonatos > 0 && <> e <b>{campeonatos} campeonato{campeonatos === 1 ? '' : 's'}</b></>} dele, com os gols, assistências e cartões desses jogos.
            Os jogadores continuam no app. Não dá para desfazer.
          </p>
          <label className="campo">
            Para confirmar, digite EXCLUIR
            <input id="confirma-excluir-time" autoCapitalize="characters" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
        </>
      ) : (
        <p className="small">O time não tem jogos nem campeonatos. Os jogadores do elenco continuam no app.</p>
      )}
      <Erro msg={erro} />
      <div className="grade-2">
        <button className="btn btn-primario" disabled={!confirmado || excluindo} onClick={excluir}>{excluindo ? 'Excluindo…' : 'Sim, excluir'}</button>
        <button className="btn btn-fantasma" onClick={() => { setAberto(false); setTexto(''); }}>Cancelar</button>
      </div>
    </section>
  );
}

type ListaColab = { colaboradores: { usuario_id: string; nome: string; entrou_em: string }[]; convites: { codigo: string; expira_em: string }[] };
const linkColab = (codigo: string) => `${location.origin}/colaborar/${codigo}`;

/** Colaboradores do técnico (até 6). O dono convida por link individual e remove quando quiser; o colaborador pode sair. */
function Colaboradores({ time, souDono, onMudou }: { time: Time; souDono: boolean; onMudou: () => void }) {
  const [lista, setLista] = useState<ListaColab | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [novo, setNovo] = useState<string | null>(null);
  const carregar = () => supabase.rpc('colaboradores_do_time', { p_time: time.id }).then(({ data, error }) => { if (error) setErro(mensagemDeErro(error)); else setLista(data as ListaColab); });
  useEffect(() => { carregar(); }, [time.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lista) return null;
  const usados = lista.colaboradores.length + lista.convites.length;
  const meuId = (u: string) => !souDono && lista.colaboradores.some((c) => c.usuario_id === u);

  async function convidar() {
    setOcupado(true); setErro(null);
    const { data, error } = await supabase.rpc('criar_convite_colaborador', { p_time: time.id });
    setOcupado(false);
    if (error) return setErro(mensagemDeErro(error));
    setNovo(data as string); carregar();
  }
  async function remover(u: string) {
    setOcupado(true); setErro(null);
    const { error } = await supabase.rpc('remover_colaborador', { p_time: time.id, p_usuario: u });
    setOcupado(false); setConfirmar(null);
    if (error) return setErro(mensagemDeErro(error));
    if (!souDono) return onMudou();
    carregar();
  }
  async function cancelar(codigo: string) {
    const { error } = await supabase.rpc('cancelar_convite_colaborador', { p_codigo: codigo });
    if (error) return setErro(mensagemDeErro(error));
    if (novo === codigo) setNovo(null);
    carregar();
  }
  const texto = (codigo: string) => `Oi! Quero sua ajuda no ${time.nome} pelo Craque da Vez: você vai poder lançar jogos, montar a escalação e cuidar do elenco. Toque para aceitar (vale por 7 dias, só para você): ${linkColab(codigo)}`;

  return (
    <section className="cartao pilha" style={{ gap: 10 }}>
      <div className="secao-titulo"><h2>Colaboradores</h2>{souDono && <span className="muted small">{usados} de 6</span>}</div>
      {souDono
        ? <p className="muted small" style={{ margin: 0 }}>Quem ajuda você: lança e edita jogos, monta escalação, cuida do elenco e dos campeonatos. <b style={{ color: 'var(--text)' }}>Não</b> exclui nada, não convida ninguém, não convoca e não vê diário, bem-estar, telefone e aniversário dos atletas.</p>
        : <p className="muted small" style={{ margin: 0 }}>Você ajuda neste time: lança e edita jogos, escalação, elenco e campeonatos. Excluir, convocar e o acompanhamento ficam com o técnico.</p>}
      {lista.colaboradores.map((c) => (
        <div key={c.usuario_id} className="linha" style={{ gap: 8 }}>
          <span className="cresce"><b>{c.nome}</b>{meuId(c.usuario_id) && <span className="muted small"> (você)</span>}<span className="muted small" style={{ display: 'block' }}>desde {new Date(c.entrou_em).toLocaleDateString('pt-BR')}</span></span>
          {(souDono || meuId(c.usuario_id)) && (confirmar === c.usuario_id ? (
            <span className="linha" style={{ gap: 6 }}>
              <button type="button" className="btn btn-primario btn-pequeno" disabled={ocupado} onClick={() => remover(c.usuario_id)}>{souDono ? 'Remover' : 'Sair'}</button>
              <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => setConfirmar(null)}>Cancelar</button>
            </span>
          ) : <button type="button" className="link small" onClick={() => setConfirmar(c.usuario_id)}>{souDono ? 'Remover' : 'Sair do time'}</button>)}
        </div>
      ))}
      {confirmar && <p className="muted small" style={{ margin: 0 }}>{souDono ? 'A pessoa perde o acesso ao time na hora. Os jogos que ela lançou continuam.' : 'Você perde o acesso ao time na hora. Para voltar, precisa de um convite novo.'}</p>}
      {souDono && lista.convites.map((c) => (
        <div key={c.codigo} className="linha" style={{ gap: 8 }}>
          <span className="cresce small">Convite pendente <span className="muted">· vence {new Date(c.expira_em).toLocaleDateString('pt-BR')}</span></span>
          <a className="link small" href={'https://wa.me/?text=' + encodeURIComponent(texto(c.codigo))} target="_blank" rel="noopener noreferrer">Reenviar</a>
          <button type="button" className="link small" onClick={() => cancelar(c.codigo)}>Cancelar</button>
        </div>
      ))}
      {souDono && novo && (
        <div className="cartao pilha" style={{ gap: 8, background: 'var(--surface-2)' }}>
          <b className="small">Convite criado. Mande só para a pessoa que vai ajudar:</b>
          <div className="grade-2">
            <a className="btn btn-primario btn-pequeno" href={'https://wa.me/?text=' + encodeURIComponent(texto(novo))} target="_blank" rel="noopener noreferrer"><Ic n="whatsapp" /> WhatsApp</a>
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => navigator.clipboard?.writeText(linkColab(novo)).then(() => alert('Link copiado.'))}>Copiar link</button>
          </div>
          <p className="muted small" style={{ margin: 0 }}>Vale por 7 dias e para uma pessoa só, maior de 18 anos, com conta no app.</p>
        </div>
      )}
      {souDono && (usados < 6
        ? <button type="button" className="btn btn-contorno" disabled={ocupado} onClick={convidar}>+ Convidar colaborador</button>
        : <p className="muted small" style={{ margin: 0 }}>Limite de 6 colaboradores (contando convites pendentes). Remova alguém ou cancele um convite para chamar outra pessoa.</p>)}
      <Erro msg={erro} />
    </section>
  );
}
