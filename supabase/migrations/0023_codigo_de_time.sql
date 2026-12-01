-- Craque da Vez: saber se um código é de time de técnico (para levar a pessoa ao lugar certo). Não revela o time.
create or replace function public.eh_codigo_de_time(p_codigo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from times where tipo = 'tecnico' and upper(codigo) = upper(trim(p_codigo)))
$$;
revoke execute on function public.eh_codigo_de_time(text) from anon, public;
grant execute on function public.eh_codigo_de_time(text) to authenticated;
