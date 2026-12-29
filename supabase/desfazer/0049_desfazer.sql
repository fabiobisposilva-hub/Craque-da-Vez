-- Desfaz 0049: volta o código do time e o vínculo como eram antes. Não mexe em dados.
begin;
drop trigger if exists vinculo_nao_troca on public.jogador_times;
drop function if exists public.vinculo_nao_troca();
alter table public.times alter column codigo set default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6));
drop function if exists public.time_pelo_codigo(text);
drop function if exists public.eh_codigo_de_time(text);
CREATE OR REPLACE FUNCTION public.entrar_no_time(p_codigo text, p_jogador uuid, p_posicao text DEFAULT NULL::text, p_numero integer DEFAULT NULL::integer, p_categoria text DEFAULT NULL::text, p_telefone text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if nullif(trim(p_telefone), '') is not null then
    insert into ficha_atleta (time_id, jogador_id, telefone, categoria) values (v_time, p_jogador, left(trim(p_telefone), 20), v_cat)
    on conflict (time_id, jogador_id) where jogador_id is not null do update set telefone = excluded.telefone, atualizado_em = now();
  end if;
  return v_time;
end $function$
;
CREATE OR REPLACE FUNCTION public.time_pelo_codigo(p_codigo text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'nome', t.nome, 'modalidade', t.modalidade, 'cor', t.cor, 'escudo_url', t.escudo_url,
    'tecnico', split_part(coalesce(u.nome, ''), ' ', 1),
    'categorias', coalesce((select jsonb_agg(c.categoria order by c.categoria) from time_categorias c where c.time_id = t.id), '[]'::jsonb))
  from times t left join usuarios u on u.id = t.dono_id
  where auth.uid() is not null and upper(t.codigo) = upper(trim(p_codigo))
  limit 1
$function$
;
CREATE OR REPLACE FUNCTION public.eh_codigo_de_time(p_codigo text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from times where tipo = 'tecnico' and upper(codigo) = upper(trim(p_codigo)))
$function$
;
revoke execute on function public.time_pelo_codigo(text) from public, anon;
revoke execute on function public.eh_codigo_de_time(text) from public, anon;
revoke execute on function public.entrar_no_time(text, uuid, text, integer, text, text) from public, anon;
grant execute on function public.time_pelo_codigo(text) to authenticated;
grant execute on function public.eh_codigo_de_time(text) to authenticated;
grant execute on function public.entrar_no_time(text, uuid, text, integer, text, text) to authenticated;
drop function if exists public.anotar_codigo_errado(text);
drop function if exists public.codigo_bloqueado();
-- a tabela tentativas_codigo fica (sem efeito); apague à mão se quiser: drop table public.tentativas_codigo;
commit;
