-- Diário: a criança conta o que sentiu durante a partida.
alter table public.diario add column if not exists sensacao text check (char_length(sensacao) <= 1000);
