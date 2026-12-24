-- Elenco do técnico, telefone do responsável, aniversário e convocação.
-- Dados sensíveis (telefone, aniversário) ficam numa tabela só do dono do time — nunca em time_colegas, que as famílias veem.

-- 1. Ficha do atleta no time (uma por atleta do app ou por nome da súmula)
create table if not exists public.ficha_atleta (
  id uuid primary key default gen_random_uuid(),
  time_id uuid not null references public.times (id) on delete cascade,
  jogador_id uuid references public.jogadores (id) on delete cascade,
  colega_id uuid references public.time_colegas (id) on delete cascade,
  posicoes text[] not null default '{}',
  numero int check (numero between 0 and 99),
  categoria text,
  aniversario text check (aniversario ~ '^[0-1][0-9]-[0-3][0-9]$'),  -- MM-DD, sem o ano (só para atletas da súmula)
  telefone text check (length(telefone) <= 20),                     -- telefone do responsável
  atualizado_em timestamptz not null default now(),
  check ((jogador_id is null) <> (colega_id is null))
);
create unique index if not exists ficha_atleta_jogador on public.ficha_atleta (time_id, jogador_id) where jogador_id is not null;
create unique index if not exists ficha_atleta_colega on public.ficha_atleta (time_id, colega_id) where colega_id is not null;
alter table public.ficha_atleta enable row level security;
drop policy if exists "dono do time cuida da ficha" on public.ficha_atleta;
create policy "dono do time cuida da ficha" on public.ficha_atleta for all
  using (public.eh_dono_time(time_id)) with check (public.eh_dono_time(time_id));
drop policy if exists "família vê e edita a ficha do seu atleta" on public.ficha_atleta;
create policy "família vê e edita a ficha do seu atleta" on public.ficha_atleta for all
  using (jogador_id is not null and public.eh_responsavel(jogador_id))
  with check (jogador_id is not null and public.eh_responsavel(jogador_id));
grant select, insert, update, delete on public.ficha_atleta to authenticated;

-- 2. Convocação de um jogo
create table if not exists public.convocacoes (
  jogo_id uuid primary key references public.jogos (id) on delete cascade,
  chegada text check (chegada ~ '^[0-2][0-9]:[0-5][0-9]$'),
  observacao text check (length(observacao) <= 300),
  convocados jsonb not null default '[]'::jsonb,   -- [{chave, nome, numero}]
  atualizado_em timestamptz not null default now()
);
alter table public.convocacoes enable row level security;
drop policy if exists "dono do time convoca" on public.convocacoes;
create policy "dono do time convoca" on public.convocacoes for all
  using (exists (select 1 from jogos j where j.id = jogo_id and public.eh_dono_time(j.time_id)))
  with check (exists (select 1 from jogos j where j.id = jogo_id and public.eh_dono_time(j.time_id)));
grant select, insert, update, delete on public.convocacoes to authenticated;

-- 3. Entrar no time agora leva o telefone do responsável (a família informa no convite)
drop function if exists public.entrar_no_time(text, uuid, text, int, text);
create or replace function public.entrar_no_time(p_codigo text, p_jogador uuid, p_posicao text default null, p_numero int default null,
                                                 p_categoria text default null, p_telefone text default null)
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
  if nullif(trim(p_telefone), '') is not null then
    insert into ficha_atleta (time_id, jogador_id, telefone, categoria) values (v_time, p_jogador, left(trim(p_telefone), 20), v_cat)
    on conflict (time_id, jogador_id) where jogador_id is not null do update set telefone = excluded.telefone, atualizado_em = now();
  end if;
  return v_time;
end $$;
revoke execute on function public.entrar_no_time(text, uuid, text, int, text, text) from anon, public;
grant execute on function public.entrar_no_time(text, uuid, text, int, text, text) to authenticated;

-- 4. Elenco para o técnico: atletas do app (foto, apelido, dia/mês do aniversário, telefone) + nomes da súmula.
create or replace function public.elenco_completo_do_time(p_time uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_dono_time(p_time) then raise exception 'Só o técnico do time vê o elenco completo.'; end if;
  return coalesce((
    select jsonb_agg(a order by a ->> 'nome') from (
      select jsonb_build_object(
        'chave', j.id, 'jogador_id', j.id, 'colega_id', null, 'nome', j.nome, 'apelido', j.apelido, 'foto_url', j.foto_url,
        'categoria', coalesce(f.categoria, v.categoria), 'numero', coalesce(f.numero, v.numero_camisa),
        'posicoes', coalesce(nullif(f.posicoes, '{}'), case when v.posicao is null then '{}'::text[] else array[v.posicao] end),
        'aniversario', to_char(j.data_nascimento, 'MM-DD'), 'telefone', f.telefone, 'no_app', true) a
      from jogador_times v join jogadores j on j.id = v.jogador_id
      left join ficha_atleta f on f.time_id = v.time_id and f.jogador_id = j.id
      where v.time_id = p_time and v.status = 'ativo'
      union all
      select jsonb_build_object(
        'chave', 'c:' || c.id, 'jogador_id', null, 'colega_id', c.id, 'nome', c.nome, 'apelido', null, 'foto_url', null,
        'categoria', f.categoria, 'numero', coalesce(f.numero, c.numero),
        'posicoes', coalesce(nullif(f.posicoes, '{}'), case when c.posicao is null then '{}'::text[] else array[c.posicao] end),
        'aniversario', f.aniversario, 'telefone', f.telefone, 'no_app', false)
      from time_colegas c left join ficha_atleta f on f.time_id = c.time_id and f.colega_id = c.id
      where c.time_id = p_time
    ) s), '[]'::jsonb);
end $$;
revoke all on function public.elenco_completo_do_time(uuid) from public, anon;
grant execute on function public.elenco_completo_do_time(uuid) to authenticated;

-- 5. Foto de perfil visível ao técnico do time (só a foto de perfil, não a capa nem outras fotos)
drop policy if exists "tecnico ve foto de perfil do elenco" on storage.objects;
create policy "tecnico ve foto de perfil do elenco" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and exists (
    select 1 from public.jogadores j join public.jogador_times v on v.jogador_id = j.id and v.status = 'ativo'
    where j.foto_url = storage.objects.name and public.eh_dono_time(v.time_id)));
