-- "Como saíram os gols?" é do Modo Pro: só uma conta Pro grava os detalhes dos gols.
create or replace function public.pode_lancar_gol(p_jogo uuid, p_jogador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_pro_usuario(auth.uid()) and public.pode_editar_jogo(p_jogo) and (
    exists (select 1 from jogos g where g.id = p_jogo and public.eh_dono_time(g.time_id))
    or (p_jogador is not null and public.eh_responsavel(p_jogador)))
$$;
