-- Diário: novo bloco "O que posso melhorar?"
alter table public.diario add column if not exists melhorar text check (char_length(melhorar) <= 1000);
