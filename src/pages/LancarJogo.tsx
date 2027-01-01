import { CampoAdversario } from '../components/CampoAdversario';
import { atualizarDados } from '../lib/dados';
import { Ic } from '../components/Icone';
import { Botao } from '../components/Botao';
import { BotaoSalvar, type EstadoSalvar } from '../components/BotaoSalvar';
import { vibrar } from '../lib/vibrar';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Contador, Erro, Escudo, EscolherImagem, Topo } from '../components/Comuns';
import { salvarEscudoAdversario, salvarEscudoTime } from '../lib/escudos';
import { EditorEscalacao } from '../components/Escalacao';
import { TimeRapido } from '../components/TimeRapido';
import { meuPlano } from '../lib/pro';
import { carregarGols, chaveDe, GolsDetalhados, salvarGols, type Autor, type MapaGols, type Opcao } from '../components/GolsDetalhados';
import { EscolherJogador, FaixaJogador } from '../components/JogadorAtivo';
import { useJogadorAtivo } from '../lib/ativo';
import { timesDoTecnico, useModo } from '../lib/modo';
import { EditorPenaltis, penaltisVazio, type DadosPenaltis } from '../components/Penaltis';
import { categoriaNatural, categoriasElegiveis, podeJogar, resultado, todasCategorias } from '../lib/categorias';
import { cuidoDoTime, escudoDoAdversario, podeEditar, tecnicoVisivel, useDados } from '../lib/dados';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { chamarDe, FASES, outroJogoDoConfronto, type Escalado, type Jogador, type Jogo } from '../lib/tipos';

interface Part {
  jogou: boolean;
  gols: number;
  assistencias: number;
  amarelos: number;
  vermelho: boolean;
  suspenso_proximo: boolean;
  titular: boolean;
  craque_do_jogo: boolean;
  observacao: string;
  goleiro: boolean;
  gols_sofridos: number | null;
  defesas: number;
  defesas_dificeis: number;
  penaltis_defendidos: number;
  relato_defesas: string;
}
const partVazia = (): Part => ({ jogou: true, gols: 0, assistencias: 0, amarelos: 0, vermelho: false, suspenso_proximo: false, titular: true, craque_do_jogo: false, observacao: '',
  goleiro: false, gols_sofridos: null, defesas: 0, defesas_dificeis: 0, penaltis_defendidos: 0, relato_defesas: '' });
/** Campos do goleiro: gravados depois que o jogo é salvo. */
const CAMPOS_GOLEIRO = ['goleiro', 'gols_sofridos', 'defesas', 'defesas_dificeis', 'penaltis_defendidos', 'relato_defesas'] as const;

function paraCampoData(data: Date) {
  const d = new Date(data);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}
const agoraLocal = () => paraCampoData(new Date());

type NomeBloco = 'jogo' | 'placar' | 'atleta' | 'escalacao' | 'resenha';

/** Bloco que abre e fecha. Fechado, mostra só o resumo; o conteúdo continua montado (nada se perde). */
function Bloco({ id, titulo, resumo, aberto, onAlternar, children }: {
  id: string; titulo: string; resumo: ReactNode; aberto: boolean; onAlternar: () => void; children: ReactNode;
}) {
  return (
    <section className={'cartao lj-bloco' + (aberto ? ' aberto' : '')} id={'bloco-' + id}>
      <Botao type="button" className="lj-bloco-topo" aria-expanded={aberto} aria-controls={'bloco-corpo-' + id} onClick={onAlternar}>
        <span className="cresce" style={{ minWidth: 0 }}>
          <b>{titulo}</b>
          {!aberto && <span className="muted small lj-bloco-resumo">{resumo}</span>}
        </span>
        <span className="seta" aria-hidden="true">{aberto ? '▾' : '›'}</span>
      </Botao>
      <div id={'bloco-corpo-' + id} className="pilha lj-bloco-corpo" hidden={!aberto}>{children}</div>
    </section>
  );
}

type Evento = { tipo: 'gol' | 'assist' | 'amarelo' | 'vermelho'; jogador: string } | { tipo: 'gol_time' | 'gol_adv' };

const NOME_TIPO = { campeonato: 'Campeonato', amistoso: 'Amistoso', treino: 'Treino', pelada: 'Pelada' } as const;
const ICONE_TIPO = { campeonato: 'trofeu', amistoso: 'usuarios', treino: 'apito', pelada: 'bola' } as const;

