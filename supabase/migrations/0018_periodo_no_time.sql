-- Craque da Vez: período do atleta em cada time (começou em / jogou até).
-- Sem "até" = time atual. Com "até" = time finalizado (aparece abaixo dos atuais).
-- Pode rodar mais de uma vez. Não apaga dados.
alter table public.jogador_times add column if not exists inicio date;
alter table public.jogador_times add column if not exists fim date;
alter table public.jogador_times drop constraint if exists jogador_times_periodo_check;
alter table public.jogador_times add constraint jogador_times_periodo_check check (fim is null or inicio is null or fim >= inicio);
