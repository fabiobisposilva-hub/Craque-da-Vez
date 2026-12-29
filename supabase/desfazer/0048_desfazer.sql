-- Desfaz 0048: tira a trava da liberação (volta como era antes). Não mexe em dados.
begin;
drop trigger if exists protege_liberacao on public.usuarios;
drop function if exists public.protege_liberacao();
commit;
