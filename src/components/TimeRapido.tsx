import { useState } from 'react';
import { Erro, Escudo } from './Comuns';
import { Ic } from './Icone';
import { atualizarDados, escudoDoCatalogo, useDados } from '../lib/dados';
import { mensagemDeErro, supabase } from '../lib/supabase';
import { EntrarComCodigo } from '../pages/Times';

/**
 * Atleta ainda sem time: diz o nome do time aqui mesmo e segue.
 * Cria um time da família (cor e escudo dá para trocar depois na tela Times) e coloca o atleta nele.
 */
export function TimeRapido({ jogador, onPronto }: {
  jogador: { id: string; nome: string; apelido: string; data_nascimento?: string };
  onPronto: (timeId: string) => void;
}) {
  const d = useDados();
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const apelido = jogador.apelido?.trim() || jogador.nome.split(' ')[0];
  const escudo = nome.trim() ? escudoDoCatalogo(d, nome) : null;

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setErro('Escreva o nome do time.');
    setSalvando(true); setErro(null);
    const t = await supabase.from('times')
      .insert({ nome: nome.trim(), modalidade: 'futsal', cor: '#E8000B', tipo: 'particular', escudo_url: escudo })
      .select('id').single();
    if (t.error) { setSalvando(false); return setErro(mensagemDeErro(t.error)); }
    const v = await supabase.from('jogador_times').insert({ jogador_id: jogador.id, time_id: t.data.id });
    if (v.error) { setSalvando(false); return setErro(mensagemDeErro(v.error)); }
    await atualizarDados();
    setSalvando(false);
    onPronto(t.data.id);
  }

  if (codigo)
    return <EntrarComCodigo jogadores={[jogador]} onPronto={() => { atualizarDados(); setCodigo(false); }} onCancelar={() => setCodigo(false)} />;

  return (
    <form className="cartao pilha" onSubmit={criar}>
      <h3>Em qual time {apelido} joga?</h3>
      <div className="linha" style={{ gap: 12 }}>
        <Escudo nome={nome || '?'} url={escudo} cor="#E8000B" tamanho={48} />
        <label className="campo cresce" style={{ minWidth: 0 }}>
          Nome do time
          <input id="time-rapido" autoComplete="off" placeholder="Ex.: Escolinha do bairro" value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
      </div>
      <p className="muted small">Só a sua família vê esse time. Cor e escudo você troca depois, na tela Times.</p>
      <Erro msg={erro} />
      <button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando…' : 'Continuar'}</button>
      <button type="button" className="btn btn-fantasma" onClick={() => setCodigo(true)}><Ic n="escudo" /> Tenho o código do técnico</button>
    </form>
  );
}
