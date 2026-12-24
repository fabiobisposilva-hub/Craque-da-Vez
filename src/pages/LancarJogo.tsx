import { CampoAdversario } from '../components/CampoAdversario';
import { atualizarDados } from '../lib/dados';
import { Ic } from '../components/Icone';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Contador, Erro, Escudo, EscolherImagem, Topo } from '../components/Comuns';
import { salvarEscudoAdversario, salvarEscudoTime } from '../lib/escudos';
import { EditorEscalacao } from '../components/Escalacao';
import { meuPlano } from '../lib/pro';
import { carregarGols, chaveDe, GolsDetalhados, salvarGols, type Autor, type MapaGols, type Opcao } from '../components/GolsDetalhados';
import { EscolherJogador, FaixaJogador } from '../components/JogadorAtivo';
import { useJogadorAtivo } from '../lib/ativo';
import { timesDoTecnico, useModo } from '../lib/modo';
import { EditorPenaltis, penaltisVazio, type DadosPenaltis } from '../components/Penaltis';
import { categoriaNatural, categoriasElegiveis, podeJogar, resultado, temporadasDaCarreira, todasCategorias } from '../lib/categorias';
import { escudoDoAdversario, podeEditar, tecnicoVisivel, useDados } from '../lib/dados';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { chamarDe, FASES, outroJogoDoConfronto, type Escalado, type Jogador } from '../lib/tipos';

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

type Evento = { tipo: 'gol' | 'assist' | 'amarelo' | 'vermelho'; jogador: string } | { tipo: 'gol_time' | 'gol_adv' };

