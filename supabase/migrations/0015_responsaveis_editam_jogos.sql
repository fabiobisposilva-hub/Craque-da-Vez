-- Craque da Vez: todos os responsáveis do atleta podem editar os jogos dele (não só quem lançou).
-- Pode rodar mais de uma vez. Não apaga dados.

-- Editar: quem lançou, o técnico (dono do time) ou qualquer responsável (titular ou com permissão de editar)
-- de um atleta que jogou a partida ou que está no time particular do jogo.
create or replace function public.pode_editar_jogo(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from jogos j join times t on t.id = j.time_id
    where j.id = g and (
      j.lancado_por = auth.uid()
      or public.eh_dono_time(j.time_id)
      or exists (select 1 from jogo_participacoes p where p.jogo_id = j.id and public.eh_responsavel(p.jogador_id))
      or (t.tipo = 'particular' and exists (
            select 1 from jogador_times jt where jt.time_id = j.time_id and jt.status = 'ativo' and public.eh_responsavel(jt.jogador_id)))
    ))
$$;

-- Excluir o jogo continua só para quem lançou ou o técnico
create or replace function public.pode_excluir_jogo(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jogos where id = g and (lancado_por = auth.uid() or public.eh_dono_time(time_id)))
$$;
drop policy if exists "apagar jogo" on public.jogos;
create policy "apagar jogo" on public.jogos for delete using (public.pode_excluir_jogo(id));

revoke execute on function public.pode_editar_jogo(uuid), public.pode_excluir_jogo(uuid) from anon, public;
grant execute on function public.pode_editar_jogo(uuid), public.pode_excluir_jogo(uuid) to authenticated;
