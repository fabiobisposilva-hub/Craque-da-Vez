import { useEffect, useState } from 'react';
import { Erro, Escudo } from './Comuns';
import { Ic } from './Icone';
import { enviarEscudoCatalogo, ladoDaImagem, LADO_BOM_ESCUDO } from '../lib/imagens';
import { atualizarDados } from '../lib/dados';
import { mensagemDeErro, supabase } from '../lib/supabase';

type Item = { id: string; nome: string; modalidade: string | null; escudo_url: string };

/** Painel do administrador: catálogo de escudos dos times de Brasília. */
export function CatalogoEscudos() {
  const [itens, setItens] = useState<Item[]>([]);
  const [nome, setNome] = useState('');
  const [modalidade, setModalidade] = useState('futsal');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [ladoNovo, setLadoNovo] = useState(0);
  // tamanho (lado maior, em pixels) de cada escudo, medido ao carregar a imagem
  const [lados, setLados] = useState<Record<string, number>>({});
  const [soRuins, setSoRuins] = useState(false);
  const [trocando, setTrocando] = useState<string | null>(null);
  const carregar = () => supabase.from('escudos_catalogo').select('id, nome, modalidade, escudo_url').order('nome').then(({ data }) => setItens((data as Item[]) ?? []));
  useEffect(() => { carregar(); }, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim() || !arquivo) return setErro('Escreva o nome do time e escolha a logo.');
    setOcupado(true); setErro(null);
    try {
      const url = await enviarEscudoCatalogo(arquivo);
      const { error } = await supabase.from('escudos_catalogo').insert({ nome: nome.trim(), modalidade, escudo_url: url });
      if (error) throw /duplicate|unique/i.test(error.message) ? new Error('Esse time já está no catálogo. Apague o antigo para trocar a logo.') : error;
      setNome(''); setArquivo(null); setPrevia(null); setLadoNovo(0);
      await carregar(); atualizarDados();
    } catch (er) { setErro(mensagemDeErro(er)); } finally { setOcupado(false); }
  }
  async function apagar(i: Item) {
    if (!confirm(`Tirar ${i.nome} do catálogo?`)) return;
    await supabase.from('escudos_catalogo').delete().eq('id', i.id);
    carregar(); atualizarDados();
  }
  async function trocarLogo(i: Item, f: File) {
    setTrocando(i.id); setErro(null);
    try {
      const l = await ladoDaImagem(f);
      if (l && l < LADO_BOM_ESCUDO && !confirm(`Essa imagem tem só ${l} pixels e vai continuar borrada. Usar mesmo assim?`)) return;
      const url = await enviarEscudoCatalogo(f);
      const { error } = await supabase.from('escudos_catalogo').update({ escudo_url: url }).eq('id', i.id);
      if (error) throw error;
      setLados((x) => { const n = { ...x }; delete n[i.id]; return n; });
      await carregar(); atualizarDados();
    } catch (er) { setErro(mensagemDeErro(er)); } finally { setTrocando(null); }
  }
  const ruim = (i: Item) => (lados[i.id] ?? 999) < LADO_BOM_ESCUDO;
  const qtdRuins = itens.filter(ruim).length;
  const lista = itens.filter((i) => (!busca.trim() || i.nome.toLowerCase().includes(busca.trim().toLowerCase())) && (!soRuins || ruim(i)));

  return (
    <div className="pilha">
      <form className="cartao pilha" onSubmit={salvar}>
        <h3>Adicionar escudo</h3>
        <div className="linha" style={{ gap: 12 }}>
          <Escudo nome={nome || '?'} url={previa} tamanho={56} />
          <label className="btn btn-fantasma btn-pequeno" style={{ cursor: 'pointer' }}>
            <Ic n="imagem" t={16} /> {arquivo ? 'Trocar logo' : 'Escolher logo'}
            <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setArquivo(f); setPrevia(URL.createObjectURL(f)); ladoDaImagem(f).then(setLadoNovo); } }} />
          </label>
        </div>
        {arquivo && ladoNovo > 0 && ladoNovo < LADO_BOM_ESCUDO && (
          <p className="aviso small">Essa logo tem só {ladoNovo} pixels e vai ficar borrada nos cartazes. Procure uma maior (o ideal é 500 pixels ou mais), por exemplo no Instagram ou no site do time.</p>
        )}
        <input id="cat-nome" placeholder="Nome do time (ex.: Monumental)" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome do time" />
        <div className="chips">
          {['futsal', 'campo', 'society'].map((m) => <button key={m} type="button" className="chip" aria-pressed={modalidade === m} onClick={() => setModalidade(m)}>{m[0].toUpperCase() + m.slice(1)}</button>)}
        </div>
        <Erro msg={erro} />
        <button className="btn btn-primario" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar no catálogo'}</button>
        <p className="muted small">Use a logo original, com 500 pixels ou mais (print de tela ou foto pequena fica borrado). Ela fica leve (formato WebP) na pasta "catalogo". Todo jogo contra esse time passa a mostrar o escudo, para todas as famílias.</p>
      </form>

      <input placeholder={`Buscar entre ${itens.length} times`} value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar time" />
      {qtdRuins > 0 && (
        <div className="aviso pilha" style={{ gap: 8 }}>
          <span><b style={{ color: 'var(--text)' }}>{qtdRuins} escudo{qtdRuins === 1 ? '' : 's'} com resolução baixa</b> (menos de {LADO_BOM_ESCUDO} pixels): ficam borrados nos cartazes. Toque em “Trocar” e envie a logo original.</span>
          <button type="button" className="chip" aria-pressed={soRuins} onClick={() => setSoRuins((v) => !v)}>{soRuins ? 'Mostrar todos' : 'Ver só os de resolução baixa'}</button>
        </div>
      )}
      <div className="catalogo-grade">
        {lista.map((i) => (
          <div key={i.id} className="catalogo-item">
            <Escudo nome={i.nome} url={i.escudo_url} tamanho={52} />
            {/* mede a resolução da logo sem mostrar nada a mais */}
            <img src={i.escudo_url} alt="" hidden onLoad={(e) => { const im = e.currentTarget; const l = Math.max(im.naturalWidth, im.naturalHeight); setLados((x) => (x[i.id] === l ? x : { ...x, [i.id]: l })); }} />
            <span className="small">{i.nome}{ruim(i) && <><br /><b className="small" style={{ color: 'var(--accent)' }}>{lados[i.id]} px · borrado</b></>}</span>
            <label className="btn-icone" aria-label={`Trocar a logo de ${i.nome}`} title="Trocar a logo" style={{ cursor: 'pointer' }}>
              {trocando === i.id ? '…' : <Ic n="imagem" t={16} />}
              <input type="file" accept="image/*" hidden disabled={!!trocando} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) trocarLogo(i, f); }} />
            </label>
            <button className="btn-icone" aria-label={`Tirar ${i.nome}`} onClick={() => apagar(i)}><Ic n="lixeira" t={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
