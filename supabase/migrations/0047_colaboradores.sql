-- Fase 3: colaboradores do técnico (até 6 por time).
-- Colaborador lança e edita jogos, escalação, elenco (sem dados da família), campeonatos e prêmios.
-- Só o dono exclui jogo/campeonato/time, convida ou remove colaboradores, convoca e vê o acompanhamento.
-- Nada é apagado nem convertido. Desfazer: supabase/desfazer/0047_desfazer.sql

create table if not exists public.time_colaboradores (
  time_id uuid not null references public.times (id) on delete cascade,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  status text not null default 'ativo' check (status in ('ativo', 'removido')),
  convidado_por uuid references public.usuarios (id) on delete set null,
  entrou_em timestamptz not null default now(),
  removido_em timestamptz,
  primary key (time_id, usuario_id)
);
alter table public.time_colaboradores enable row level security;

create table if not exists public.convites_colaborador (
  codigo text primary key default replace(gen_random_uuid()::text, '-', ''),
  time_id uuid not null references public.times (id) on delete cascade,
  criado_por uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '7 days',
  usado_por uuid references public.usuarios (id) on delete set null,
  usado_em timestamptz,
  cancelado boolean not null default false
);
alter table public.convites_colaborador enable row level security;
create index if not exists convites_colaborador_time on public.convites_colaborador (time_id);

-- Quem é colaborador ativo do time (efeito imediato: conferido a cada pedido)
create or replace function public.eh_colaborador_time(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from time_colaboradores c join times tm on tm.id = c.time_id
                 where c.time_id = t and c.usuario_id = auth.uid() and c.status = 'ativo' and tm.tipo = 'tecnico')
