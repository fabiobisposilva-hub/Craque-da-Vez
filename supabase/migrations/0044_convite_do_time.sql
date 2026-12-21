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

-- Convite por categoria: o link do técnico leva a categoria (ex.: Sub-10) e a criança já entra nela.
-- Só aceita uma categoria que o time tem; senão, mantém a que já estava.
drop function if exists public.entrar_no_time(text, uuid, text, int);
create or replace function public.entrar_no_time(p_codigo text, p_jogador uuid, p_posicao text default null, p_numero int default null, p_categoria text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_time uuid; v_cat text;
begin
  if not public.eh_responsavel(p_jogador) then
    raise exception 'Você só pode colocar no time os seus jogadores.';
  end if;
  select id into v_time from times where codigo = upper(trim(p_codigo));
  if v_time is null then raise exception 'Código de time não encontrado. Confira com o técnico.'; end if;
  select categoria into v_cat from time_categorias where time_id = v_time and categoria = p_categoria;
  insert into jogador_times (jogador_id, time_id, posicao, numero_camisa, status, aprovado_por_responsavel, categoria)
  values (p_jogador, v_time, p_posicao, p_numero, 'ativo', auth.uid(), v_cat)
  on conflict (jogador_id, time_id) do update
    set status = 'ativo', aprovado_por_responsavel = auth.uid(),
        posicao = coalesce(excluded.posicao, jogador_times.posicao),
        numero_camisa = coalesce(excluded.numero_camisa, jogador_times.numero_camisa),
        categoria = coalesce(excluded.categoria, jogador_times.categoria);
  return v_time;
end $$;
revoke execute on function public.entrar_no_time(text, uuid, text, int, text) from anon, public;
grant execute on function public.entrar_no_time(text, uuid, text, int, text) to authenticated;