export function LancarJogo() {
  const nav = useNavigate();
  const { id: jogoId } = useParams();
  const d = useDados();
  const [resumo, setResumo] = useState('');
  const [escalacao, setEscalacao] = useState<Escalado[]>([]);
  const [pen, setPen] = useState<DadosPenaltis>(penaltisVazio());
  const [avisoAno, setAvisoAno] = useState<string | null>(null);
  // Jogo como estava salvo (edição): o que não mudar volta igual ao banco
  const [original, setOriginal] = useState<{ g: Jogo; dataHora: string; golsDet: string } | null>(null);
  const [abertos, setAbertos] = useState<Record<NomeBloco, boolean>>({ jogo: !jogoId, placar: true, atleta: true, escalacao: false, resenha: false });
  const alternar = (b: NomeBloco) => setAbertos((a) => ({ ...a, [b]: !a[b] }));
  const [trocarCat, setTrocarCat] = useState(false);
  // Lançar: time, categoria, tipo e local ficam numa linha de resumo até tocar em "Alterar"
  const [maisJogo, setMaisJogo] = useState(!!jogoId);
  const [carregouEdicao, setCarregouEdicao] = useState(false);
  const [enviandoEscudo, setEnviandoEscudo] = useState(false);
  const [timeId, setTimeId] = useState('');
  const [catsDoTime, setCatsDoTime] = useState<string[]>([]);
  const [categoria, setCategoria] = useState('');
  const [tipo, setTipo] = useState<'amistoso' | 'treino' | 'pelada' | 'campeonato'>('amistoso');
  const [menuTipo, setMenuTipo] = useState(false);
  const [campId, setCampId] = useState('');
  const [novoCamp, setNovoCamp] = useState<string | null>(null);
  const [fase, setFase] = useState('');
  const [confronto, setConfronto] = useState<'unico' | 'ida' | 'volta'>('unico');
  // Jogo de hoje: já aconteceu? (null = ainda não respondeu)
  const [jaTerminou, setJaTerminou] = useState<boolean | null>(null);
  const [dataHora, setDataHora] = useState(agoraLocal());
  const [adversario, setAdversario] = useState('');
  const [local, setLocal] = useState('');
  const [casaFora, setCasaFora] = useState<'casa' | 'fora' | ''>('');
  const [golsPro, setGolsPro] = useState(0);
  const [golsContra, setGolsContra] = useState(0);
  const [parts, setParts] = useState<Record<string, Part>>({});
  const [aoVivo, setAoVivo] = useState(false);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [golsDet, setGolsDet] = useState<MapaGols>({});
  // "Como saíram os gols?" é do Modo Pro (o banco também confere)
  const [contaPro, setContaPro] = useState(false);
  useEffect(() => { meuPlano().then((p) => setContaPro(p.plano === 'pro')).catch(() => {}); }, []);
  useEffect(() => {
    if (erro) document.querySelector('.erro')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [erro]);
  const [estado, setEstado] = useState<EstadoSalvar>('parado');
  const salvando = estado === 'salvando' || estado === 'salvo';
  // O que uma tentativa anterior já gravou: "Tentar de novo" continua dali, sem criar jogo ou campeonato repetido
  const jaGravou = useRef<{ jogo?: string; campeonato?: string; tentou?: boolean }>({});
  // Aviso curto ao tentar deixar o placar abaixo dos gols já marcados
  const [avisoGols, setAvisoGols] = useState<string | null>(null);

  const time = d.times.find((t) => t.id === timeId);
  const temporada = Number(dataHora.slice(0, 4)) || new Date().getFullYear();


  useEffect(() => {
    if (!timeId) return;
    supabase.from('time_categorias').select('categoria').eq('time_id', timeId)
      .then(({ data }) => setCatsDoTime((data ?? []).map((c) => c.categoria)));
    // Mantém o campeonato escolhido só se ele for deste time
    setCampId((c) => (d.campeonatos.some((x) => x.id === c && x.time_id === timeId) ? c : ''));
  }, [timeId, d.campeonatos]);

  // Modo edição: preenche a tela com o jogo salvo
  useEffect(() => {
    if (!jogoId || carregouEdicao || d.carregando) return;
    const g = d.jogos.find((x) => x.id === jogoId);
    if (!g) return;
    setTimeId(g.time_id);
    setCategoria(g.categoria);
    setTipo(g.tipo);
    setCampId(g.campeonato_id ?? '');
    setFase(g.fase ?? '');
    setConfronto(g.confronto ?? 'unico');
    // O horário já responde "esse jogo já aconteceu?" (dá para trocar na seção Jogo)
    const vaiAcontecer = new Date(g.data_hora).getTime() > Date.now();
    setJaTerminou(g.encerrado !== false || !vaiAcontecer);
    setDataHora(paraCampoData(new Date(g.data_hora)));
    setAdversario(g.adversario);
    setLocal(g.local ?? '');
    setCasaFora(g.casa_fora ?? '');
    setGolsPro(g.gols_pro);
    setGolsContra(g.gols_contra);
    setResumo(g.resumo ?? '');
    setEscalacao(g.escalacao ?? []);
    setPen({ penaltis: !!g.penaltis, penaltis_pro: g.penaltis_pro ?? null, penaltis_contra: g.penaltis_contra ?? null, cobrancas: g.cobrancas ?? [], goleiro_penaltis: g.goleiro_penaltis ?? '' });
    const novo: Record<string, Part> = {};
    const doJogo = d.participacoes.filter((x) => x.jogo_id === g.id);
    for (const v of d.vinculos.filter((v) => v.time_id === g.time_id)) {
      const x = doJogo.find((y) => y.jogador_id === v.jogador_id);
      novo[v.jogador_id] = x
        ? { jogou: true, gols: x.gols, assistencias: x.assistencias, amarelos: x.amarelos, vermelho: x.vermelho, suspenso_proximo: x.suspenso_proximo, titular: x.titular, craque_do_jogo: x.craque_do_jogo, observacao: x.observacao ?? '',
            goleiro: !!x.goleiro, gols_sofridos: x.gols_sofridos ?? null, defesas: x.defesas ?? 0, defesas_dificeis: x.defesas_dificeis ?? 0, penaltis_defendidos: x.penaltis_defendidos ?? 0, relato_defesas: x.relato_defesas ?? '' }
        : { ...partVazia(), jogou: false };
    }
    setParts(novo);
    setOriginal({ g, dataHora: paraCampoData(new Date(g.data_hora)), golsDet: '' });
    setCarregouEdicao(true);
    // Jogo que ainda vai acontecer: os campos já abrem prontos para editar (nos outros, o placar vem primeiro)
    if (vaiAcontecer) setAbertos((a) => ({ ...a, jogo: true }));
    carregarGols(g.id).then((m) => { setGolsDet(m); setOriginal((o) => o && { ...o, golsDet: JSON.stringify(m) }); });
  }, [jogoId, carregouEdicao, d.carregando, d.jogos, d.participacoes, d.vinculos]);

  // Jogador escolhido: times dele (e os que eu administro como técnico)
  const meusJogadores = d.jogadores.filter((j) => podeEditar(d, j.id));
  const [ativoId, setAtivo] = useJogadorAtivo(meusJogadores.map((j) => j.id));
  const ativo = meusJogadores.find((j) => j.id === ativoId);
  const [modo] = useModo(d);
  const tec = modo === 'tecnico';
  const timesDoAtleta = tec ? timesDoTecnico(d) : d.times.filter((t) =>
    (ativo && t.tipo !== 'tecnico' && d.vinculos.some((v) => v.jogador_id === ativo.id && v.time_id === t.id && v.status === 'ativo')) || tecnicoVisivel(d, t, ativo?.id));
  // Só os times em que o atleta jogava na data do jogo ("Começou em" / "Jogou até"): um jogo de 2025 mostra os times de 2025
  const diaJogo = dataHora.slice(0, 10);
  const foraDoPeriodo = (tid: string) => !tec && !!ativo && d.vinculos.some((v) => v.jogador_id === ativo.id && v.time_id === tid
    && ((!!v.fim && v.fim < diaJogo) || (!!v.inicio && v.inicio > diaJogo)));
  const timesDisponiveis = timesDoAtleta.filter((t) => !foraDoPeriodo(t.id));
  // Editando: só os times de quem jogou este jogo (como no Lançar), e sempre o time já salvo no jogo
  const timesEdicao = useMemo(() => {
    if (!jogoId) return [];
    const salvo = d.times.find((t) => t.id === d.jogos.find((g) => g.id === jogoId)?.time_id);
    const doJogo = d.participacoes.filter((p) => p.jogo_id === jogoId && podeEditar(d, p.jogador_id)).map((p) => p.jogador_id);
    const quem = doJogo.length ? doJogo : ativo ? [ativo.id] : [];
    const base = tec ? timesDoTecnico(d) : d.times.filter((t) => quem.some((jid) =>
      (t.tipo !== 'tecnico' && d.vinculos.some((v) => v.jogador_id === jid && v.time_id === t.id && v.status === 'ativo')) || tecnicoVisivel(d, t, jid)));
    return salvo && !base.some((t) => t.id === salvo.id) ? [salvo, ...base] : base;
  }, [jogoId, d, tec, ativo]);
  // Começa no time do último jogo lançado (ou no primeiro disponível)
  const ultimoJogo = useMemo(() => {
    const ids = new Set(timesDisponiveis.map((t) => t.id));
    return d.jogos.filter((g) => ids.has(g.time_id) && !g.substituido_por && new Date(g.data_hora).getTime() <= Date.now())
      .sort((a, b) => b.data_hora.localeCompare(a.data_hora))[0];
  }, [d.jogos, timesDisponiveis.map((t) => t.id).join()]);
  useEffect(() => {
    if (!jogoId && timesDisponiveis.length && !timesDisponiveis.some((t) => t.id === timeId))
      setTimeId(ultimoJogo && timesDisponiveis.some((t) => t.id === ultimoJogo.time_id) ? ultimoJogo.time_id : timesDisponiveis[0].id);
  }, [d.times, timeId, ultimoJogo, diaJogo]);
  // Repete categoria e campeonato (se ainda em andamento) do último jogo deste time
  const [preenchido, setPreenchido] = useState('');
  useEffect(() => {
    if (jogoId || !timeId || preenchido === timeId) return;
    const u = d.jogos.filter((g) => g.time_id === timeId && !g.substituido_por).sort((a, b) => b.data_hora.localeCompare(a.data_hora))[0];
    setPreenchido(timeId);
    if (!u) return;
    if (u.categoria) setCategoria(u.categoria);
    const camp = d.campeonatos.find((c) => c.id === u.campeonato_id);
    if (camp && camp.situacao === 'andamento') { setTipo('campeonato'); setCampId(camp.id); }
    else if (u.tipo !== 'campeonato') setTipo(u.tipo);
  }, [timeId, d.jogos, d.campeonatos, jogoId, preenchido]);
  const elenco: Jogador[] = useMemo(() => {
    const ids = new Set(d.vinculos.filter((v) => v.time_id === timeId && v.status === 'ativo').map((v) => v.jogador_id));
    // Só os jogadores que eu posso lançar (família convidada só para ver fica de fora)
    // No time do técnico, ele lança todo o elenco; nos outros, só o jogador escolhido
    if (cuidoDoTime(d, time)) return d.jogadores.filter((j) => ids.has(j.id));
    // Editando: todos que jogaram este jogo e que eu posso lançar (irmãos inclusive), mesmo que tenham saído do time
    const doJogo = new Set(jogoId ? d.participacoes.filter((x) => x.jogo_id === jogoId && podeEditar(d, x.jogador_id)).map((x) => x.jogador_id) : []);
    return d.jogadores.filter((j) => doJogo.has(j.id) || (ids.has(j.id) && j.id === ativo?.id));
  }, [d, timeId, time, jogoId, ativo]);
  const jogouNoSalvo = (id: string) => !!jogoId && d.participacoes.some((x) => x.jogo_id === jogoId && x.jogador_id === id);

  // Categorias oferecidas: as do time do técnico, ou as que o elenco pode jogar
  const categorias = useMemo(() => {
    const salva = original?.g.categoria;
    const base = catsDoTime.length ? catsDoTime
      : todasCategorias().filter((c) => new Set(elenco.flatMap((j) => categoriasElegiveis(j.data_nascimento, temporada))).has(c));
    // Editando: a categoria salva no jogo continua na lista (nunca é apagada sozinha)
    return salva && !base.includes(salva) ? [salva, ...base] : base;
  }, [catsDoTime, elenco, temporada, original]);

  // A categoria é escolhida por quem lança (o app não escolhe sozinho).
  // Se o ano ou o time mudar e a escolhida deixar de valer, ela é desmarcada.
  useEffect(() => {
    if (categoria && categorias.length && !categorias.includes(categoria) && (!jogoId || carregouEdicao)) setCategoria('');
  }, [categorias, categoria, jogoId, carregouEdicao]);

  // Lançar: a categoria já vem preenchida (a natural do atleta, se o time tiver; senão a primeira da lista)
  useEffect(() => {
    if (jogoId || categoria || !categorias.length) return;
    const nat = ativo ? categoriaNatural(ativo.data_nascimento, temporada) : '';
    setCategoria(categorias.includes(nat) ? nat : categorias[0]);
  }, [jogoId, categoria, categorias, ativo, temporada]);

  // Na escalação só aparecem os elegíveis para a categoria do jogo (e quem já está salvo no jogo)
  const elegiveis = elenco.filter((j) => podeJogar(j.data_nascimento, categoria, temporada) || jogouNoSalvo(j.id));
  // Modo técnico: súmula completa (todos do elenco, com e sem conta no app)
  const souTecnico = cuidoDoTime(d, time);
  const nomesComConta = elegiveis.flatMap((j) => [j.apelido, j.nome, j.nome.split(' ')[0]].filter(Boolean).map((n) => n!.trim().toLowerCase()));
  const ehComConta = (nome: string) => nomesComConta.includes(nome.trim().toLowerCase());
  const golsSemConta = (lista: Escalado[]) => lista.filter((e) => e.nome.trim() && (souTecnico || !ehComConta(e.nome))).reduce((s, e) => s + (e.gols ?? 0), 0);
  const golsComConta = () => (souTecnico ? 0 : elegiveis.reduce((s, j) => s + (p(j.id).jogou ? p(j.id).gols : 0), 0));
  // Titular: uma informação só. A linha do atleta na escalação e o "Titular/Reserva" dele andam juntos.
  const nomesDe = (j: Jogador) => [j.apelido, j.nome, j.nome.split(' ')[0]].filter(Boolean).map((n) => n!.trim().toLowerCase());
  const linhaDoAtleta = (lista: Escalado[], j: Jogador) => lista.findIndex((e) => e.nome.trim() && nomesDe(j).includes(e.nome.trim().toLowerCase()));
  function alternarTitular(j: Jogador) {
    const vira = !p(j.id).titular;
    setP(j.id, { titular: vira });
    setEscalacao((l) => { const i = linhaDoAtleta(l, j); return i < 0 ? l : l.map((e, k) => (k === i ? { ...e, titular: vira } : e)); });
  }
  function mudarEscalacao(lista: Escalado[]) {
    if (!souTecnico) for (const j of elegiveis) {
      const i = linhaDoAtleta(lista, j), antes = linhaDoAtleta(escalacao, j);
      if (i >= 0 && (antes < 0 || escalacao[antes].titular !== lista[i].titular) && lista[i].titular !== p(j.id).titular) setP(j.id, { titular: lista[i].titular });
    }
    setEscalacao(lista);
    const total = golsSemConta(lista) + golsComConta();
    if (total > golsPro) setGolsPro(total);
  }
  // Craque da partida: só um (com conta no app ou da súmula)
  function marcarCraque(id: string) {
    const vira = !p(id).craque_do_jogo;
    setParts((ps) => {
      const novo: typeof ps = {};
      for (const j of elegiveis) novo[j.id] = { ...(ps[j.id] ?? padrao(j.id)), craque_do_jogo: j.id === id ? vira : false };
      return { ...ps, ...novo };
    });
    if (vira) setEscalacao((l) => l.map((e) => ({ ...e, craque: false })));
  }
  const campsDoTime = d.campeonatos.filter((c) => c.time_id === timeId);
  const padrao = (id: string): Part => ({ ...partVazia(), goleiro: d.jogadores.find((j) => j.id === id)?.funcao === 'goleiro' });
  const p = (id: string) => parts[id] ?? padrao(id);
  // Autores de gol para "Como saíram os gols?"
  const acharElegivel = (nome: string) => {
    const n = nome.trim().toLowerCase();
    return elegiveis.find((j) => [j.apelido, j.nome, j.nome.split(' ')[0]].some((x) => x && x.trim().toLowerCase() === n));
  };
  const autoresGols: Autor[] = souTecnico
    ? escalacao.filter((e) => e.nome.trim() && (e.gols ?? 0) > 0).map((e) => {
        const j = acharElegivel(e.nome);
        return { chave: chaveDe(j?.id ?? null, e.nome), nome: e.nome.trim(), jogador_id: j?.id ?? null, gols: e.gols ?? 0 };
      })
    : elegiveis.filter((j) => parts[j.id]?.jogou && (parts[j.id]?.gols ?? 0) > 0).map((j) => ({ chave: j.id, nome: chamarDe(j), jogador_id: j.id, gols: parts[j.id].gols }));
  const opcoesAssist: Opcao[] = [
    ...(souTecnico ? [] : elegiveis.filter((j) => parts[j.id]?.jogou).map((j) => ({ valor: 'j:' + j.id, nome: chamarDe(j) }))),
    ...escalacao.filter((e) => e.nome.trim()).map((e) => {
      const j = souTecnico ? acharElegivel(e.nome) : undefined;
      return j ? { valor: 'j:' + j.id, nome: e.nome.trim() } : { valor: 'n:' + e.nome.trim().toLowerCase(), nome: e.nome.trim() };
    }).filter((o) => souTecnico || !ehComConta(o.nome)),
  ].filter((o, i, a) => a.findIndex((x) => x.valor === o.valor) === i);

  const setP = (id: string, mud: Partial<Part>) => setParts((ps) => ({ ...ps, [id]: { ...(ps[id] ?? padrao(id)), ...mud } }));

  // Modo ao vivo: placar e números saem dos eventos
  function registrar(ev: Evento) {
    setEventos((es) => [...es, ev]);
    if (ev.tipo === 'gol_adv') setGolsContra((g) => g + 1);
    else if (ev.tipo === 'gol_time') setGolsPro((g) => g + 1);
    else if (ev.tipo === 'gol') { setGolsPro((g) => g + 1); setP(ev.jogador, { gols: p(ev.jogador).gols + 1, jogou: true }); }
    else if (ev.tipo === 'assist') setP(ev.jogador, { assistencias: p(ev.jogador).assistencias + 1, jogou: true });
    else if (ev.tipo === 'amarelo') setP(ev.jogador, { amarelos: Math.min(2, p(ev.jogador).amarelos + 1) });
    else if (ev.tipo === 'vermelho') setP(ev.jogador, { vermelho: true, suspenso_proximo: true });
  }
  function desfazer() {
    const ev = eventos[eventos.length - 1];
    if (!ev) return;
    setEventos((es) => es.slice(0, -1));
    if (ev.tipo === 'gol_adv') setGolsContra((g) => g - 1);
    else if (ev.tipo === 'gol_time') setGolsPro((g) => g - 1);
    else if (ev.tipo === 'gol') { setGolsPro((g) => g - 1); setP(ev.jogador, { gols: p(ev.jogador).gols - 1 }); }
    else if (ev.tipo === 'assist') setP(ev.jogador, { assistencias: p(ev.jogador).assistencias - 1 });
    else if (ev.tipo === 'amarelo') setP(ev.jogador, { amarelos: p(ev.jogador).amarelos - 1 });
    else if (ev.tipo === 'vermelho') setP(ev.jogador, { vermelho: false, suspenso_proximo: false });
  }

  // Futuro, hoje ou passado (pela data do jogo)
  const diaHoje = agoraLocal().slice(0, 10);
  const amanha = paraCampoData(new Date(Date.now() + 864e5)).slice(0, 10);
  const momento = diaJogo > diaHoje ? 'futuro' : diaJogo < diaHoje ? 'passado' : 'hoje';
  const comResultado = momento === 'passado' || (momento === 'hoje' && jaTerminou === true);
  const agendar = momento === 'futuro' || (momento === 'hoje' && jaTerminou === false);
  // Mata-mata: jogo único, ida ou volta. A disputa de pênaltis vale no empate do jogo único ou do agregado.
  const mataMata = tipo === 'campeonato' && ['oitavas', 'quartas', 'semifinal', 'terceiro', 'final'].includes(fase);
  const formato = mataMata ? confronto : 'unico';
  const jogoIda = formato === 'volta'
    ? outroJogoDoConfronto({ id: jogoId ?? '', time_id: timeId, campeonato_id: campId || null, fase, adversario, confronto: 'volta' }, d.jogos)
    : undefined;
  const agg = jogoIda ? { pro: jogoIda.gols_pro + golsPro, contra: jogoIda.gols_contra + golsContra } : null;
  const podePenaltis = formato === 'ida' ? false : agg ? agg.pro === agg.contra : golsPro === golsContra;

  function validar(): [string, NomeBloco] | null {
    if (!time) return ['Escolha o time.', 'jogo'];
    if (!jogoId && !timesDisponiveis.some((t) => t.id === timeId)) return ['Nessa data o atleta não estava em nenhum dos times dele. Confira a data do jogo ou o período no time (tela Times).', 'jogo'];
    if (!categoria) return ['Escolha a categoria.', 'jogo'];
    if (!adversario.trim()) return ['Informe o adversário.', 'jogo'];
    if (tipo === 'campeonato' && !campId && !novoCamp?.trim()) return ['Escolha o campeonato ou crie um novo.', 'jogo'];
    const golsDosMeus = golsComConta() + golsSemConta(escalacao);
    // Mata-mata não termina empatado: precisa da disputa de pênaltis com vencedor
    if (momento === 'hoje' && jaTerminou === null) return ['Conte se o jogo já aconteceu ou ainda vai acontecer.', 'jogo'];
    if (!comResultado) return null;
    if (mataMata && podePenaltis && formato !== 'ida'
        && !(pen.penaltis && pen.penaltis_pro != null && pen.penaltis_contra != null && pen.penaltis_pro !== pen.penaltis_contra))
      return ['Jogo de mata-mata empatado: toque em "Foi para os pênaltis" e coloque o placar da disputa.', 'placar'];
    if (golsDosMeus > golsPro) return [`O placar tem ${golsPro} gol${golsPro === 1 ? '' : 's'}, mas você marcou ${golsDosMeus}. Ajuste um dos dois.`, souTecnico ? 'escalacao' : 'atleta'];
    return null;
  }

  async function salvar() {
    const v = validar();
    if (v) { setAbertos((a) => ({ ...a, [v[1]]: true })); if (v[1] === 'jogo' && v[0] !== 'Informe o adversário.') setMaisJogo(true); setEstado('parado'); vibrar('erro'); return setErro(v[0]); }
    if (salvando) return;
    vibrar('toque');
    setEstado('salvando');
    setErro(null);
    try {
      let campeonato_id = tipo === 'campeonato' ? campId || (jaGravou.current.campeonato ?? '') : '';
      if (tipo === 'campeonato' && !campeonato_id && novoCamp) {
        const r = await supabase.from('campeonatos').insert({ time_id: timeId, nome: novoCamp.trim(), temporada, categoria }).select('id').single();
        if (r.error) throw r.error;
        campeonato_id = r.data.id;
        jaGravou.current.campeonato = r.data.id;
      }
      const o = original?.g;
      const igual = !!o && tipo === o.tipo && (campeonato_id || null) === (o.tipo === 'campeonato' ? o.campeonato_id : null);
      const jogo = {
        resumo: o && resumo === (o.resumo ?? '') ? o.resumo ?? '' : resumo.trim(),
        time_id: timeId, categoria,
        data_hora: o && dataHora === original!.dataHora ? o.data_hora : new Date(dataHora).toISOString(),
        adversario: o && adversario === o.adversario ? o.adversario : adversario.trim().replace(/\s+/g, ' '), tipo,
        campeonato_id: igual ? o!.campeonato_id ?? '' : campeonato_id,
        fase: igual && fase === (o!.fase ?? '') ? o!.fase ?? '' : tipo === 'campeonato' ? fase : '', local, casa_fora: casaFora,
        gols_pro: agendar ? 0 : golsPro, gols_contra: agendar ? 0 : golsContra, ao_vivo: aoVivo,
      };
      // No time do técnico, quem manda é a súmula (o banco lança os números de cada atleta pelo nome)
      const participacoes = (souTecnico ? [] : elegiveis).filter((j) => p(j.id).jogou).map((j) => {
        const { jogou: _jogou, goleiro: _g, gols_sofridos: _gs, defesas: _d, defesas_dificeis: _dd, penaltis_defendidos: _pd, relato_defesas: _r, ...resto } = p(j.id);
        return { jogador_id: j.id, ...resto, ...(agendar ? { gols: 0, assistencias: 0, amarelos: 0, vermelho: false, suspenso_proximo: false, craque_do_jogo: false } : {}) };
      });
      let idSalvo: string;
      // A internet pode cair depois de o banco gravar e antes de a resposta chegar: confere antes de criar outro
      if (!jogoId && jaGravou.current.tentou && !jaGravou.current.jogo) {
        const { data: achados, error } = await supabase.from('jogos').select('id')
          .match({ time_id: timeId, data_hora: jogo.data_hora, adversario: jogo.adversario, lancado_por: d.meuId });
        if (error) throw error;
        jaGravou.current.jogo = (achados ?? []).map((x) => x.id as string).find((x) => !d.jogos.some((g) => g.id === x));
      }
      const idExistente = jogoId ?? jaGravou.current.jogo;
      if (idExistente) {
        const { error } = await supabase.rpc('editar_jogo', { p_jogo_id: idExistente, p_jogo: jogo, p_participacoes: participacoes });
        if (error) throw /editar_jogo/.test(error.message) ? new Error('Falta rodar o SQL novo no Supabase para liberar a edição de jogos.') : error;
        idSalvo = idExistente;
      } else {
        jaGravou.current.tentou = true;
        const { data: novoId, error } = await supabase.rpc('lancar_jogo', { p_jogo: jogo, p_participacoes: participacoes });
        if (error) throw error;
        idSalvo = novoId as string;
        jaGravou.current.jogo = idSalvo;
        if (resumo.trim()) {
          const { error: errResumo } = await supabase.from('jogos').update({ resumo: resumo.trim() }).eq('id', idSalvo);
          if (errResumo) throw errResumo;
        }
      }
      // Números do goleiro
      for (const j of (souTecnico ? [] : elegiveis).filter((x) => p(x.id).jogou && (p(x.id).goleiro || jogoId))) {
        const x = p(j.id);
        const dados: Record<string, unknown> = {};
        for (const c of CAMPOS_GOLEIRO) dados[c] = x[c];
        const salvo = jogoId ? d.participacoes.find((y) => y.jogo_id === jogoId && y.jogador_id === j.id) : undefined;
        if (x.goleiro && x.gols_sofridos == null && !salvo?.goleiro) dados.gols_sofridos = golsContra;
        dados.relato_defesas = salvo && x.relato_defesas === (salvo.relato_defesas ?? '') ? salvo.relato_defesas ?? null : x.relato_defesas.trim() || null;
        const { error: errGol } = await supabase.from('jogo_participacoes').update(dados).match({ jogo_id: idSalvo, jogador_id: j.id });
        if (errGol) throw errGol;
      }
      await salvarEscalacao(idSalvo);
      const confrontoNovo = original && fase === (original.g.fase ?? '') && confronto === (original.g.confronto ?? 'unico') ? original.g.confronto ?? null : mataMata ? confronto : null;
      if (!original || confrontoNovo !== (original.g.confronto ?? null)) {
        const { error: errConf } = await supabase.from('jogos').update({ confronto: confrontoNovo }).eq('id', idSalvo);
        if (errConf) console.warn('confronto', errConf);
      }
      // Como saíram os gols (opcional): uma falha aqui não desfaz o jogo já salvo. Sem mudança, não regrava.
      if (contaPro && comResultado && !(original && JSON.stringify(golsDet) === original.golsDet)) await salvarGols(idSalvo, autoresGols, golsDet, opcoesAssist, souTecnico ? { tudo: true } : { jogadores: elegiveis.map((j) => j.id) })
        .catch((e) => console.warn('detalhes dos gols', e));
      // Salvou depois do horário do jogo: é o resultado final (sai de "Em andamento")
      if (!aoVivo && comResultado && original?.g.encerrado !== true) {
        const { error: errFim } = await supabase.from('jogos').update({ encerrado: true }).eq('id', idSalvo);
        if (errFim) throw errFim;
      }
      // Só aqui o banco confirmou tudo
      setEstado('salvo');
      vibrar('sucesso');
      await Promise.all([atualizarDados(), new Promise((ok) => setTimeout(ok, 900))]);
      nav(`/jogo/${idSalvo}${jogoId ? '' : '?novo=1'}`, { replace: true });
    } catch (e) {
      vibrar('erro');
      setErro(mensagemDeErro(e));
      setEstado('falhou');
    }
  }

  // Escalação: grava no jogo e guarda os nomes novos no elenco do time
  async function salvarEscalacao(id: string) {
    // Pênaltis só valem com empate no tempo normal
    const temPen = pen.penaltis && podePenaltis && comResultado;
    const o = original?.g;
    const novoPen = {
      penaltis: temPen,
      penaltis_pro: temPen ? pen.penaltis_pro : null,
      penaltis_contra: temPen ? pen.penaltis_contra : null,
      cobrancas: temPen ? pen.cobrancas.map((c) => ({ ...c, nome: c.nome.trim() })) : [],
      goleiro_penaltis: temPen ? pen.goleiro_penaltis.trim() || null : null,
    };
    const penIgual = !!o && novoPen.penaltis === !!o.penaltis && novoPen.penaltis_pro === (o.penaltis_pro ?? null) && novoPen.penaltis_contra === (o.penaltis_contra ?? null)
      && JSON.stringify(novoPen.cobrancas) === JSON.stringify(o.cobrancas ?? []) && novoPen.goleiro_penaltis === (o.goleiro_penaltis?.trim() || null);
    if ((temPen || jogoId) && !penIgual) {
      const { error } = await supabase.from('jogos').update(novoPen).eq('id', id);
      if (error && temPen) throw /penaltis|cobrancas/.test(error.message) ? new Error('O jogo foi salvo, mas os pênaltis precisam do SQL novo no Supabase.') : error;
    }
    const lista = escalacao.filter((e) => e.nome.trim()).map((e) => ({ ...e, nome: e.nome.trim() }));
    if (!lista.length && !jogoId) return;
    // Sem mudança, grava de volta o que estava (o banco refaz a súmula do técnico a partir dela)
    const escIgual = !!o && JSON.stringify(lista) === JSON.stringify((o.escalacao ?? []).filter((e) => e.nome.trim()).map((e) => ({ ...e, nome: e.nome.trim() })));
    const { error } = await supabase.from('jogos').update({ escalacao: escIgual ? o!.escalacao : lista }).eq('id', id);
    if (error && lista.length) throw /escalacao/.test(error.message) ? new Error('O jogo foi salvo, mas a escalação precisa do SQL novo no Supabase (aplicar-escalacao.sql).') : error;
    if (escIgual) return;
    const conhecidos = new Set(d.colegas.filter((c) => c.time_id === timeId).map((c) => c.nome.trim().toLowerCase()));
    const novos = lista.filter((e) => !conhecidos.has(e.nome.toLowerCase()) && !ehComConta(e.nome));
    if (novos.length) await supabase.from('time_colegas').insert(novos.map((e) => ({ time_id: timeId, nome: e.nome, posicao: e.posicao, numero: e.numero ?? null })));
  }

  async function trocarEscudoAdversario(arq: File) {
    const nome = adversario.trim();
    if (!nome) return setErro('Digite o nome do adversário antes de escolher o escudo.');
    setEnviandoEscudo(true);
    setErro(null);
    try {
      await salvarEscudoAdversario(d.adversarios, d.meuId, nome, arq);
      await d.recarregar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviandoEscudo(false);
    }
  }

  if (d.carregando || (jogoId && !carregouEdicao)) return <main className="tela" aria-busy="true" />;
  if (!jogoId && !tec && !ativo && meusJogadores.length > 1)
    return (
      <main className="tela">
        <Topo titulo="Lançar jogo" voltar={false} />
        <EscolherJogador jogadores={meusJogadores} onEscolher={setAtivo} titulo="lançar o jogo" />
      </main>
    );
  // Atleta sem time: diz o time aqui mesmo, sem sair do Lançar
  if (!jogoId && !timesDoAtleta.length && !tec && ativo)
    return (
      <main className="tela">
        <Topo titulo="Lançar jogo" voltar={false} />
        <FaixaJogador jogador={ativo} jogadores={meusJogadores} onTrocar={setAtivo} />
        <TimeRapido jogador={ativo} onPronto={setTimeId} />
      </main>
    );
  if (!jogoId && !timesDoAtleta.length)
    return (
      <main className="tela">
        <Topo titulo="Lançar jogo" voltar={false} />
        <div className="vazio">
          <div className="bola"><Ic n="escudo" t={40} /></div>
          <h3>Primeiro, crie um time</h3>
          <p className="muted small">O jogo é lançado para um time. Crie o time e coloque o jogador nele.</p>
          <Link className="btn btn-primario" to="/times/novo">Criar time</Link>
        </div>
      </main>
    );

  // Empate com disputa de pênaltis: vale quem venceu nos pênaltis
  const r = golsPro === golsContra && pen.penaltis && pen.penaltis_pro != null && pen.penaltis_contra != null && pen.penaltis_pro !== pen.penaltis_contra
    ? (pen.penaltis_pro > pen.penaltis_contra ? 'V' : 'D') : resultado(golsPro, golsContra);
  const nomeTime = time?.nome ?? 'Time';

  if (aoVivo) {
    return (
      <main className="tela sem-menu">
        <Topo titulo="Ao vivo" voltar={false}>
          <span className="etiqueta" style={{ background: 'var(--accent)', borderColor: 'var(--accent)' }}>● AO VIVO</span>
        </Topo>
        <section className="cartao placar" aria-live="polite">
          <div><p className="muted small">{nomeTime}</p><div className="gols">{golsPro}</div></div>
          <div className="muted">×</div>
          <div><p className="muted small">{adversario}</p><div className="gols">{golsContra}</div></div>
        </section>
        {elegiveis.map((j) => {
          const primeiro = chamarDe(j);
          return (
            <section key={j.id} className="pilha">
              <Botao className="btn btn-primario ao-vivo-btn" onClick={() => registrar({ tipo: 'gol', jogador: j.id })}>
                <Ic n="bola" /> Gol do {primeiro} <span className="num">({p(j.id).gols})</span>
              </Botao>
              <div className="grade-2">
                <Botao className="btn btn-fantasma" onClick={() => registrar({ tipo: 'assist', jogador: j.id })}>Assistência ({p(j.id).assistencias})</Botao>
                <Botao className="btn btn-fantasma" onClick={() => registrar({ tipo: p(j.id).amarelos ? 'vermelho' : 'amarelo', jogador: j.id })} disabled={p(j.id).vermelho}>
                  <i className={'cartao-ico ' + (p(j.id).amarelos ? 'vm' : 'am')} /> Cartão {p(j.id).amarelos ? 'vermelho' : 'amarelo'}
                </Botao>
              </div>
            </section>
          );
        })}
        <div className="grade-2">
          <Botao className="btn btn-fantasma" onClick={() => registrar({ tipo: 'gol_time' })}>+ Gol do {nomeTime}</Botao>
          <Botao className="btn btn-fantasma" onClick={() => registrar({ tipo: 'gol_adv' })}>+ Gol do adversário</Botao>
        </div>
        <Botao className="link" onClick={desfazer} disabled={!eventos.length}>Desfazer último lance</Botao>
        <Erro msg={erro} />
        <Botao className="btn btn-contorno" onClick={() => setAoVivo(false)}>Encerrar e revisar</Botao>
      </main>
    );
  }


  // Resumos dos blocos fechados
  const camp = d.campeonatos.find((c) => c.id === campId);
  const nomeTipo = tipo === 'campeonato' ? `${camp?.nome ?? novoCamp ?? 'Campeonato'}${fase ? ` · ${FASES.find(([k]) => k === fase)?.[1]}` : ''}`
    : tipo === 'amistoso' ? 'Amistoso' : tipo === 'treino' ? 'Treino' : 'Pelada';
  const dataTxt = dataHora ? new Date(dataHora).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
  const penTxt = pen.penaltis && podePenaltis && pen.penaltis_pro != null && pen.penaltis_contra != null ? ` (${pen.penaltis_pro} × ${pen.penaltis_contra} pên.)` : '';
  const marcadores = elegiveis.filter((j) => p(j.id).jogou);
  const resumoAtleta = souTecnico ? 'Pela súmula, na escalação'
    : marcadores.map((j) => `${chamarDe(j)}: ${p(j.id).gols} gol${p(j.id).gols === 1 ? '' : 's'}, ${p(j.id).assistencias} assist.${p(j.id).craque_do_jogo ? ' ⭐' : ''}`).join(' · ') || 'Ninguém marcado';
  const nomesEsc = escalacao.filter((e) => e.nome.trim());
  const resumoEsc = nomesEsc.length ? `${nomesEsc.filter((e) => e.titular).length} titulares · ${nomesEsc.filter((e) => !e.titular).length} reservas` : 'Não preenchida';
  const podeEscudo = !!jogoId;
  const marcados = golsComConta() + golsSemConta(escalacao);

  return (
    <main className="tela lj-tela">
      <Topo titulo={jogoId ? 'Editar jogo' : 'Lançar jogo'} voltar={!!jogoId} />
      {!jogoId && !tec && ativo && <FaixaJogador jogador={ativo} jogadores={meusJogadores} onTrocar={setAtivo} />}

      <Bloco id="jogo" titulo="Jogo" aberto={abertos.jogo} onAlternar={() => alternar('jogo')}
        resumo={`${time?.nome ?? ''} × ${adversario || 'adversário?'} · ${dataTxt} · ${categoria || 'categoria?'} · ${nomeTipo}`}>
        <label className="campo">
          Adversário
          <CampoAdversario valor={adversario} onChange={setAdversario}
            comEscudo={[...d.catalogo, ...d.adversarios.filter((a) => a.escudo_url).map((a) => ({ nome: a.nome, escudo_url: a.escudo_url! }))]} />
        </label>
        {adversario.trim() && (
          <div className="linha">
            <Escudo nome={adversario} url={escudoDoAdversario(d, adversario)} tamanho={40} />
            <EscolherImagem id="escudo-adv" desativado={enviandoEscudo} onArquivo={trocarEscudoAdversario}>
              {enviandoEscudo ? 'Enviando…' : escudoDoAdversario(d, adversario) ? 'Trocar escudo do adversário' : '+ Escudo do adversário'}
            </EscolherImagem>
          </div>
        )}
        <label className="campo">
          Data e horário
          <input id="lj-data" type="datetime-local" value={dataHora} onChange={(e) => { setDataHora(e.target.value); setAvisoAno(null); }} />
          <span className="muted small">Temporada {temporada} (pela data do jogo)</span>
        </label>
        {avisoAno && <p className="aviso">{avisoAno}</p>}
        {momento === 'futuro' && <p className="muted small lj-momento"><Ic n="agenda" t={15} /> Jogo {diaJogo === amanha ? 'de amanhã' : 'marcado'}: vai para a <b>Agenda</b>.</p>}
        {momento === 'passado' && <p className="muted small lj-momento"><Ic n="check" t={15} /> Jogo que já aconteceu: lance o placar e os gols abaixo.</p>}
        <label className="campo">
          Local da partida (opcional)
          <input id="lj-local" list="lista-locais" autoComplete="off" placeholder="Ex.: Ginásio do Minas, Asa Sul" value={local} onChange={(e) => setLocal(e.target.value)} />
          <datalist id="lista-locais">
            {[...new Set(d.jogos.map((g) => g.local?.trim()).filter((x): x is string => !!x))].sort().map((n) => <option key={n} value={n} />)}
          </datalist>
        </label>
        {!maisJogo && (
          <div className="pilha" style={{ gap: 6 }}>
            <Botao type="button" className="chip lj-tipo" aria-expanded={menuTipo} onClick={() => setMenuTipo(!menuTipo)}>
              <Ic n={ICONE_TIPO[tipo]} t={16} /> {NOME_TIPO[tipo]} <span aria-hidden="true">▾</span>
            </Botao>
            {menuTipo && (
              <div className="chips" role="group" aria-label="Tipo do jogo">
                {(Object.keys(NOME_TIPO) as (keyof typeof NOME_TIPO)[]).map((k) => (
                  <Botao key={k} type="button" className="chip" aria-pressed={tipo === k} onClick={() => {
                    setTipo(k); setMenuTipo(false);
                    if (k === 'campeonato') { setMaisJogo(true); if (!campsDoTime.length && novoCamp === null) setNovoCamp(''); } // time sem campeonato: já abre o nome do novo
                  }}><Ic n={ICONE_TIPO[k]} t={16} /> {NOME_TIPO[k]}</Botao>
                ))}
              </div>
            )}
          </div>
        )}

        {momento === 'hoje' && (
          <div className="pilha" style={{ gap: 6 }} aria-label="O jogo já aconteceu?">
            <b>Esse jogo já aconteceu?</b>
            <div className="grade-2">
              <Botao type="button" className="chip lj-opcao" aria-pressed={jaTerminou === false} onClick={() => setJaTerminou(false)}><Ic n="relogio" /> Ainda vai acontecer</Botao>
              <Botao type="button" className="chip lj-opcao" aria-pressed={jaTerminou === true} onClick={() => setJaTerminou(true)}><Ic n="check" /> Já terminou</Botao>
            </div>
            {!jogoId && jaTerminou !== true && (
              <>
                <p className="muted small">Vai começar agora? Use o <b>● modo ao vivo</b> e marque os gols na hora.</p>
                <Botao type="button" className="btn btn-contorno ao-vivo-btn" onClick={() => { if (!adversario.trim()) return setErro('Informe o adversário para começar ao vivo.'); setErro(null); setAoVivo(true); }}>
                  ● Começar modo ao vivo
                </Botao>
              </>
            )}
          </div>
        )}

        {!maisJogo && time && categoria ? (
          <Botao type="button" className="cartao linha resumo-jogo lj-resumo" onClick={() => setMaisJogo(true)}>
            <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={36} />
            <span className="cresce" style={{ minWidth: 0 }}>
              <b>{time.nome}</b>
              <span className="muted small" style={{ display: 'block' }}>{categoria}{casaFora ? ` · ${casaFora === 'casa' ? 'em casa' : 'fora'}` : ''}</span>
            </span>
            <span className="link small">Alterar</span>
          </Botao>
        ) : <>
        <label className="campo">
          Nosso time
          <select id="lj-time" value={timeId} onChange={(e) => { setTimeId(e.target.value); setParts({}); }}>
            {(jogoId ? timesEdicao : timesDisponiveis).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        </label>
        {!jogoId && !timesDisponiveis.length && <p className="aviso small">Nessa data o atleta não estava em nenhum dos times dele. Confira a data do jogo ou o período em cada time (tela Times).</p>}

        <div className="pilha" style={{ gap: 6 }}>
          <span className="selo">Categoria</span>
          {categoria && !trocarCat ? (
            <div className="linha" style={{ gap: 10 }}>
              <span className="chip" aria-pressed="true">{categoria}</span>
              {categorias.length > 1 && <Botao type="button" className="link small" onClick={() => setTrocarCat(true)}>Alterar</Botao>}
            </div>
          ) : (
            <div className="chips">
              {categorias.map((c) => <Botao key={c} type="button" className="chip" aria-pressed={categoria === c} onClick={() => { setCategoria(c); setTrocarCat(false); }}>{c}</Botao>)}
            </div>
          )}
          {trocarCat && elenco.map((j) => {
            const nat = categoriaNatural(j.data_nascimento, temporada);
            return <p key={j.id} className="muted small" style={{ margin: 0 }}>Em {temporada}, {chamarDe(j)} é <b style={{ color: 'var(--text)' }}>{nat}</b>: pode jogar no {nat} ou acima, nunca abaixo.</p>;
          })}
          {!categorias.length && (
            <div className="aviso pilha">
              <b style={{ color: 'var(--text)' }}>Nenhum jogador seu está no elenco do {time?.nome}.</b>
              <span>Toque no jogador para colocá-lo neste time. Depois as categorias aparecem aqui.</span>
              <div className="chips">
                {d.jogadores.filter((j) => !d.vinculos.some((v) => v.jogador_id === j.id && v.time_id === timeId)).map((j) => (
                  <Botao key={j.id} type="button" className="chip" onClick={async () => {
                    const { error } = await supabase.from('jogador_times').insert({ jogador_id: j.id, time_id: timeId });
                    if (error) setErro(time?.tipo === 'tecnico' ? 'Para entrar no time de um técnico, use o código do time em Times → Entrar no time de um técnico.' : mensagemDeErro(error));
                    else d.recarregar();
                  }}>+ {chamarDe(j)}</Botao>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="pilha" style={{ gap: 6 }}>
          <span className="selo">Tipo</span>
          <div className="chips">
            {([['campeonato', 'Campeonato'], ['amistoso', 'Amistoso'], ['treino', 'Treino'], ['pelada', 'Pelada']] as const).map(([k, v]) => (
              <Botao key={k} type="button" className="chip" aria-pressed={tipo === k} onClick={() => { setTipo(k); if (k === 'campeonato' && !campsDoTime.length && novoCamp === null) setNovoCamp(''); }}>{v}</Botao>
            ))}
          </div>
        </div>

        {tipo === 'campeonato' && (
          <div className="pilha">
            {novoCamp === null ? (
              <>
                <select id="lj-camp" value={campId} aria-label="Campeonato" onChange={(e) => {
                  const id = e.target.value;
                  setCampId(id);
                  // Campeonato de outro ano: leva a data do jogo para aquele ano (as categorias se ajustam)
                  const c = campsDoTime.find((x) => x.id === id);
                  if (c && c.temporada !== temporada) {
                    setDataHora(`${c.temporada}${dataHora.slice(4)}`);
                    setAvisoAno(`Data do jogo ajustada para ${c.temporada}, a temporada do campeonato. Confira o dia e o horário.`);
                  } else setAvisoAno(null);
                }}>
                  <option value="">Escolha o campeonato</option>
                  {campsDoTime.map((c) => <option key={c.id} value={c.id}>{c.nome} {c.temporada}</option>)}
                </select>
                <Botao type="button" className="btn btn-fantasma btn-pequeno" onClick={() => { setNovoCamp(''); setCampId(''); }}>+ Novo campeonato</Botao>
              </>
            ) : (
              <>
                <input id="lj-novo-camp" placeholder="Nome do campeonato (ex.: Copa Brasília)" value={novoCamp} onChange={(e) => setNovoCamp(e.target.value)} aria-label="Nome do novo campeonato" />
                <p className="muted small">{campsDoTime.length ? '' : 'Este time ainda não tem campeonato. Digite o nome e ele é criado ao salvar o jogo. '}Temporada {temporada} · {categoria}</p>
                {campsDoTime.length > 0 && <Botao type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setNovoCamp(null)}>Escolher um existente</Botao>}
              </>
            )}
            <select id="lj-fase" value={fase} onChange={(e) => setFase(e.target.value)} aria-label="Fase">
              <option value="">Fase do campeonato (opcional)</option>
              {FASES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {mataMata && (
              <>
                <span className="selo">Formato do confronto</span>
                <div className="chips">
                  {([['unico', 'Jogo único'], ['ida', 'Jogo de ida'], ['volta', 'Jogo de volta']] as const).map(([k, v]) => (
                    <Botao key={k} type="button" className="chip" aria-pressed={confronto === k} onClick={() => setConfronto(k)}>{v}</Botao>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className="chips">
          <Botao type="button" className="chip" aria-pressed={casaFora === 'casa'} onClick={() => setCasaFora(casaFora === 'casa' ? '' : 'casa')}>Em casa</Botao>
          <Botao type="button" className="chip" aria-pressed={casaFora === 'fora'} onClick={() => setCasaFora(casaFora === 'fora' ? '' : 'fora')}>Fora</Botao>
        </div>
        </>}

        {podeEscudo && time && (
          <div className="pilha" style={{ gap: 8 }}>
            <span className="selo">Escudo do nosso time</span>
            <div className="linha">
              <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={40} />
              {time.dono_id === d.meuId ? (
                <EscolherImagem id="escudo-nosso" desativado={enviandoEscudo} onArquivo={async (arq) => {
                  setEnviandoEscudo(true); setErro(null);
                  try { await salvarEscudoTime(time.id, arq); await d.recarregar(); } catch (e) { setErro(mensagemDeErro(e)); } finally { setEnviandoEscudo(false); }
                }}>{enviandoEscudo ? 'Enviando…' : time.escudo_url ? 'Trocar escudo do nosso time' : '+ Escudo do nosso time'}</EscolherImagem>
              ) : <span className="muted small">Escudo cadastrado pelo técnico</span>}
            </div>
          </div>
        )}
      </Bloco>

      {!jogoId && agendar && momento === 'futuro' && (
        <p className="aviso">📅 O jogo vai para a <b>Agenda</b>. Depois da partida, toque em <b>“Registrar resultado”</b> para lançar o placar e os gols.</p>
      )}

      {comResultado && <>
        <Bloco id="placar" titulo="Placar" aberto={abertos.placar} onAlternar={() => alternar('placar')}
          resumo={`${golsPro} × ${golsContra}${penTxt} · ${r === 'V' ? 'Vitória' : r === 'E' ? 'Empate' : 'Derrota'}`}>
          <div className="placar placar-dash" aria-label="Placar">
            <div>
              {time && <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={44} />}
              <p className="muted small">{nomeTime}</p>
              <Contador valor={golsPro} onChange={setGolsPro} rotulo={`gols do ${nomeTime}`} onBloqueio={setAvisoGols}
                bloqueio={(n) => (n < golsPro && n < marcados ? `Já ${marcados === 1 ? 'há 1 gol marcado' : `há ${marcados} gols marcados`}. Diminua primeiro os gols do atleta.` : null)} />
            </div>
            <span className={'res res-' + r} aria-label={r === 'V' ? 'Vitória' : r === 'E' ? 'Empate' : 'Derrota'}>{r}</span>
            <div>
              <Escudo nome={adversario || 'Adversário'} url={escudoDoAdversario(d, adversario)} tamanho={44} />
              <p className="muted small">{adversario || 'Adversário'}</p>
              <Contador valor={golsContra} onChange={setGolsContra} rotulo="gols do adversário" />
            </div>
          </div>
          {avisoGols && <p className="aviso-gols" role="alert">{avisoGols}</p>}
          {formato === 'volta' && (
            <p className="aviso" style={{ textAlign: 'center' }}>
              {agg ? <>Agregado: <b style={{ color: 'var(--text)' }}>{nomeTime} {agg.pro} × {agg.contra} {adversario}</b> (ida {jogoIda!.gols_pro} × {jogoIda!.gols_contra})</>
                : 'O agregado aparece quando o jogo de ida estiver lançado.'}
            </p>
          )}
          <div className="lj-kpis" aria-label="Resumo do resultado">
            <div><b>{golsPro}</b><span>Gols</span></div>
            <div className={marcados === golsPro ? 'ok' : ''}><b>{marcados}/{golsPro}{marcados === golsPro && golsPro > 0 ? ' ✓' : ''}</b><span>Marcados</span></div>
            <div><b>{(souTecnico ? 0 : elegiveis.reduce((t, j) => t + (p(j.id).jogou ? p(j.id).assistencias : 0), 0)) + escalacao.filter((e) => e.nome.trim() && (souTecnico || !ehComConta(e.nome))).reduce((t, e) => t + (e.assistencias ?? 0), 0)}</b><span>Assist.</span></div>
          </div>
          {time && !podePenaltis && tipo === 'campeonato' && formato === 'unico' && (
            <p className="muted small" style={{ textAlign: 'center' }}>Foi para os pênaltis? Coloque o placar do <b>tempo normal</b> (empatado) e o quadro da disputa aparece aqui.</p>
          )}
          {time && podePenaltis && (
            <EditorPenaltis valor={pen} onChange={setPen} nomeTime={time.nome} adversario={adversario.trim()}
              batedores={[
                ...elegiveis.map((j) => ({ nome: chamarDe(j), jogador_id: j.id })),
                ...escalacao.filter((e) => e.nome.trim()).map((e) => ({ nome: e.nome.trim() })),
              ].filter((b, i, a) => a.findIndex((x) => x.nome.toLowerCase() === b.nome.toLowerCase()) === i)}
              goleiroSugerido={escalacao.find((e) => e.titular && e.posicao === 'Goleiro' && e.nome.trim())?.nome.trim()} />
          )}
        </Bloco>

        <Bloco id="atleta" titulo={elegiveis.length > 1 ? 'Meus atletas' : 'Meu atleta'} aberto={abertos.atleta} onAlternar={() => alternar('atleta')} resumo={resumoAtleta}>
          {!categoria && <p className="aviso">Escolha a <b>categoria</b> no bloco Jogo para marcar os gols.</p>}
          {categoria && elegiveis.length === 0 && <p className="muted small">Nenhum jogador seu neste time pode jogar no {categoria}.</p>}
          {elenco.filter((j) => !elegiveis.includes(j)).map((j) => (
            <p key={j.id} className="muted small">{j.nome} não aparece: é {categoriaNatural(j.data_nascimento, temporada)} e não pode jogar abaixo.</p>
          ))}
          {souTecnico && <p className="muted small">Marque tudo na <b>súmula</b>, no bloco Escalação: o app reconhece cada atleta pelo nome ou apelido e lança os números no desempenho dele.</p>}
          {!souTecnico && elegiveis.map((j) => {
            const x = p(j.id);
            return (
              <div key={j.id} className="pilha lj-atleta">
                <label className="toggle">
                  <b>{chamarDe(j)}</b>
                  <input type="checkbox" id={`lj-jogou-${j.id}`} checked={x.jogou} onChange={(e) => setP(j.id, { jogou: e.target.checked })} aria-label={`${j.nome} jogou`} />
                </label>
                {x.jogou && (
                  <>
                    <div className="linha"><span className="cresce">Gols</span><Contador valor={x.gols} onChange={(n) => { setP(j.id, { gols: n }); setAvisoGols(null); const total = marcados - x.gols + n; if (total > golsPro) setGolsPro(total); }} rotulo={`gols de ${j.nome}`} /></div>
                    <div className="linha"><span className="cresce">Assistências</span><Contador valor={x.assistencias} onChange={(n) => setP(j.id, { assistencias: n })} rotulo={`assistências de ${j.nome}`} /></div>
                    <div className="linha"><span className="cresce"><i className="cartao-ico am" /> Amarelos</span><Contador valor={x.amarelos} max={2} onChange={(n) => setP(j.id, { amarelos: n, ...(n === 0 && !x.vermelho ? { suspenso_proximo: false } : {}) })} rotulo={`amarelos de ${j.nome}`} /></div>
                    <div className="chips">
                      <Botao type="button" className="chip" aria-pressed={x.craque_do_jogo} onClick={() => marcarCraque(j.id)}><Ic n="estrela" t={14} /> Craque do jogo</Botao>
                      <Botao type="button" className="chip" aria-pressed={x.titular} onClick={() => alternarTitular(j)}>{x.titular ? 'Titular' : 'Reserva'}</Botao>
                      <Botao type="button" className="chip" aria-pressed={x.vermelho} onClick={() => setP(j.id, { vermelho: !x.vermelho, suspenso_proximo: !x.vermelho })}>
                        <i className="cartao-ico vm" /> Vermelho
                      </Botao>
                      {(x.vermelho || x.amarelos > 0) && (
                        <Botao type="button" className="chip" aria-pressed={x.suspenso_proximo} onClick={() => setP(j.id, { suspenso_proximo: !x.suspenso_proximo })}>Suspenso no próximo</Botao>
                      )}
                    </div>
                    <label className="toggle" style={{ minHeight: 40 }}>
                      <span>Jogou no gol</span>
                      <input type="checkbox" id={`lj-gol-${j.id}`} checked={x.goleiro} onChange={(e) => setP(j.id, { goleiro: e.target.checked })} />
                    </label>
                    {x.goleiro && (
                      <div className="quadro-goleiro pilha">
                        <div className="linha"><span className="cresce">Gols sofridos</span><Contador valor={x.gols_sofridos ?? golsContra} onChange={(n) => setP(j.id, { gols_sofridos: n })} rotulo={`gols sofridos por ${j.nome}`} /></div>
                        <div className="linha"><span className="cresce">Defesas</span><Contador valor={x.defesas} onChange={(n) => setP(j.id, { defesas: n })} rotulo={`defesas de ${j.nome}`} /></div>
                        <div className="linha"><span className="cresce">Defesas difíceis</span><Contador valor={x.defesas_dificeis} onChange={(n) => setP(j.id, { defesas_dificeis: n })} rotulo={`defesas difíceis de ${j.nome}`} /></div>
                        <div className="linha"><span className="cresce">Pênaltis defendidos (no jogo)</span><Contador valor={x.penaltis_defendidos} onChange={(n) => setP(j.id, { penaltis_defendidos: n })} rotulo={`pênaltis defendidos por ${j.nome}`} /></div>
                        <textarea id={`lj-relato-${j.id}`} rows={2} placeholder="Conte as defesas difíceis (opcional)" value={x.relato_defesas} onChange={(e) => setP(j.id, { relato_defesas: e.target.value })} aria-label="Relato das defesas" />
                      </div>
                    )}
                    <input id={`lj-obs-${j.id}`} placeholder="Observação (opcional)" value={x.observacao} onChange={(e) => setP(j.id, { observacao: e.target.value })} aria-label={`Observação sobre ${j.nome}`} />
                  </>
                )}
              </div>
            );
          })}
          {contaPro && <GolsDetalhados autores={autoresGols} opcoes={opcoesAssist} valor={golsDet} onChange={setGolsDet} />}
        </Bloco>

        {time && (
          <Bloco id="escalacao" titulo={souTecnico ? 'Escalação e súmula' : 'Escalação'} aberto={abertos.escalacao || (souTecnico && !jogoId)} onAlternar={() => alternar('escalacao')} resumo={resumoEsc}>
            <EditorEscalacao modalidade={time.modalidade} valor={escalacao} onChange={mudarEscalacao}
              colegas={souTecnico
                ? [...elegiveis.filter((j) => !d.colegas.some((c) => c.time_id === timeId && c.nome.trim().toLowerCase() === chamarDe(j).toLowerCase()))
                    .map((j) => ({ id: 'atleta-' + j.id, time_id: timeId, nome: chamarDe(j), posicao: d.vinculos.find((v) => v.jogador_id === j.id && v.time_id === timeId)?.posicao ?? null, numero: d.vinculos.find((v) => v.jogador_id === j.id && v.time_id === timeId)?.numero_camisa ?? null })),
                   ...d.colegas.filter((c) => c.time_id === timeId)]
                : d.colegas.filter((c) => c.time_id === timeId)}
              sumula={souTecnico} comConta={souTecnico ? [] : nomesComConta}
              onCraque={() => setParts((ps) => Object.fromEntries(Object.entries(ps).map(([k, v]) => [k, { ...v, craque_do_jogo: false }])))} />
          </Bloco>
        )}

        <Bloco id="resenha" titulo="Resenha" aberto={abertos.resenha} onAlternar={() => alternar('resenha')}
          resumo={resumo.trim() ? resumo.trim().slice(0, 60) + (resumo.trim().length > 60 ? '…' : '') : 'Opcional: conte como foi'}>
          <textarea id="lj-resumo" rows={4} aria-label="Resenha do jogo" placeholder="Conte como foi: o clima, os lances, os destaques…" value={resumo} onChange={(e) => setResumo(e.target.value)} />
        </Bloco>
      </>}

      {(comResultado || agendar) && (
        <div className="lj-salvar">
          <Erro msg={erro} />
          <BotaoSalvar estado={estado} onSalvar={salvar}
            texto={jogoId && original?.g.encerrado === false && comResultado ? 'Finalizar jogo' : jogoId ? 'Salvar alterações' : agendar ? 'Agendar jogo' : 'Salvar resultado'} />
        </div>
      )}
      {!(comResultado || agendar) && <Erro msg={erro} />}
    </main>
  );
}