$$;
-- Dono ou colaborador ativo
create or replace function public.pode_cuidar_time(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_dono_time(t) or public.eh_colaborador_time(t)
$$;

-- O colaborador vê a própria linha; o dono vê as do time. Escrita só pelas funções abaixo.
create policy "ver colaboradores" on public.time_colaboradores for select
  using (usuario_id = auth.uid() or public.eh_dono_time(time_id));
create policy "dono vê convites" on public.convites_colaborador for select
  using (public.eh_dono_time(time_id));

-- Registro de quem editou o jogo
alter table public.jogos add column if not exists editado_por uuid references public.usuarios (id) on delete set null;
alter table public.jogos add column if not exists editado_em timestamptz;

create or replace function public.marcar_edicao_jogo() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and (to_jsonb(new) - 'editado_por' - 'editado_em') is distinct from (to_jsonb(old) - 'editado_por' - 'editado_em') then
    new.editado_por := auth.uid();
    new.editado_em := now();
  end if;
  return new;
end $$;
drop trigger if exists marcar_edicao_jogo on public.jogos;
create trigger marcar_edicao_jogo before update on public.jogos for each row execute function public.marcar_edicao_jogo();

-- ===== Troca "dono do time" por "dono ou colaborador" onde a tabela da Fase 3 libera =====
do $$
declare f text; d text; r record;
begin
  -- funções: editar_jogo, pode_editar_jogo, pode_lancar_gol, elenco_do_time e as travas de time do técnico
  foreach f in array array['editar_jogo', 'pode_editar_jogo', 'pode_lancar_gol', 'elenco_do_time', 'so_tecnico_altera', 'so_tecnico_altera_elenco'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname = f and p.pronamespace = 'public'::regnamespace;
    execute replace(d, 'eh_dono_time(', 'pode_cuidar_time(');
  end loop;
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname = 'lancar_jogo' and p.pronamespace = 'public'::regnamespace;
  execute replace(replace(d, 'eh_dono_time(', 'pode_cuidar_time('), 'v_time.dono_id = auth.uid()', 'public.pode_cuidar_time(v_time.id)');

  -- regras de acesso (entrar e sair do time continuam só do dono)
  for r in select tablename, policyname, qual, with_check from pg_policies
           where schemaname = 'public' and (tablename, policyname) in (
             ('time_categorias', 'editar categorias do time'), ('jogador_times', 'ver elenco'), ('jogador_times', 'editar vínculo'),
             ('campeonatos', 'editar campeonato'), ('jogo_participacoes', 'ver participações'),
             ('time_colegas', 'cadastrar colega'), ('time_colegas', 'editar colega'), ('time_colegas', 'remover colega'),
             ('premios', 'dar prêmio'), ('premios', 'tirar prêmio'), ('premios', 'ver prêmios'), ('gols', 'ver gols')) loop
    execute format('alter policy %I on public.%I', r.policyname, r.tablename)
      || coalesce(' using (' || replace(r.qual, 'eh_dono_time(', 'pode_cuidar_time(') || ')', '')
      || coalesce(' with check (' || replace(r.with_check, 'eh_dono_time(', 'pode_cuidar_time(') || ')', '');
  end loop;
end $$;

-- Ver o time (jogos, campeonatos, colegas, categorias) também vale para o colaborador
create or replace function public.pode_ver_time(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_dono_time(t) or public.eh_membro_do_time(t) or public.eh_colaborador_time(t)
$$;

-- Elenco completo: colaborador recebe sem telefone, aniversário e foto (dados que a família deu ao técnico)
create or replace function public.elenco_completo_do_time(p_time uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare dono boolean := public.eh_dono_time(p_time);
begin
  if not (dono or public.eh_colaborador_time(p_time)) then raise exception 'Só o técnico do time vê o elenco completo.'; end if;
  return coalesce((
    select jsonb_agg(a order by a ->> 'nome') from (
      select jsonb_build_object(
        'chave', j.id, 'jogador_id', j.id, 'colega_id', null, 'nome', j.nome, 'apelido', j.apelido,
        'foto_url', case when dono then j.foto_url end,
        'categoria', coalesce(f.categoria, v.categoria), 'numero', coalesce(f.numero, v.numero_camisa),
        'posicoes', coalesce(nullif(f.posicoes, '{}'), case when v.posicao is null then '{}'::text[] else array[v.posicao] end),
        'aniversario', case when dono then to_char(j.data_nascimento, 'MM-DD') end, 'telefone', case when dono then f.telefone end, 'no_app', true) a
      from jogador_times v join jogadores j on j.id = v.jogador_id
      left join ficha_atleta f on f.time_id = v.time_id and f.jogador_id = j.id
      where v.time_id = p_time and v.status = 'ativo'
      union all
      select jsonb_build_object(
        'chave', 'c:' || c.id, 'jogador_id', null, 'colega_id', c.id, 'nome', c.nome, 'apelido', null, 'foto_url', null,
        'categoria', f.categoria, 'numero', coalesce(f.numero, c.numero),
        'posicoes', coalesce(nullif(f.posicoes, '{}'), case when c.posicao is null then '{}'::text[] else array[c.posicao] end),
        'aniversario', case when dono then f.aniversario end, 'telefone', case when dono then f.telefone end, 'no_app', false)
      from time_colegas c left join ficha_atleta f on f.time_id = c.time_id and f.colega_id = c.id
      where c.time_id = p_time
    ) s), '[]'::jsonb);
end $$;

-- Colaborador ajusta número, posições e categoria da ficha, sem ver nem tocar telefone e aniversário
create or replace function public.salvar_ficha_basica(p_time uuid, p_jogador uuid, p_colega uuid, p_numero int, p_posicoes text[], p_categoria text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.pode_cuidar_time(p_time) then raise exception 'Você não cuida deste time.'; end if;
  if (p_jogador is null) = (p_colega is null) then raise exception 'Informe o atleta.'; end if;
  if p_jogador is not null and not exists (select 1 from jogador_times where time_id = p_time and jogador_id = p_jogador and status = 'ativo') then
    raise exception 'Atleta fora do elenco.'; end if;
  if p_colega is not null and not exists (select 1 from time_colegas where time_id = p_time and id = p_colega) then
    raise exception 'Atleta fora do elenco.'; end if;
  select id into v_id from ficha_atleta where time_id = p_time and (jogador_id = p_jogador or colega_id = p_colega);
  if v_id is null then
    insert into ficha_atleta (time_id, jogador_id, colega_id, numero, posicoes, categoria)
    values (p_time, p_jogador, p_colega, p_numero, coalesce(p_posicoes, '{}'), p_categoria);
  else
    update ficha_atleta set numero = p_numero, posicoes = coalesce(p_posicoes, '{}'), categoria = p_categoria, atualizado_em = now() where id = v_id;
  end if;
end $$;

-- Excluir campeonato de time do técnico: só o dono
create or replace function public.excluir_campeonato(p_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare c campeonatos; v_jogos int;
begin
  select * into c from campeonatos where id = p_id;
  if c.id is null then raise exception 'Campeonato não encontrado.'; end if;
  if public.time_do_tecnico(c.time_id) then
    if not public.eh_dono_time(c.time_id) then raise exception 'Só o técnico dono do time exclui campeonatos.'; end if;
  elsif not (c.criado_por = auth.uid() or public.eh_dono_time(c.time_id) or public.eh_familia_do_time(c.time_id)) then
    raise exception 'Você não pode excluir este campeonato.';
  end if;
  update jogos set tipo = 'amistoso', campeonato_id = null, fase = null where campeonato_id = c.id;
  get diagnostics v_jogos = row_count;
  delete from campeonatos where id = c.id;
  return v_jogos;
end $$;

-- Editar jogo: marca quem editou também quando só as participações mudam
do $$
declare d text;
begin
  select replace(pg_get_functiondef(p.oid), chr(13), '') into d from pg_proc p where p.proname = 'editar_jogo' and p.pronamespace = 'public'::regnamespace;
  d := replace(d, '  v_tecnico boolean;', '  v_tecnico boolean;' || chr(10) || '  v_antes jsonb;');
  d := replace(d, '  -- Refaz as participações', '  v_antes := (select jsonb_agg(to_jsonb(x) order by x.jogador_id) from jogo_participacoes x where x.jogo_id = g.id);' || chr(10) || '  -- Refaz as participações');
  d := replace(d, '  return g.id;' || chr(10) || 'end',
    '  if v_antes is distinct from (select jsonb_agg(to_jsonb(x) order by x.jogador_id) from jogo_participacoes x where x.jogo_id = g.id) then' || chr(10)
    || '    update jogos set editado_por = auth.uid(), editado_em = now() where id = g.id;' || chr(10) || '  end if;' || chr(10) || '  return g.id;' || chr(10) || 'end');
  if d not like '%v_antes is distinct%' then raise exception 'editar_jogo: trecho não encontrado'; end if;
  execute d;
end $$;

-- ===== Convites =====
create or replace function public.criar_convite_colaborador(p_time uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_codigo text; v_usados int;
begin
  perform 1 from times where id = p_time and tipo = 'tecnico' and dono_id = auth.uid() for update;
  if not found then raise exception 'Só o técnico dono do time convida colaboradores.'; end if;
  select (select count(*) from time_colaboradores where time_id = p_time and status = 'ativo')
       + (select count(*) from convites_colaborador where time_id = p_time and not cancelado and usado_por is null and expira_em > now())
    into v_usados;
  if v_usados >= 6 then raise exception 'O time já tem 6 colaboradores ou convites pendentes. Remova alguém ou cancele um convite.'; end if;
  insert into convites_colaborador (time_id) values (p_time) returning codigo into v_codigo;
  return v_codigo;
end $$;

create or replace function public.cancelar_convite_colaborador(p_codigo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update convites_colaborador set cancelado = true
  where codigo = p_codigo and usado_por is null and public.eh_dono_time(time_id);
  if not found then raise exception 'Convite não encontrado.'; end if;
end $$;

-- O que a pessoa vê ao abrir o link (sem dados de atletas)
create or replace function public.ver_convite_colaborador(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c convites_colaborador; t times; v_dono text;
begin
  select * into c from convites_colaborador where codigo = p_codigo;
  if c.codigo is null then return jsonb_build_object('situacao', 'invalido'); end if;
  select * into t from times where id = c.time_id;
  select split_part(coalesce(nome, ''), ' ', 1) into v_dono from usuarios where id = t.dono_id;
  return jsonb_build_object(
    'situacao', case when c.cancelado then 'cancelado' when c.usado_por is not null then 'usado' when c.expira_em <= now() then 'vencido'
                     when t.dono_id = auth.uid() then 'dono' when public.eh_colaborador_time(t.id) then 'ja_colabora' else 'valido' end,
    'time', t.nome, 'escudo_url', t.escudo_url, 'cor', t.cor, 'modalidade', t.modalidade, 'tecnico', v_dono, 'expira_em', c.expira_em);
end $$;

create or replace function public.aceitar_convite_colaborador(p_codigo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c convites_colaborador; u usuarios; v_ativos int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para aceitar o convite.'; end if;
  select * into c from convites_colaborador where codigo = p_codigo for update;
  if c.codigo is null or c.cancelado then raise exception 'Este convite não vale mais. Peça um novo ao técnico.'; end if;
  if c.usado_por is not null then raise exception 'Este convite já foi usado. Cada convite vale para uma pessoa.'; end if;
  if c.expira_em <= now() then raise exception 'Este convite venceu. Peça um novo ao técnico.'; end if;
  perform 1 from times where id = c.time_id and tipo = 'tecnico' for update;
  if not found then raise exception 'Time não encontrado.'; end if;
  if public.eh_dono_time(c.time_id) then raise exception 'Você já é o técnico deste time.'; end if;
  select * into u from usuarios where id = auth.uid();
  if not (case when u.data_nascimento is not null then u.data_nascimento <= current_date - interval '18 years'
               else exists (select 1 from consentimentos where usuario_id = auth.uid() and tipo = 'maior_18' and revogado_em is null) end) then
    raise exception 'Só maiores de 18 anos podem ser colaboradores.';
  end if;
  select count(*) into v_ativos from time_colaboradores where time_id = c.time_id and status = 'ativo' and usuario_id <> auth.uid();
  if v_ativos >= 6 then raise exception 'O time já tem 6 colaboradores.'; end if;
  insert into time_colaboradores (time_id, usuario_id, convidado_por) values (c.time_id, auth.uid(), c.criado_por)
  on conflict (time_id, usuario_id) do update set status = 'ativo', entrou_em = now(), removido_em = null, convidado_por = excluded.convidado_por;
  update convites_colaborador set usado_por = auth.uid(), usado_em = now() where codigo = c.codigo;
  return c.time_id;
end $$;

-- O dono remove qualquer um; o colaborador pode sair sozinho. Efeito imediato.
create or replace function public.remover_colaborador(p_time uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.eh_dono_time(p_time) or p_usuario = auth.uid()) then raise exception 'Só o técnico dono do time remove colaboradores.'; end if;
  update time_colaboradores set status = 'removido', removido_em = now() where time_id = p_time and usuario_id = p_usuario and status = 'ativo';
end $$;

-- Lista para a tela do time: nomes (primeiro nome) dos colaboradores; convites pendentes só para o dono
create or replace function public.colaboradores_do_time(p_time uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare dono boolean := public.eh_dono_time(p_time);
begin
  if not (dono or public.eh_colaborador_time(p_time)) then raise exception 'Sem acesso.'; end if;
  return jsonb_build_object(
    'colaboradores', coalesce((select jsonb_agg(jsonb_build_object('usuario_id', c.usuario_id, 'nome', coalesce(nullif(trim(u.nome), ''), 'Colaborador'), 'entrou_em', c.entrou_em) order by c.entrou_em)
                               from time_colaboradores c join usuarios u on u.id = c.usuario_id where c.time_id = p_time and c.status = 'ativo'), '[]'),
    'convites', case when dono then coalesce((select jsonb_agg(jsonb_build_object('codigo', codigo, 'expira_em', expira_em) order by criado_em)
                               from convites_colaborador where time_id = p_time and not cancelado and usado_por is null and expira_em > now()), '[]') else '[]' end);
end $$;

-- Times em que eu sou colaborador
create or replace function public.meus_times_colaborador() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.time_id from time_colaboradores c join times t on t.id = c.time_id
  where c.usuario_id = auth.uid() and c.status = 'ativo' and t.tipo = 'tecnico'
$$;

-- Quem lançou e quem editou (primeiro nome), para quem vê o time
create or replace function public.autores_do_jogo(p_jogo uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'lancado', (select split_part(nome, ' ', 1) from usuarios where id = g.lancado_por),
    'editado', case when g.editado_por is distinct from g.lancado_por then (select split_part(nome, ' ', 1) from usuarios where id = g.editado_por) end,
    'editado_em', g.editado_em)
  from jogos g where g.id = p_jogo and public.pode_ver_time(g.time_id)
$$;

revoke execute on function public.criar_convite_colaborador(uuid), public.cancelar_convite_colaborador(text), public.ver_convite_colaborador(text),
  public.aceitar_convite_colaborador(text), public.remover_colaborador(uuid, uuid), public.colaboradores_do_time(uuid), public.meus_times_colaborador(),
  public.autores_do_jogo(uuid), public.salvar_ficha_basica(uuid, uuid, uuid, int, text[], text) from anon;
