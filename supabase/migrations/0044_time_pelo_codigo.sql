-- Prévia do time no convite do técnico: quem tem o código vê o nome, o escudo e as categorias antes de entrar.
-- Só times do técnico; do técnico vai apenas o primeiro nome.
create or replace function public.time_pelo_codigo(p_codigo text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nome', t.nome, 'modalidade', t.modalidade, 'cor', t.cor, 'escudo_url', t.escudo_url,
    'tecnico', split_part(coalesce(u.nome, ''), ' ', 1),
    'categorias', coalesce((select jsonb_agg(c.categoria order by c.categoria) from time_categorias c where c.time_id = t.id), '[]'::jsonb))
  from times t left join usuarios u on u.id = t.dono_id
  where auth.uid() is not null and t.tipo = 'tecnico' and upper(t.codigo) = upper(trim(p_codigo))
  limit 1
$$;
revoke all on function public.time_pelo_codigo(text) from public, anon;
grant execute on function public.time_pelo_codigo(text) to authenticated;
