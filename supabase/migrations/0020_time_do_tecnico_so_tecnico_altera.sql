-- Craque da Vez: no time do técnico, só o técnico faz alterações.
-- Famílias e convidados só veem (curtir e comentar continuam liberados). Times da família não mudam.
-- Pode rodar mais de uma vez. Não apaga dados.

create or replace function public.time_do_tecnico(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from times where id = t and tipo = 'tecnico')
$$;

-- Editar/excluir jogo: no time do técnico, só ele
create or replace function public.pode_editar_jogo(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from jogos j join times t on t.id = j.time_id
    where j.id = g and (
      public.eh_dono_time(j.time_id)
      or (t.tipo <> 'tecnico' and (
        j.lancado_por = auth.uid()
        or exists (select 1 from jogo_participacoes p where p.jogo_id = j.id and public.eh_responsavel(p.jogador_id))
        or exists (select 1 from jogador_times jt where jt.time_id = j.time_id and jt.status = 'ativo' and public.eh_responsavel(jt.jogador_id))
      ))
    ))
$$;
create or replace function public.pode_excluir_jogo(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jogos j join times t on t.id = j.time_id
                 where j.id = g and (public.eh_dono_time(j.time_id) or (t.tipo <> 'tecnico' and j.lancado_por = auth.uid())))
$$;

-- Trava geral: jogos, campeonatos, elenco sem conta e ajustes do elenco no time do técnico
create or replace function public.so_tecnico_altera() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record := coalesce(new, old);
  t uuid;
begin
  if auth.uid() is null or public.eh_admin() then return coalesce(new, old); end if;
  t := r.time_id;
  if t is not null and public.time_do_tecnico(t) and not public.eh_dono_time(t) then
    raise exception 'Neste time, só o técnico faz alterações.';
  end if;
  return coalesce(new, old);
end $$;

do $$
declare x text;
begin
  foreach x in array array['jogos','campeonatos','time_colegas'] loop
    execute format('drop trigger if exists so_tecnico_altera on public.%I', x);
    execute format('create trigger so_tecnico_altera before insert or update or delete on public.%I for each row execute function public.so_tecnico_altera()', x);
  end loop;
  drop trigger if exists so_tecnico_altera on public.jogador_times;
end $$;

-- No elenco, a família ainda entra (código do time), aceita o convite e sai; só não muda posição, camisa, categoria e período
create or replace function public.so_tecnico_altera_elenco() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.eh_admin() or not public.time_do_tecnico(new.time_id) or public.eh_dono_time(new.time_id) then
    return new;
  end if;
  if (new.posicao, new.numero_camisa, new.categoria, new.inicio, new.fim) is distinct from (old.posicao, old.numero_camisa, old.categoria, old.inicio, old.fim) then
    raise exception 'Neste time, só o técnico faz alterações.';
  end if;
  return new;
end $$;
drop trigger if exists so_tecnico_altera_elenco on public.jogador_times;
create trigger so_tecnico_altera_elenco before update on public.jogador_times for each row execute function public.so_tecnico_altera_elenco();

-- Prêmios de campeonato do time do técnico: só ele registra (e vê os do time dele)
drop policy if exists "dar prêmio" on public.premios;
create policy "dar prêmio" on public.premios for insert with check (
  criado_por = auth.uid() and exists (select 1 from campeonatos c where c.id = campeonato_id and (
    public.eh_dono_time(c.time_id) or (not public.time_do_tecnico(c.time_id) and public.eh_responsavel(jogador_id)))));
drop policy if exists "tirar prêmio" on public.premios;
create policy "tirar prêmio" on public.premios for delete using (
  exists (select 1 from campeonatos c where c.id = campeonato_id and (
    public.eh_dono_time(c.time_id) or (not public.time_do_tecnico(c.time_id) and public.eh_responsavel(jogador_id)))));
drop policy if exists "ver prêmios" on public.premios;
create policy "ver prêmios" on public.premios for select using (
  public.eh_membro(jogador_id) or exists (select 1 from campeonatos c where c.id = campeonato_id and public.eh_dono_time(c.time_id)));

revoke execute on function public.time_do_tecnico(uuid) from anon, public;
grant execute on function public.time_do_tecnico(uuid), public.pode_editar_jogo(uuid), public.pode_excluir_jogo(uuid) to authenticated;
