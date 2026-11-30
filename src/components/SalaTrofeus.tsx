import { iconePremio, nomePremio, type Campeonato, type Premio } from '../lib/tipos';

/** Sala de troféus: títulos do time (campeão e vice) e prêmios individuais do atleta (artilheiro, melhor jogador...). */
export function SalaTrofeus({ campeonatos, nomeDoTime, vazio, premios = [], todosCampeonatos, nomeDoAtleta }: {
  campeonatos: Campeonato[];
  nomeDoTime?: (timeId: string) => string | undefined;
  vazio?: string;
  premios?: Premio[];
  todosCampeonatos?: Campeonato[];
  nomeDoAtleta?: (jogadorId: string) => string | undefined;
}) {
  const titulos = campeonatos
    .filter((c) => c.situacao === 'campeao' || c.situacao === 'vice')
    .sort((a, b) => (a.situacao === b.situacao ? b.temporada - a.temporada : a.situacao === 'campeao' ? -1 : 1));
  const campeao = titulos.filter((c) => c.situacao === 'campeao').length;
  const lista = todosCampeonatos ?? campeonatos;
  const comCamp = premios.map((p) => ({ p, c: lista.find((c) => c.id === p.campeonato_id) })).filter((x) => x.c)
    .sort((a, b) => b.c!.temporada - a.c!.temporada);
  const total = campeao + comCamp.length;
  if (!titulos.length && !comCamp.length && !vazio) return null;
  return (
    <section className="cartao pilha">
      <div className="secao-titulo">
        <h2>🏆 Sala de troféus</h2>
        {total > 0 && <span className="muted small num">{campeao > 0 && `${campeao} título${campeao > 1 ? 's' : ''}`}{campeao > 0 && comCamp.length > 0 && ' · '}{comCamp.length > 0 && `${comCamp.length} prêmio${comCamp.length > 1 ? 's' : ''}`}</span>}
      </div>
      {titulos.length || comCamp.length ? (
        <div className="trofeus">
          {titulos.map((c) => (
            <div key={c.id} className={'trofeu ' + (c.situacao === 'campeao' ? 'trofeu-campeao' : 'trofeu-vice')}>
              <span className="trofeu-icone" aria-hidden="true">{c.situacao === 'campeao' ? '🏆' : '🥈'}</span>
              <span className="trofeu-titulo">{c.nome}</span>
              <small>{c.situacao === 'campeao' ? 'Campeão' : 'Vice-campeão'} · {c.temporada}</small>
              {nomeDoTime && <small>{nomeDoTime(c.time_id)}{c.categoria ? ` · ${c.categoria}` : ''}</small>}
            </div>
          ))}
          {comCamp.map(({ p, c }) => (
            <div key={p.id} className="trofeu trofeu-premio">
              <span className="trofeu-icone" aria-hidden="true">{iconePremio(p.tipo)}</span>
              <span className="trofeu-titulo">{nomePremio(p)}</span>
              {nomeDoAtleta && <small><b>{nomeDoAtleta(p.jogador_id)}</b></small>}
              <small>{c!.nome} · {c!.temporada}</small>
              {p.tipo === 'artilheiro' && p.gols != null && <small>{p.gols} gol{p.gols === 1 ? '' : 's'}</small>}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">{vazio}</p>
      )}
    </section>
  );
}
