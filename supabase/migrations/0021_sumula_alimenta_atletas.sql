-- Craque da Vez: a súmula do técnico (escalação com gols, assistências, defesas e craque) vira o desempenho
-- individual de cada atleta do elenco. O app reconhece o atleta pelo nome ou apelido que o técnico escreveu.
-- Pode rodar mais de uma vez. Não apaga dados de times da família.

create or replace function public.normaliza_nome(t text) returns text
language sql immutable as $$ select lower(regexp_replace(trim(coalesce(t, '')), '\s+', ' ', 'g')) $$;

-- Qual atleta do elenco do time tem este nome/apelido (apelido > nome completo > primeiro nome, se for único)
create or replace function public.atleta_pelo_nome(p_time uuid, p_nome text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare n text := public.normaliza_nome(p_nome); r uuid; qtd int;
begin
  if n = '' then return null; end if;
  select j.id into r from jogador_times jt join jogadores j on j.id = jt.jogador_id
   where jt.time_id = p_time and jt.status = 'ativo' and public.normaliza_nome(j.apelido) = n limit 1;
  if r is not null then return r; end if;
  select j.id into r from jogador_times jt join jogadores j on j.id = jt.jogador_id
   where jt.time_id = p_time and jt.status = 'ativo' and public.normaliza_nome(j.nome) = n limit 1;
  if r is not null then return r; end if;
  select count(*), min(j.id::text)::uuid into qtd, r from jogador_times jt join jogadores j on j.id = jt.jogador_id
   where jt.time_id = p_time and jt.status = 'ativo' and split_part(public.normaliza_nome(j.nome), ' ', 1) = n;
  return case when qtd = 1 then r else null end;
end $$;

-- No time do técnico, a súmula manda: grava/atualiza a participação de cada atleta reconhecido
create or replace function public.sumula_para_atletas() returns trigger
language plpgsql security definer set search_path = public as $$
declare e jsonb; jid uuid; vistos uuid[] := '{}';
begin
  if not public.time_do_tecnico(new.time_id) or new.escalacao is null or jsonb_typeof(new.escalacao) <> 'array'
     or jsonb_array_length(new.escalacao) = 0 then
    return new;
  end if;
  for e in select * from jsonb_array_elements(new.escalacao) loop
    jid := public.atleta_pelo_nome(new.time_id, e ->> 'nome');
    if jid is null or jid = any (vistos) then continue; end if;
    vistos := vistos || jid;
    insert into jogo_participacoes (jogo_id, jogador_id, gols, assistencias, titular, craque_do_jogo, goleiro, defesas, defesas_dificeis, gols_sofridos)
    values (new.id, jid, coalesce((e ->> 'gols')::int, 0), coalesce((e ->> 'assistencias')::int, 0),
            coalesce((e ->> 'titular')::boolean, true), coalesce((e ->> 'craque')::boolean, false),
            (e ->> 'posicao') = 'Goleiro', coalesce((e ->> 'defesas')::int, 0), coalesce((e ->> 'defesas_dificeis')::int, 0),
            case when (e ->> 'posicao') = 'Goleiro' then new.gols_contra end)
    on conflict (jogo_id, jogador_id) do update set
      gols = excluded.gols, assistencias = excluded.assistencias, titular = excluded.titular,
      craque_do_jogo = excluded.craque_do_jogo, goleiro = excluded.goleiro, defesas = excluded.defesas,
      defesas_dificeis = excluded.defesas_dificeis, gols_sofridos = coalesce(excluded.gols_sofridos, jogo_participacoes.gols_sofridos);
  end loop;
  -- Atleta do elenco que saiu da súmula sai do jogo
  delete from jogo_participacoes p
   where p.jogo_id = new.id and not (p.jogador_id = any (vistos))
     and exists (select 1 from jogador_times jt where jt.time_id = new.time_id and jt.jogador_id = p.jogador_id);
  return new;
end $$;

drop trigger if exists sumula_para_atletas on public.jogos;
create trigger sumula_para_atletas after insert or update of escalacao, gols_contra on public.jogos
  for each row execute function public.sumula_para_atletas();

revoke execute on function public.atleta_pelo_nome(uuid, text) from anon, public;
grant execute on function public.atleta_pelo_nome(uuid, text) to authenticated;
