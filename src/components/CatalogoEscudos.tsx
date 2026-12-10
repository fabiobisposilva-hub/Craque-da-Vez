import { useEffect, useState } from 'react';
import { Erro, Escudo } from './Comuns';
import { Ic } from './Icone';
import { enviarEscudoCatalogo } from '../lib/imagens';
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
      setNome(''); setArquivo(null); setPrevia(null);
      await carregar(); atualizarDados();
    } catch (er) { setErro(mensagemDeErro(er)); } finally { setOcupado(false); }
  }
  async function apagar(i: Item) {
    if (!confirm(`Tirar ${i.nome} do catálogo?`)) return;
    await supabase.from('escudos_catalogo').delete().eq('id', i.id);
    carregar(); atualizarDados();
  }
  const lista = itens.filter((i) => !busca.trim() || i.nome.toLowerCase().includes(busca.trim().toLowerCase()));

  return (
    <div className="pilha">
      <form className="cartao pilha" onSubmit={salvar}>
        <h3>Adicionar escudo</h3>
        <div className="linha" style={{ gap: 12 }}>
          <Escudo nome={nome || '?'} url={previa} tamanho={56} />
          <label className="btn btn-fantasma btn-pequeno" style={{ cursor: 'pointer' }}>
            <Ic n="imagem" t={16} /> {arquivo ? 'Trocar logo' : 'Escolher logo'}
            <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setArquivo(f); setPrevia(URL.createObjectURL(f)); } }} />
          </label>
        </div>
        <input id="cat-nome" placeholder="Nome do time (ex.: Monumental)" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome do time" />
        <div className="chips">
          {['futsal', 'campo', 'society'].map((m) => <button key={m} type="button" className="chip" aria-pressed={modalidade === m} onClick={() => setModalidade(m)}>{m[0].toUpperCase() + m.slice(1)}</button>)}
        </div>
        <Erro msg={erro} />
        <button className="btn btn-primario" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar no catálogo'}</button>
        <p className="muted small">A logo fica leve (formato WebP) na pasta "catalogo". Todo jogo contra esse time passa a mostrar o escudo, para todas as famílias.</p>
      </form>

      <input placeholder={`Buscar entre ${itens.length} times`} value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar time" />
      <div className="catalogo-grade">
        {lista.map((i) => (
          <div key={i.id} className="catalogo-item">
            <Escudo nome={i.nome} url={i.escudo_url} tamanho={52} />
            <span className="small">{i.nome}</span>
            <button className="btn-icone" aria-label={`Tirar ${i.nome}`} onClick={() => apagar(i)}><Ic n="lixeira" t={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