export function LancarJogo() {
  const nav = useNavigate();
  const { id: jogoId } = useParams();
  const d = useDados();
  const [resumo, setResumo] = useState('');
  const [escalacao, setEscalacao] = useState<Escalado[]>([]);
  const [pen, setPen] = useState<DadosPenaltis>(penaltisVazio());
  const [apagandoCamp, setApagandoCamp] = useState(false);
  const [avisoAno, setAvisoAno] = useState<string | null>(null);
  const [detalhes, setDetalhes] = useState(false);
  const [carregouEdicao, setCarregouEdicao] = useState(false);
  const [enviandoEscudo, setEnviandoEscudo] = useState(false);
  const [timeId, setTimeId] = useState('');
  const [catsDoTime, setCatsDoTime] = useState<string[]>([]);
  const [categoria, setCategoria] = useState('');
  const [tipo, setTipo] = useState<'amistoso' | 'treino' | 'pelada' | 'campeonato'>('amistoso');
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
  const [salvando, setSalvando] = useState(false);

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
    if (g.encerrado !== false) setJaTerminou(true);
    setDataHora(paraCampoData(new Date(g.data_hora)));
    setAdversario(g.adversario);
    setLocal(g.local ?? '');
    setCasaFora(g.casa_fora ?? '');
    setGolsPro(g.gols_pro);
    setGolsContra(g.gols_contra);
    setResumo(g.resumo ?? '');
    setDetalhes(true);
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
    setCarregouEdicao(true);
    carregarGols(g.id).then(setGolsDet);
  }, [jogoId, carregouEdicao, d.carregando, d.jogos, d.participacoes, d.vinculos]);

  // Jogador escolhido: times dele (e os que eu administro como técnico)
  const meusJogadores = d.jogadores.filter((j) => podeEditar(d, j.id));
  const [ativoId, setAtivo] = useJogadorAtivo(meusJogadores.map((j) => j.id));
  const ativo = meusJogadores.find((j) => j.id === ativoId);
  const [modo] = useModo(d);
  const tec = modo === 'tecnico';
  const timesDisponiveis = tec ? timesDoTecnico(d) : d.times.filter((t) =>
    (ativo && t.tipo !== 'tecnico' && d.vinculos.some((v) => v.jogador_id === ativo.id && v.time_id === t.id && v.status === 'ativo')) || tecnicoVisivel(d, t, ativo?.id));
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
  }, [d.times, timeId, ultimoJogo]);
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
  const [ajustar, setAjustar] = useState(false);
  const elenco: Jogador[] = useMemo(() => {
    const ids = new Set(d.vinculos.filter((v) => v.time_id === timeId && v.status === 'ativo').map((v) => v.jogador_id));
    // Só os jogadores que eu posso lançar (família convidada só para ver fica de fora)
    // No time do técnico, ele lança todo o elenco; nos outros, só o jogador escolhido
    if (time?.dono_id === d.meuId && time.tipo === 'tecnico') return d.jogadores.filter((j) => ids.has(j.id));
    return d.jogadores.filter((j) => ids.has(j.id) && j.id === ativo?.id);
  }, [d, timeId, time]);

  // Categorias oferecidas: as do time do técnico, ou as que o elenco pode jogar
  const categorias = useMemo(() => {
    if (catsDoTime.length) return catsDoTime;
    const set = new Set(elenco.flatMap((j) => categoriasElegiveis(j.data_nascimento, temporada)));
    return todasCategorias().filter((c) => set.has(c));
  }, [catsDoTime, elenco, temporada]);

  // A categoria é escolhida por quem lança (o app não escolhe sozinho).
  // Se o ano ou o time mudar e a escolhida deixar de valer, ela é desmarcada.
  useEffect(() => {
    if (categoria && categorias.length && !categorias.includes(categoria) && (!jogoId || carregouEdicao)) setCategoria('');
  }, [categorias, categoria, jogoId, carregouEdicao]);

  // Na escalação só aparecem os elegíveis para a categoria do jogo
  const elegiveis = elenco.filter((j) => podeJogar(j.data_nascimento, categoria, temporada));
  // Modo técnico: súmula completa (todos do elenco, com e sem conta no app)
  const souTecnico = !!time && time.dono_id === d.meuId && time.tipo === 'tecnico';
  const nomesComConta = elegiveis.flatMap((j) => [j.apelido, j.nome, j.nome.split(' ')[0]].filter(Boolean).map((n) => n!.trim().toLowerCase()));
  const ehComConta = (nome: string) => nomesComConta.includes(nome.trim().toLowerCase());
  const golsSemConta = (lista: Escalado[]) => lista.filter((e) => e.nome.trim() && (souTecnico || !ehComConta(e.nome))).reduce((s, e) => s + (e.gols ?? 0), 0);
  const golsComConta = () => (souTecnico ? 0 : elegiveis.reduce((s, j) => s + (p(j.id).jogou ? p(j.id).gols : 0), 0));
  function mudarEscalacao(lista: Escalado[]) {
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
  const diaJogo = dataHora.slice(0, 10);
  const diaHoje = agoraLocal().slice(0, 10);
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

  function validar(): string | null {
    if (!time) return 'Escolha o time.';
    if (!categoria) return 'Escolha a categoria.';
    if (!adversario.trim()) return 'Informe o adversário.';
    if (tipo === 'campeonato' && !campId && !novoCamp?.trim()) return 'Escolha o campeonato ou crie um novo.';
    const golsDosMeus = golsComConta() + golsSemConta(escalacao);
    // Mata-mata não termina empatado: precisa da disputa de pênaltis com vencedor
    if (momento === 'hoje' && jaTerminou === null) return 'Conte se o jogo já aconteceu ou ainda vai acontecer.';
    if (!comResultado) return null;
    if (mataMata && podePenaltis && formato !== 'ida'
        && !(pen.penaltis && pen.penaltis_pro != null && pen.penaltis_contra != null && pen.penaltis_pro !== pen.penaltis_contra))
      return 'Jogo de mata-mata empatado: toque em "Foi para os pênaltis" e coloque o placar da disputa.';
    if (golsDosMeus > golsPro) return `O placar tem ${golsPro} gol${golsPro === 1 ? '' : 's'}, mas você marcou ${golsDosMeus}. Ajuste um dos dois.`;
    return null;
  }

  async function salvar() {
    const msg = validar();
    if (msg) return setErro(msg);
    setSalvando(true);
    setErro(null);
    try {
      let campeonato_id = tipo === 'campeonato' ? campId : '';
      if (tipo === 'campeonato' && !campId && novoCamp) {
        const r = await supabase.from('campeonatos').insert({ time_id: timeId, nome: novoCamp.trim(), temporada, categoria }).select('id').single();
        if (r.error) throw r.error;
        campeonato_id = r.data.id;
      }
      const jogo = {
        resumo: resumo.trim(),
        time_id: timeId, categoria, data_hora: new Date(dataHora).toISOString(), adversario: adversario.trim().replace(/\s+/g, ' '), tipo,
        campeonato_id, fase: tipo === 'campeonato' ? fase : '', local, casa_fora: casaFora,
        gols_pro: agendar ? 0 : golsPro, gols_contra: agendar ? 0 : golsContra, ao_vivo: aoVivo,
      };
      // No time do técnico, quem manda é a súmula (o banco lança os números de cada atleta pelo nome)
      const participacoes = (souTecnico ? [] : elegiveis).filter((j) => p(j.id).jogou).map((j) => {
        const { jogou: _jogou, goleiro: _g, gols_sofridos: _gs, defesas: _d, defesas_dificeis: _dd, penaltis_defendidos: _pd, relato_defesas: _r, ...resto } = p(j.id);
        return { jogador_id: j.id, ...resto, ...(agendar ? { gols: 0, assistencias: 0, amarelos: 0, vermelho: false, suspenso_proximo: false, craque_do_jogo: false } : {}) };
      });
      let idSalvo: string;
      if (jogoId) {
        const { error } = await supabase.rpc('editar_jogo', { p_jogo_id: jogoId, p_jogo: jogo, p_participacoes: participacoes });
        if (error) throw /editar_jogo/.test(error.message) ? new Error('Falta rodar o SQL novo no Supabase para liberar a edição de jogos.') : error;
        idSalvo = jogoId;
      } else {
        const { data: novoId, error } = await supabase.rpc('lancar_jogo', { p_jogo: jogo, p_participacoes: participacoes });
        if (error) throw error;
        idSalvo = novoId as string;
        if (resumo.trim()) await supabase.from('jogos').update({ resumo: resumo.trim() }).eq('id', idSalvo);
      }
      // Números do goleiro
      for (const j of (souTecnico ? [] : elegiveis).filter((x) => p(x.id).jogou && (p(x.id).goleiro || jogoId))) {
        const x = p(j.id);
        const dados: Record<string, unknown> = {};
        for (const c of CAMPOS_GOLEIRO) dados[c] = x[c];
        if (x.goleiro && x.gols_sofridos == null) dados.gols_sofridos = golsContra;
        dados.relato_defesas = x.relato_defesas.trim() || null;
        await supabase.from('jogo_participacoes').update(dados).match({ jogo_id: idSalvo, jogador_id: j.id });
      }
      await salvarEscalacao(idSalvo);
      const { error: errConf } = await supabase.from('jogos').update({ confronto: mataMata ? confronto : null }).eq('id', idSalvo);
      if (errConf) console.warn('confronto', errConf);
      // Como saíram os gols (opcional): uma falha aqui não desfaz o jogo já salvo
      if (contaPro && comResultado) await salvarGols(idSalvo, autoresGols, golsDet, opcoesAssist, souTecnico ? { tudo: true } : { jogadores: elegiveis.map((j) => j.id) })
        .catch((e) => console.warn('detalhes dos gols', e));
      // Salvou depois do horário do jogo: é o resultado final (sai de "Em andamento")
      if (!aoVivo && comResultado) await supabase.from('jogos').update({ encerrado: true }).eq('id', idSalvo);
      await atualizarDados();
      nav(`/jogo/${idSalvo}${jogoId ? '' : '?novo=1'}`, { replace: true });
    } catch (e) {
      setErro(mensagemDeErro(e));
      setSalvando(false);
    }
  }

  // Escalação: grava no jogo e guarda os nomes novos no elenco do time
  async function salvarEscalacao(id: string) {
    // Pênaltis só valem com empate no tempo normal
    const temPen = pen.penaltis && podePenaltis && comResultado;
    if (temPen || jogoId) {
      const { error } = await supabase.from('jogos').update({
        penaltis: temPen,
        penaltis_pro: temPen ? pen.penaltis_pro : null,
        penaltis_contra: temPen ? pen.penaltis_contra : null,
        cobrancas: temPen ? pen.cobrancas.map((c) => ({ ...c, nome: c.nome.trim() })) : [],
        goleiro_penaltis: temPen ? pen.goleiro_penaltis.trim() || null : null,
      }).eq('id', id);
      if (error && temPen) throw /penaltis|cobrancas/.test(error.message) ? new Error('O jogo foi salvo, mas os pênaltis precisam do SQL novo no Supabase.') : error;
    }
    const lista = escalacao.filter((e) => e.nome.trim()).map((e) => ({ ...e, nome: e.nome.trim() }));
    if (!lista.length && !jogoId) return;
    const { error } = await supabase.from('jogos').update({ escalacao: lista }).eq('id', id);
    if (error && lista.length) throw /escalacao/.test(error.message) ? new Error('O jogo foi salvo, mas a escalação precisa do SQL novo no Supabase (aplicar-escalacao.sql).') : error;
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
  if (!jogoId && !timesDisponiveis.length)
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
              <button className="btn btn-primario ao-vivo-btn" onClick={() => registrar({ tipo: 'gol', jogador: j.id })}>
                <Ic n="bola" /> Gol do {primeiro} <span className="num">({p(j.id).gols})</span>
              </button>
              <div className="grade-2">
                <button className="btn btn-fantasma" onClick={() => registrar({ tipo: 'assist', jogador: j.id })}>Assistência ({p(j.id).assistencias})</button>
                <button className="btn btn-fantasma" onClick={() => registrar({ tipo: p(j.id).amarelos ? 'vermelho' : 'amarelo', jogador: j.id })} disabled={p(j.id).vermelho}>
                  <i className={'cartao-ico ' + (p(j.id).amarelos ? 'vm' : 'am')} /> Cartão {p(j.id).amarelos ? 'vermelho' : 'amarelo'}
                </button>
              </div>
            </section>
          );
        })}
        <div className="grade-2">
          <button className="btn btn-fantasma" onClick={() => registrar({ tipo: 'gol_time' })}>+ Gol do {nomeTime}</button>
          <button className="btn btn-fantasma" onClick={() => registrar({ tipo: 'gol_adv' })}>+ Gol do adversário</button>
        </div>
        <button className="link" onClick={desfazer} disabled={!eventos.length}>Desfazer último lance</button>
        <Erro msg={erro} />
        <button className="btn btn-contorno" onClick={() => setAoVivo(false)}>Encerrar e revisar</button>
      </main>
    );
  }

  return (
    <main className="tela">
      <Topo titulo={jogoId ? 'Editar jogo' : 'Lançar jogo'} voltar={!!jogoId} />
      {!jogoId && !tec && ativo && <FaixaJogador jogador={ativo} jogadores={meusJogadores} onTrocar={setAtivo} />}

      {!jogoId && !ajustar && time && categoria ? (
        <button type="button" className="cartao linha resumo-jogo" onClick={() => setAjustar(true)}>
          <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={36} />
          <span className="cresce" style={{ minWidth: 0 }}>
            <b>{time.nome}</b>
            <span className="muted small" style={{ display: 'block' }}>
              {categoria} · {tipo === 'campeonato' ? `${d.campeonatos.find((c) => c.id === campId)?.nome ?? novoCamp ?? 'Campeonato'}${fase ? ` · ${FASES.find(([k]) => k === fase)?.[1]}` : ''}` : tipo === 'amistoso' ? 'Amistoso' : tipo === 'treino' ? 'Treino' : 'Pelada'}
            </span>
          </span>
          <span className="link small">Alterar</span>
        </button>
      ) : (
        <>
      <label className="campo">
        Nosso time
        <select id="lj-time" value={timeId} onChange={(e) => { setTimeId(e.target.value); setParts({}); }}>
          {(jogoId ? timesEdicao : timesDisponiveis).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
        </select>
      </label>
      {time && detalhes && (
        <div className="linha">
          <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={44} />
          {time.dono_id === d.meuId ? (
            <EscolherImagem id="escudo-nosso" desativado={enviandoEscudo} onArquivo={async (arq) => {
              setEnviandoEscudo(true); setErro(null);
              try { await salvarEscudoTime(time.id, arq); await d.recarregar(); } catch (e) { setErro(mensagemDeErro(e)); } finally { setEnviandoEscudo(false); }
            }}>{enviandoEscudo ? 'Enviando…' : time.escudo_url ? 'Trocar escudo do nosso time' : '+ Escudo do nosso time'}</EscolherImagem>
          ) : (
            <span className="muted small">Escudo cadastrado pelo técnico</span>
          )}
        </div>
      )}

      <fieldset className="pilha" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="selo" style={{ marginBottom: 8 }}>Temporada do jogo</legend>
        <div className="chips">
          {(elenco.length
            ? [...new Set(elenco.flatMap((j) => temporadasDaCarreira(j.data_nascimento)))].sort((a, b) => b - a)
            : [0, 1, 2, 3].map((n) => new Date().getFullYear() - n)
          ).map((ano) => (
            <button key={ano} type="button" className="chip" aria-pressed={temporada === ano}
              onClick={() => { if (ano !== temporada) { setDataHora(`${ano}${dataHora.slice(4)}`); setAvisoAno(null); } }}>{ano}</button>
          ))}
        </div>
        <legend className="selo" style={{ margin: '8px 0' }}>Categoria</legend>
        <div className="chips">
          {categorias.map((c) => <button key={c} type="button" className="chip" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c}</button>)}
        </div>
        {elenco.map((j) => {
          const nat = categoriaNatural(j.data_nascimento, temporada);
          const agora = temporada === new Date().getFullYear();
          return (
            <p key={j.id} className="muted small">
              Em {temporada}, {chamarDe(j)} {agora ? 'é' : temporada < new Date().getFullYear() ? 'era' : 'será'} <b style={{ color: 'var(--text)' }}>{nat}</b>: pode jogar no {nat} ou acima.
            </p>
          );
        })}
        {avisoAno && <p className="aviso">{avisoAno}</p>}
        {!categorias.length && (
          <div className="aviso pilha">
            <b style={{ color: 'var(--text)' }}>Nenhum jogador seu está no elenco do {time?.nome}.</b>
            <span>Toque no jogador para colocá-lo neste time. Depois as categorias aparecem aqui.</span>
            <div className="chips">
              {d.jogadores.filter((j) => !d.vinculos.some((v) => v.jogador_id === j.id && v.time_id === timeId)).map((j) => (
                <button key={j.id} type="button" className="chip" onClick={async () => {
                  const { error } = await supabase.from('jogador_times').insert({ jogador_id: j.id, time_id: timeId });
                  if (error) setErro(time?.tipo === 'tecnico' ? 'Para entrar no time de um técnico, use o código do time em Times → Entrar no time de um técnico.' : mensagemDeErro(error));
                  else d.recarregar();
                }}>+ {chamarDe(j)}</button>
              ))}
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="pilha" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="selo" style={{ marginBottom: 8 }}>Tipo</legend>
        <div className="chips">
          {([['campeonato', 'Campeonato'], ['amistoso', 'Amistoso'], ['treino', 'Treino'], ['pelada', 'Pelada']] as const).map(([k, v]) => (
            <button key={k} type="button" className="chip" aria-pressed={tipo === k} onClick={() => setTipo(k)}>{v}</button>
          ))}
        </div>
      </fieldset>

      {tipo === 'campeonato' && (
        <div className="cartao pilha">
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
              <button type="button" className="btn btn-fantasma" onClick={() => { setNovoCamp(''); setCampId(''); }}>+ Novo campeonato</button>
              {campId && (
                apagandoCamp ? (
                  <div className="aviso pilha">
                    <span><b style={{ color: 'var(--text)' }}>Excluir “{campsDoTime.find((c) => c.id === campId)?.nome}”?</b> Os jogos dele continuam no app como amistosos. Não dá para desfazer.</span>
                    <div className="grade-2">
                      <button type="button" className="btn btn-primario btn-pequeno" style={{ width: '100%' }} onClick={async () => {
                        const { error } = await supabase.rpc('excluir_campeonato', { p_id: campId });
                        if (error) return setErro(mensagemDeErro(error));
                        setApagandoCamp(false); setCampId(''); await d.recarregar();
                      }}>Sim, excluir</button>
                      <button type="button" className="btn btn-fantasma btn-pequeno" style={{ width: '100%' }} onClick={() => setApagandoCamp(false)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setApagandoCamp(true)}>Excluir este campeonato</button>
                )
              )}
            </>
          ) : (
            <>
              <input id="lj-novo-camp" placeholder={`Nome do campeonato (ex.: Copa Brasília)`} value={novoCamp} onChange={(e) => setNovoCamp(e.target.value)} aria-label="Nome do novo campeonato" />
              <p className="muted small">Temporada {temporada} · {categoria}</p>
              {campsDoTime.length > 0 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setNovoCamp(null)}>Escolher um existente</button>}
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
                  <button key={k} type="button" className="chip" aria-pressed={confronto === k} onClick={() => setConfronto(k)}>{v}</button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

        </>
      )}

      <div className="grade-2">
        <label className="campo" style={{ gridColumn: '1 / -1' }}>
          Adversário
          <CampoAdversario valor={adversario} onChange={setAdversario}
            comEscudo={[...d.catalogo, ...d.adversarios.filter((a) => a.escudo_url).map((a) => ({ nome: a.nome, escudo_url: a.escudo_url! }))]} />
        </label>
        {detalhes && adversario.trim() && (
          <div className="linha" style={{ gridColumn: '1 / -1' }}>
            <Escudo nome={adversario} url={escudoDoAdversario(d, adversario)} tamanho={44} />
            <EscolherImagem id="escudo-adv" desativado={enviandoEscudo} onArquivo={trocarEscudoAdversario}>
              {enviandoEscudo ? 'Enviando…' : escudoDoAdversario(d, adversario) ? 'Trocar escudo do adversário' : '+ Escudo do adversário'}
            </EscolherImagem>
          </div>
        )}
        <label className="campo" style={{ gridColumn: '1 / -1' }}>
          Data e horário
          <input id="lj-data" type="datetime-local" value={dataHora} onChange={(e) => setDataHora(e.target.value)} />
        </label>
        {(detalhes || agendar) && <div className="chips" style={{ gridColumn: '1 / -1' }}>
          <button type="button" className="chip" aria-pressed={casaFora === 'casa'} onClick={() => setCasaFora(casaFora === 'casa' ? '' : 'casa')}>Em casa</button>
          <button type="button" className="chip" aria-pressed={casaFora === 'fora'} onClick={() => setCasaFora(casaFora === 'fora' ? '' : 'fora')}>Fora</button>
        </div>}
        {(detalhes || agendar) && <label className="campo" style={{ gridColumn: '1 / -1' }}>
          Local da partida (opcional)
          <input id="lj-local" list="lista-locais" autoComplete="off" placeholder="Ex.: Ginásio do Minas, Asa Sul" value={local} onChange={(e) => setLocal(e.target.value)} />
          <datalist id="lista-locais">
            {[...new Set(d.jogos.map((g) => g.local?.trim()).filter((x): x is string => !!x))].sort().map((n) => <option key={n} value={n} />)}
          </datalist>
        </label>}
      </div>

      {agendar && momento === 'futuro' && (
        <p className="aviso">📅 O jogo vai para a <b>Agenda</b>. Depois da partida, toque em <b>“Registrar resultado”</b> para lançar o placar e os gols.</p>
      )}

      {momento === 'hoje' && (
        <section className="cartao pilha" aria-label="O jogo já aconteceu?">
          <b>Esse jogo já aconteceu?</b>
          <div className="grade-2">
            <button type="button" className="chip lj-opcao" aria-pressed={jaTerminou === false} onClick={() => setJaTerminou(false)}>⏳ Ainda vai acontecer</button>
            <button type="button" className="chip lj-opcao" aria-pressed={jaTerminou === true} onClick={() => setJaTerminou(true)}>✅ Já terminou</button>
          </div>
          {!jogoId && jaTerminou !== true && (
            <>
              <p className="muted small">Vai começar agora? Use o <b>● modo ao vivo</b> e marque os gols na hora.</p>
              <button type="button" className="btn btn-contorno ao-vivo-btn" onClick={() => { if (!adversario.trim()) return setErro('Informe o adversário para começar ao vivo.'); setErro(null); setAoVivo(true); }}>
                ● Começar modo ao vivo
              </button>
            </>
          )}
        </section>
      )}

      {comResultado && <>
      <section className="cartao placar placar-dash" aria-label="Placar">
        <div>
          {time && <Escudo nome={time.nome} url={time.escudo_url} cor={time.cor} tamanho={44} />}
          <p className="muted small">{nomeTime}</p>
          <Contador valor={golsPro} onChange={setGolsPro} rotulo={`gols do ${nomeTime}`} />
        </div>
        <span className={'res res-' + r} aria-label={r === 'V' ? 'Vitória' : r === 'E' ? 'Empate' : 'Derrota'}>{r}</span>
        <div>
          <Escudo nome={adversario || 'Adversário'} url={escudoDoAdversario(d, adversario)} tamanho={44} />
          <p className="muted small">{adversario || 'Adversário'}</p>
          <Contador valor={golsContra} onChange={setGolsContra} rotulo="gols do adversário" />
        </div>
      </section>

      {formato === 'volta' && (
        <p className="aviso" style={{ textAlign: 'center' }}>
          {agg ? <>Agregado: <b style={{ color: 'var(--text)' }}>{nomeTime} {agg.pro} × {agg.contra} {adversario}</b> (ida {jogoIda!.gols_pro} × {jogoIda!.gols_contra})</>
            : 'O agregado aparece quando o jogo de ida estiver lançado.'}
        </p>
      )}

      <div className="lj-kpis" aria-label="Resumo do resultado">
        <div><b>{golsPro}</b><span>Gols</span></div>
        <div className={golsComConta() + golsSemConta(escalacao) === golsPro ? 'ok' : ''}><b>{golsComConta() + golsSemConta(escalacao)}/{golsPro}{golsComConta() + golsSemConta(escalacao) === golsPro && golsPro > 0 ? ' ✓' : ''}</b><span>Marcados</span></div>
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

      <h2 className="lj-titulo">Quem fez os gols</h2>
      {!categoria && <p className="aviso">Escolha a <b>categoria</b> lá em cima para marcar os gols.</p>}
      {categoria && elegiveis.length === 0 && <p className="muted small">Nenhum jogador seu neste time pode jogar no {categoria}.</p>}
      {elenco.filter((j) => !elegiveis.includes(j)).map((j) => (
        <p key={j.id} className="muted small">{j.nome} não aparece: é {categoriaNatural(j.data_nascimento, temporada)} e não pode jogar abaixo.</p>
      ))}
      {souTecnico && <p className="muted small">Marque tudo na <b>súmula</b> abaixo: o app reconhece cada atleta pelo nome ou apelido e lança os números no desempenho dele.</p>}
      {!souTecnico && elegiveis.map((j) => {
        const x = p(j.id);
        return (
          <section key={j.id} className="cartao pilha">
            <label className="toggle">
              <b>{chamarDe(j)}</b>
              <input type="checkbox" id={`lj-jogou-${j.id}`} checked={x.jogou} onChange={(e) => setP(j.id, { jogou: e.target.checked })} aria-label={`${j.nome} jogou`} />
            </label>
            {x.jogou && (
              <>
                <div className="linha"><span className="cresce">Gols</span><Contador valor={x.gols} onChange={(n) => { setP(j.id, { gols: n }); const outros = elegiveis.reduce((t, o) => t + (o.id !== j.id && p(o.id).jogou ? p(o.id).gols : 0), 0) + golsSemConta(escalacao); if (outros + n > golsPro) setGolsPro(outros + n); }} rotulo={`gols de ${j.nome}`} /></div>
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
                <div className="linha"><span className="cresce">Assistências</span><Contador valor={x.assistencias} onChange={(n) => setP(j.id, { assistencias: n })} rotulo={`assistências de ${j.nome}`} /></div>
                {souTecnico && !detalhes && (
                  <button type="button" className="chip" style={{ alignSelf: 'flex-start' }} aria-pressed={x.craque_do_jogo} onClick={() => marcarCraque(j.id)}><Ic n="estrela" t={14} /> Craque da partida</button>
                )}
                {detalhes && <>
                <div className="linha"><span className="cresce"><i className="cartao-ico am" /> Amarelos</span><Contador valor={x.amarelos} max={2} onChange={(n) => setP(j.id, { amarelos: n, ...(n === 0 && !x.vermelho ? { suspenso_proximo: false } : {}) })} rotulo={`amarelos de ${j.nome}`} /></div>
                <div className="chips">
                  <button type="button" className="chip" aria-pressed={x.vermelho} onClick={() => setP(j.id, { vermelho: !x.vermelho, suspenso_proximo: !x.vermelho })}>
                    <i className="cartao-ico vm" /> Vermelho
                  </button>
                  {(x.vermelho || x.amarelos > 0) && (
                    <button type="button" className="chip" aria-pressed={x.suspenso_proximo} onClick={() => setP(j.id, { suspenso_proximo: !x.suspenso_proximo })}>Suspenso no próximo</button>
                  )}
                  <button type="button" className="chip" aria-pressed={x.titular} onClick={() => setP(j.id, { titular: !x.titular })}>{x.titular ? 'Titular' : 'Reserva'}</button>
                  <button type="button" className="chip" aria-pressed={x.craque_do_jogo} onClick={() => marcarCraque(j.id)}><Ic n="estrela" t={14} /> Craque do jogo</button>
                </div>
                <input id={`lj-obs-${j.id}`} placeholder="Observação (opcional)" value={x.observacao} onChange={(e) => setP(j.id, { observacao: e.target.value })} aria-label={`Observação sobre ${j.nome}`} />
                </>}
              </>
            )}
          </section>
        );
      })}


      {contaPro && <GolsDetalhados autores={autoresGols} opcoes={opcoesAssist} valor={golsDet} onChange={setGolsDet} />}

      <button type="button" className="btn btn-fantasma" aria-expanded={detalhes} onClick={() => setDetalhes(!detalhes)}>
        {detalhes ? '− Menos detalhes' : '+ Mais detalhes (cartões, craque, escalação, resenha, local, escudos)'}
      </button>

      {(detalhes || souTecnico) && time && (
        <EditorEscalacao modalidade={time.modalidade} valor={escalacao} onChange={mudarEscalacao}
          colegas={souTecnico
            ? [...elegiveis.filter((j) => !d.colegas.some((c) => c.time_id === timeId && c.nome.trim().toLowerCase() === chamarDe(j).toLowerCase()))
                .map((j) => ({ id: 'atleta-' + j.id, time_id: timeId, nome: chamarDe(j), posicao: d.vinculos.find((v) => v.jogador_id === j.id && v.time_id === timeId)?.posicao ?? null, numero: d.vinculos.find((v) => v.jogador_id === j.id && v.time_id === timeId)?.numero_camisa ?? null })),
               ...d.colegas.filter((c) => c.time_id === timeId)]
            : d.colegas.filter((c) => c.time_id === timeId)}
          sumula={souTecnico} comConta={souTecnico ? [] : nomesComConta}
          onCraque={() => setParts((ps) => Object.fromEntries(Object.entries(ps).map(([k, v]) => [k, { ...v, craque_do_jogo: false }])))} />
      )}

      <label className="campo">
        <span className="lj-titulo">Resenha do jogo <span className="muted small">(opcional)</span></span>
        <textarea id="lj-resumo" rows={4} placeholder="Conte como foi: o clima, os lances, os destaques…" value={resumo} onChange={(e) => setResumo(e.target.value)} />
      </label>
      </>}

      <Erro msg={erro} />
      {(comResultado || agendar) && (
        <button className="btn btn-primario" onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : agendar ? (jogoId ? 'Salvar alterações' : 'Agendar jogo') : 'Salvar resultado'}</button>
      )}
    </main>
  );
}
