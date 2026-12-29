-- Segurança (F2 e F14): entrar num time só com permissão.
-- F2: o código do time (6 letras) podia ser adivinhado por tentativa, e valia também
--     para os times particulares das famílias (que nunca mostram o código no app).
--     Agora: só códigos de time de TÉCNICO entram; cada conta tem até 20 códigos
--     errados por hora; times novos ganham código de 8 letras (os atuais continuam valendo).
-- F14: a família podia trocar o time do vínculo da criança (jogador_times.time_id)
--     para o time de outra pessoa. Agora essa troca é bloqueada pelo app.
-- Não muda nem apaga nenhum dado. Desfazer: supabase/desfazer/0049_desfazer.sql

-- 1. Tentativas de código erradas (só o banco lê e escreve)
create table if not exists public.tentativas_codigo (
  id bigserial primary key,
  usuario_id uuid not null,
  criado_em timestamptz not null default now()
);
create index if not exists tentativas_codigo_usuario on public.tentativas_codigo (usuario_id, criado_em);
alter table public.tentativas_codigo enable row level security;
revoke all on public.tentativas_codigo from anon, authenticated;

create or replace function public.codigo_bloqueado() returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 20 from tentativas_codigo
   where usuario_id = auth.uid() and criado_em > now() - interval '1 hour'
$$;

create or replace function public.anotar_codigo_errado(p_codigo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- código incompleto (a tela confere enquanto a pessoa digita) não conta
  if auth.uid() is null or length(trim(coalesce(p_codigo, ''))) < 6 then return; end if;
  insert into tentativas_codigo (usuario_id) values (auth.uid());
  delete from tentativas_codigo where criado_em < now() - interval '1 day';
end $$;

revoke execute on function public.codigo_bloqueado() from public, anon, authenticated;
revoke execute on function public.anotar_codigo_errado(text) from public, anon, authenticated;

-- 2. Prévia do time pelo código: só time de técnico, com limite
create or replace function public.time_pelo_codigo(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if auth.uid() is null then return null; end if;
  if public.codigo_bloqueado() then
    raise exception 'Muitas tentativas de código. Espere uma hora e tente de novo.';
  end if;
  select jsonb_build_object(
    'nome', t.nome, 'modalidade', t.modalidade, 'cor', t.cor, 'escudo_url', t.escudo_url,
    'tecnico', split_part(coalesce(u.nome, ''), ' ', 1),
    'categorias', coalesce((select jsonb_agg(c.categoria order by c.categoria) from time_categorias c where c.time_id = t.id), '[]'::jsonb))
    into r
    from times t left join usuarios u on u.id = t.dono_id
   where t.tipo = 'tecnico' and upper(t.codigo) = upper(trim(p_codigo))
   limit 1;
  if r is null then perform public.anotar_codigo_errado(p_codigo); end if;
  return r;
end $$;

-- 3. "Isto é código de time?" (tela Conta): com limite; código de convite da família não conta como erro
create or replace function public.eh_codigo_de_time(p_codigo text) returns boolean
language plpgsql security definer set search_path = public as $$
declare achou boolean;
begin
  if auth.uid() is null or public.codigo_bloqueado() then return false; end if;
  achou := exists (select 1 from times where tipo = 'tecnico' and upper(codigo) = upper(trim(p_codigo)));
  if not achou and not exists (select 1 from convites_responsavel where upper(codigo) = upper(trim(p_codigo))) then
    perform public.anotar_codigo_errado(p_codigo);
  end if;
  return achou;
end $$;

-- 4. Entrar no time pelo código: só time de técnico, com limite.
--    Código errado devolve vazio (em vez de erro) para a tentativa ficar anotada.
create or replace function public.entrar_no_time(p_codigo text, p_jogador uuid, p_posicao text default null, p_numero integer default null, p_categoria text default null, p_telefone text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_time uuid; v_cat text;
begin
  if not public.eh_responsavel(p_jogador) then
    raise exception 'Você só pode colocar no time os seus jogadores.';
  end if;
  if public.codigo_bloqueado() then
    raise exception 'Muitas tentativas de código. Espere uma hora e tente de novo.';
  end if;
  select id into v_time from times where tipo = 'tecnico' and codigo = upper(trim(p_codigo));
  if v_time is null then
    perform public.anotar_codigo_errado(p_codigo);
    return null;
  end if;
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
end $$;

revoke execute on function public.time_pelo_codigo(text) from public, anon;
revoke execute on function public.eh_codigo_de_time(text) from public, anon;
revoke execute on function public.entrar_no_time(text, uuid, text, integer, text, text) from public, anon;
grant execute on function public.time_pelo_codigo(text) to authenticated;
grant execute on function public.eh_codigo_de_time(text) to authenticated;
grant execute on function public.entrar_no_time(text, uuid, text, integer, text, text) to authenticated;

-- 5. Times novos: código de 8 letras (os códigos atuais não mudam)
alter table public.times alter column codigo set default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));

-- 6. F14: o vínculo não troca de time nem de atleta pelo app
create or replace function public.vinculo_nao_troca()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.time_id is distinct from old.time_id or new.jogador_id is distinct from old.jogador_id) then
    raise exception 'Não é possível trocar o time deste vínculo. Saia do time e entre no outro pelo código.';
  end if;
  return new;
end $$;
drop trigger if exists vinculo_nao_troca on public.jogador_times;
create trigger vinculo_nao_troca before update on public.jogador_times
  for each row execute function public.vinculo_nao_troca();
