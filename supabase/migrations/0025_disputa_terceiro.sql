-- Craque da Vez: fase "Disputa de 3º lugar" nos jogos e situação "3º lugar" no campeonato.
-- Pode rodar mais de uma vez. Não apaga dados.
alter table public.jogos drop constraint if exists jogos_fase_check;
alter table public.jogos add constraint jogos_fase_check check (fase in ('grupos', 'oitavas', 'quartas', 'semifinal', 'terceiro', 'final'));
alter table public.campeonatos drop constraint if exists campeonatos_situacao_check;
alter table public.campeonatos add constraint campeonatos_situacao_check check (situacao in ('andamento', 'campeao', 'vice', 'terceiro', 'eliminado'));
