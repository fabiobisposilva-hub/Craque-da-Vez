-- Craque da Vez: jogo decidido nos pênaltis conta como vitória ou derrota (não empate).
-- Empate fica só para quem empatou sem disputa de pênaltis (fase de grupos, amistoso, treino, pelada).
alter table public.jogos drop column if exists resultado;
alter table public.jogos add column resultado text generated always as (
  case
    when gols_pro > gols_contra then 'V'
    when gols_pro < gols_contra then 'D'
    when coalesce(penaltis, false) and coalesce(penaltis_pro, 0) > coalesce(penaltis_contra, 0) then 'V'
    when coalesce(penaltis, false) and coalesce(penaltis_pro, 0) < coalesce(penaltis_contra, 0) then 'D'
    else 'E'
  end) stored;
