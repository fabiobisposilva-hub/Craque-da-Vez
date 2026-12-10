-- =====================================================================
-- 0033 Seguir o atleta (amigos, colegas, grupos)
-- Um link fixo por atleta; quem abre pede para seguir; o responsável aprova.
-- O seguidor vê só o perfil_publico (apelido, categoria, times e números):
-- nada de foto, nome completo, nascimento, local ou horário dos jogos.
-- =====================================================================

create table if not exists public.links_seguir (
  jogador_id uuid primary key references public.jogadores (id) on delete cascade,
  codigo text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  ativo boolean not null default true,
  criado_por uuid not null default auth.uid() references public.usuarios (id),
  criado_em timestamptz not null default now()
);
alter table public.links_seguir enable row level security;
drop policy if exists "ver link de seguir" on public.links_seguir;
create policy "ver link de seguir" on public.links_seguir for select using (public.eh_responsavel(jogador_id));
grant select on public.links_seguir to authenticated;

create table if not exists public.pedidos_seguir (
  jogador_id uuid not null references public.jogadores (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (jogador_id, usuario_id)
);
alter table public.pedidos_seguir enable row level security;
drop policy if exists "ver pedidos de seguir" on public.pedidos_seguir;
create policy "ver pedidos de seguir" on public.pedidos_seguir for select
  using (public.eh_responsavel(jogador_id) or usuario_id = auth.uid());
grant select on public.pedidos_seguir to authenticated;
grant all on public.links_seguir, public.pedidos_seguir to service_role;

-- Link do atleta (cria na primeira vez; p_novo = true troca o código e invalida o anterior)
create or replace function public.link_de_seguir(p_jogador uuid, p_novo boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.eh_responsavel(p_jogador) then raise exception 'Só o responsável pelo atleta pode fazer isso.'; end if;
  insert into links_seguir (jogador_id, criado_por) values (p_jogador, auth.uid()) on conflict (jogador_id) do nothing;
  if p_novo then
    update links_seguir set codigo = upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)), ativo = true, criado_em = now()
     where jogador_id = p_jogador;
  else
    update links_seguir set ativo = true where jogador_id = p_jogador and not ativo;
  end if;
  select codigo into c from links_seguir where jogador_id = p_jogador;
  return c;
end $$;

create or replace function public.desligar_link_seguir(p_jogador uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_responsavel(p_jogador) then raise exception 'Só o responsável pelo atleta pode fazer isso.'; end if;
  update links_seguir set ativo = false where jogador_id = p_jogador;
end $$;

-- Quem abriu o link pede para seguir. Devolve o apelido e a situação: 'pedido', 'seguindo' ou 'familia'.
create or replace function public.pedir_para_seguir(p_codigo text)
returns table (apelido text, situacao text)
language plpgsql security definer set search_path = public as $$
declare l links_seguir; a text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  select * into l from links_seguir where codigo = upper(trim(p_codigo));
  if l.jogador_id is null or not l.ativo then raise exception 'Este link de seguir não vale mais. Peça um novo para a família do atleta.'; end if;
  select j.apelido into a from jogadores j where j.id = l.jogador_id;
  if public.eh_membro(l.jogador_id) then return query select a, 'familia'::text; return; end if;
  if exists (select 1 from seguidores_aprovados s where s.jogador_id = l.jogador_id and s.usuario_id = auth.uid()) then
    return query select a, 'seguindo'::text; return;
  end if;
  insert into pedidos_seguir (jogador_id, usuario_id) values (l.jogador_id, auth.uid()) on conflict do nothing;
  return query select a, 'pedido'::text;
end $$;

-- Para o responsável: pedidos pendentes e seguidores, com o nome de quem é
create or replace function public.seguidores_do_jogador(p_jogador uuid)
returns table (usuario_id uuid, nome text, situacao text, desde timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_responsavel(p_jogador) then raise exception 'Só o responsável pelo atleta pode ver.'; end if;
  return query
    select p.usuario_id, u.nome, 'pedido'::text, p.criado_em from pedidos_seguir p join usuarios u on u.id = p.usuario_id
     where p.jogador_id = p_jogador
    union all
    select s.usuario_id, u.nome, 'seguindo'::text, s.criado_em from seguidores_aprovados s join usuarios u on u.id = s.usuario_id
     where s.jogador_id = p_jogador
    order by 3, 4 desc;
end $$;

-- Aprovar, recusar ou remover
create or replace function public.decidir_seguidor(p_jogador uuid, p_usuario uuid, p_acao text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_responsavel(p_jogador) then raise exception 'Só o responsável pelo atleta pode fazer isso.'; end if;
  if p_acao = 'aprovar' then
    if not exists (select 1 from pedidos_seguir where jogador_id = p_jogador and usuario_id = p_usuario) then
      raise exception 'Esse pedido não existe mais.';
    end if;
    insert into seguidores_aprovados (jogador_id, usuario_id, aprovado_por) values (p_jogador, p_usuario, auth.uid())
      on conflict do nothing;
    delete from pedidos_seguir where jogador_id = p_jogador and usuario_id = p_usuario;
  elsif p_acao in ('recusar', 'remover') then
    delete from pedidos_seguir where jogador_id = p_jogador and usuario_id = p_usuario;
    delete from seguidores_aprovados where jogador_id = p_jogador and usuario_id = p_usuario;
  else
    raise exception 'Ação inválida.';
  end if;
end $$;

-- Para quem segue: deixar de seguir
create or replace function public.deixar_de_seguir(p_jogador uuid) returns void
language sql security definer set search_path = public as $$
  delete from pedidos_seguir where jogador_id = p_jogador and usuario_id = auth.uid();
  delete from seguidores_aprovados where jogador_id = p_jogador and usuario_id = auth.uid();
$$;

revoke all on function public.link_de_seguir(uuid, boolean), public.desligar_link_seguir(uuid), public.pedir_para_seguir(text),
  public.seguidores_do_jogador(uuid), public.decidir_seguidor(uuid, uuid, text), public.deixar_de_seguir(uuid) from public, anon;
grant execute on function public.link_de_seguir(uuid, boolean), public.desligar_link_seguir(uuid), public.pedir_para_seguir(text),
  public.seguidores_do_jogador(uuid), public.decidir_seguidor(uuid, uuid, text), public.deixar_de_seguir(uuid) to authenticated;
