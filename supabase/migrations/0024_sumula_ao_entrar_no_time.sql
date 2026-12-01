-- Craque da Vez: quando o atleta entra no time do técnico, os jogos que o técnico já lançou passam a contar na hora.
-- Pode rodar mais de uma vez. Não apaga dados de times da família.

-- A súmula de UM jogo vira participação dos atletas do elenco (reconhecidos pelo nome/apelido)
create or replace function public.sincroniza_sumula(p_jogo uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g jogos; e jsonb; jid uuid; vistos uuid[] := '{}';
begin
  select * into g from jogos where id = p_jogo;
  if g.id is null or not public.time_do_tecnico(g.time_id) or g.escalacao is null
     or jsonb_typeof(g.escalacao) <> 'array' or jsonb_array_length(g.escalacao) = 0 then
    return;
  end if;
  for e in select * from jsonb_array_elements(g.escalacao) loop
    jid := public.atleta_pelo_nome(g.time_id, e ->> 'nome');
    if jid is null or jid = any (vistos) then continue; end if;
    vistos := vistos || jid;
    insert into jogo_participacoes (jogo_id, jogador_id, gols, assistencias, titular, craque_do_jogo, goleiro, defesas, defesas_dificeis, gols_sofridos)
    values (g.id, jid, coalesce((e ->> 'gols')::int, 0), coalesce((e ->> 'assistencias')::int, 0),
            coalesce((e ->> 'titular')::boolean, true), coalesce((e ->> 'craque')::boolean, false),
            (e ->> 'posicao') = 'Goleiro', coalesce((e ->> 'defesas')::int, 0), coalesce((e ->> 'defesas_dificeis')::int, 0),
            case when (e ->> 'posicao') = 'Goleiro' then g.gols_contra end)
    on conflict (jogo_id, jogador_id) do update set
      gols = excluded.gols, assistencias = excluded.assistencias, titular = excluded.titular,
      craque_do_jogo = excluded.craque_do_jogo, goleiro = excluded.goleiro, defesas = excluded.defesas,
      defesas_dificeis = excluded.defesas_dificeis, gols_sofridos = coalesce(excluded.gols_sofridos, jogo_participacoes.gols_sofridos);
  end loop;
  delete from jogo_participacoes p
   where p.jogo_id = g.id and not (p.jogador_id = any (vistos))
     and exists (select 1 from jogador_times jt where jt.time_id = g.time_id and jt.jogador_id = p.jogador_id);
end $$;

create or replace function public.sumula_para_atletas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.sincroniza_sumula(new.id);
  return new;
end $$;

-- Atleta entrou (ou foi aprovado) no time do técnico: refaz a súmula dos jogos do time
create or replace function public.sumula_ao_entrar() returns trigger
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if new.status = 'ativo' and public.time_do_tecnico(new.time_id)
     and (tg_op = 'INSERT' or old.status is distinct from 'ativo') then
    for g in select id from jogos where time_id = new.time_id loop
      perform public.sincroniza_sumula(g);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists sumula_ao_entrar on public.jogador_times;
create trigger sumula_ao_entrar after insert or update of status on public.jogador_times
  for each row execute function public.sumula_ao_entrar();

revoke execute on function public.sincroniza_sumula(uuid) from anon, public, authenticated;
