-- Craque da Vez: lista de nomes de times (só os nomes, sem dono nem dados) para sugerir ao digitar o adversário
-- e evitar o mesmo time escrito de jeitos diferentes.
create or replace function public.nomes_de_times() returns table (nome text, usos int)
language sql stable security definer set search_path = public as $$
  with todos as (
    select regexp_replace(trim(adversario), '\s+', ' ', 'g') as n from jogos
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from adversarios
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from times
  ), contados as (
    select n, lower(n) as chave, count(*) as c from todos where length(n) between 2 and 60 group by n
  )
  -- para cada nome (sem diferenciar maiúsculas), fica a grafia mais usada
  select distinct on (chave) n, (sum(c) over (partition by chave))::int from contados order by chave, c desc
$$;
revoke execute on function public.nomes_de_times() from anon, public;
grant execute on function public.nomes_de_times() to authenticated;
