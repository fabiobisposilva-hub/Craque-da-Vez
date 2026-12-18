-- Fotos do título: além da foto do atleta (camp:), uma foto de fundo do time (fundo:),
-- e a posição/zoom escolhidos pela família para cada foto.
alter table public.trofeu_fotos drop constraint if exists trofeu_fotos_chave_check;
alter table public.trofeu_fotos add constraint trofeu_fotos_chave_check check (chave ~ '^(camp|premio|fundo):[0-9a-f-]{36}$');
alter table public.trofeu_fotos add column if not exists ajuste jsonb
  check (ajuste is null or (jsonb_typeof(ajuste) = 'object' and pg_column_size(ajuste) < 200));
