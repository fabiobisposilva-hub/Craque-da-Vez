-- Etapa 1: novos tipos de gol, "como foi o gol", formato do confronto (ida/volta)
-- e medalhas de gol de bicicleta e de voleio.

alter table public.gols drop constraint if exists gols_tipo_check;
alter table public.gols add constraint gols_tipo_check check (tipo in
  ('pe_direito', 'pe_esquerdo', 'cabeca', 'peito', 'desviado', 'olimpico', 'voleio', 'bicicleta', 'falta', 'penalti', 'outro'));
alter table public.gols add column if not exists descricao text check (char_length(descricao) <= 500);

-- Jogo único, jogo de ida ou jogo de volta (mata-mata). O agregado é calculado
-- juntando ida e volta do mesmo campeonato, fase e adversário.
alter table public.jogos add column if not exists confronto text check (confronto in ('unico', 'ida', 'volta'));

insert into public.conquistas_def (codigo, nome, descricao, meta, ordem) values
  ('gol_bicicleta', 'Gol de bicicleta', 'Marcar um gol de bicicleta', 1, 9),
  ('gol_voleio', 'Gol de voleio', 'Marcar um gol de voleio', 1, 10)
on conflict (codigo) do update set nome = excluded.nome, descricao = excluded.descricao, meta = excluded.meta, ordem = excluded.ordem;

create or replace function public.conquistas_do_atleta(p_jogador uuid, p_temporada int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  nasc date; l record; d record;
  jogos int := 0; gols int := 0; assist int := 0; craques int := 0; maior int := 0; cabeca int := 0; acima int := 0; bici int := 0; voleio int := 0;
  inicio boolean := false; fim boolean := false;
  quando jsonb := '{}'::jsonb; atual jsonb; saida jsonb := '[]'::jsonb;
begin
  perform public.exigir_pro(p_jogador);
  select data_nascimento into nasc from jogadores where id = p_jogador;
  for l in
    select g.id, (g.data_hora at time zone 'America/Sao_Paulo')::date as dia, g.categoria,
           p.gols + public.gols_na_disputa(g, p_jogador) as gj, p.assistencias, p.craque_do_jogo,
           (select count(*) from gols x where x.jogo_id = g.id and x.jogador_id = p_jogador and x.tipo = 'cabeca')::int as cab,
           (select count(*) from gols x where x.jogo_id = g.id and x.jogador_id = p_jogador and x.tipo = 'bicicleta')::int as bic,
           (select count(*) from gols x where x.jogo_id = g.id and x.jogador_id = p_jogador and x.tipo = 'voleio')::int as vol
      from jogo_participacoes p join jogos g on g.id = p.jogo_id
     where p.jogador_id = p_jogador and public.jogo_oficial(g)
       and extract(year from g.data_hora at time zone 'America/Sao_Paulo') = p_temporada
     order by g.data_hora
  loop
    jogos := jogos + 1; gols := gols + l.gj; assist := assist + l.assistencias; cabeca := cabeca + l.cab; bici := bici + l.bic; voleio := voleio + l.vol;
    if l.craque_do_jogo then craques := craques + 1; end if;
    maior := greatest(maior, l.gj);
    if nasc is not null and public.jogou_acima(nasc, l.categoria, p_temporada) then acima := acima + 1; end if;
    if extract(month from l.dia) <= 2 then inicio := true; end if;
    if extract(month from l.dia) = 12 then fim := true; end if;
    if gols >= 1 and not quando ? 'primeiro_gol' then quando := quando || jsonb_build_object('primeiro_gol', l.dia); end if;
    if cabeca >= 1 and not quando ? 'gol_cabeca' then quando := quando || jsonb_build_object('gol_cabeca', l.dia); end if;
    if bici >= 1 and not quando ? 'gol_bicicleta' then quando := quando || jsonb_build_object('gol_bicicleta', l.dia); end if;
    if voleio >= 1 and not quando ? 'gol_voleio' then quando := quando || jsonb_build_object('gol_voleio', l.dia); end if;
    if jogos >= 10 and not quando ? 'dez_jogos' then quando := quando || jsonb_build_object('dez_jogos', l.dia); end if;
    if craques >= 3 and not quando ? 'craque_3x' then quando := quando || jsonb_build_object('craque_3x', l.dia); end if;
    if assist >= 5 and not quando ? 'cinco_assist' then quando := quando || jsonb_build_object('cinco_assist', l.dia); end if;
    if acima >= 1 and not quando ? 'acima_categoria' then quando := quando || jsonb_build_object('acima_categoria', l.dia); end if;
    if l.gj >= 3 and not quando ? 'hat_trick' then quando := quando || jsonb_build_object('hat_trick', l.dia); end if;
    if inicio and fim and not quando ? 'temporada_completa' then quando := quando || jsonb_build_object('temporada_completa', l.dia); end if;
  end loop;

  atual := jsonb_build_object('primeiro_gol', least(gols, 1), 'gol_cabeca', least(cabeca, 1), 'dez_jogos', least(jogos, 10),
    'craque_3x', least(craques, 3), 'cinco_assist', least(assist, 5), 'acima_categoria', least(acima, 1),
    'hat_trick', least(maior, 3), 'temporada_completa', (inicio::int + fim::int),
    'gol_bicicleta', least(bici, 1), 'gol_voleio', least(voleio, 1));

  for d in select * from conquistas_def order by ordem loop
    if quando ? d.codigo then
      insert into conquistas_atleta (jogador_id, conquista_id, temporada, conquistada_em)
      values (p_jogador, d.id, p_temporada, (quando->>d.codigo)::date)
      on conflict (jogador_id, conquista_id, temporada) do update set conquistada_em = excluded.conquistada_em;
    else
      -- se um jogo foi corrigido e a conquista deixou de valer, ela sai
      delete from conquistas_atleta where jogador_id = p_jogador and conquista_id = d.id and temporada = p_temporada;
    end if;
    saida := saida || jsonb_build_array(jsonb_build_object('codigo', d.codigo, 'nome', d.nome, 'descricao', d.descricao,
      'meta', d.meta, 'atual', coalesce((atual->>d.codigo)::int, 0), 'conquistada_em', quando->>d.codigo));
  end loop;
  return jsonb_build_object('temporada', p_temporada, 'conquistas', saida);
end $$;
