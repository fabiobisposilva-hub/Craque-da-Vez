-- Craque da Vez: Modo Pro, fase 1.
-- Plano da conta (grátis/Pro), gols detalhados, conquistas, diário do atleta e torcida da família.
-- Não apaga nada. Todas as tabelas novas com RLS. As funções Pro são conferidas aqui no banco.
-- Pode rodar mais de uma vez.

-- ============ 1. Plano da conta ============
create table if not exists public.contas_plano (
  usuario_id uuid primary key references auth.users(id) on delete cascade,
  plano text not null default 'gratis' check (plano in ('gratis', 'pro')),
  valido_ate timestamptz,                -- vazio = sem prazo
  ativado_por uuid references auth.users(id) on delete set null,
  origem text not null default 'manual' check (origem in ('manual', 'pagamento')),
  atualizado_em timestamptz not null default now()
);
alter table public.contas_plano enable row level security;
drop policy if exists "ver meu plano" on public.contas_plano;
create policy "ver meu plano" on public.contas_plano for select
  using (usuario_id = auth.uid() or public.eh_admin());
-- sem política de escrita: só a função definir_plano (administrador) altera

create or replace function public.eh_pro_usuario(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from contas_plano where usuario_id = u and plano = 'pro' and (valido_ate is null or valido_ate > now()))
$$;

-- O Pro vale para todos os atletas da família: algum responsável (titular ou responsável) do atleta tem Pro válido
create or replace function public.familia_pro(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from jogador_responsaveis r
     where r.jogador_id = j and r.status = 'ativo' and r.papel in ('titular', 'responsavel')
       and public.eh_pro_usuario(r.usuario_id))
$$;

-- Liga/desliga o Pro de uma conta (só o administrador)
create or replace function public.definir_plano(p_usuario uuid, p_plano text, p_valido_ate timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Somente o administrador altera planos.'; end if;
  if p_plano not in ('gratis', 'pro') then raise exception 'Plano inválido.'; end if;
  insert into contas_plano (usuario_id, plano, valido_ate, ativado_por, origem, atualizado_em)
  values (p_usuario, p_plano, case when p_plano = 'pro' then p_valido_ate end, auth.uid(), 'manual', now())
  on conflict (usuario_id) do update
    set plano = excluded.plano, valido_ate = excluded.valido_ate, ativado_por = excluded.ativado_por,
        origem = 'manual', atualizado_em = now();
end $$;

-- Pagamento: preparado, mas DESLIGADO (uma linha só)
create table if not exists public.pagamento_config (
  id boolean primary key default true check (id),
  ligado boolean not null default false,
  provedor text check (provedor in ('mercadopago', 'stripe')),
  preco_centavos integer,
  atualizado_em timestamptz not null default now()
);
insert into public.pagamento_config (id) values (true) on conflict (id) do nothing;
alter table public.pagamento_config enable row level security;
drop policy if exists "ver config de pagamento" on public.pagamento_config;
create policy "ver config de pagamento" on public.pagamento_config for select using (auth.uid() is not null);
drop policy if exists "admin altera pagamento" on public.pagamento_config;
create policy "admin altera pagamento" on public.pagamento_config for update using (public.eh_admin()) with check (public.eh_admin());

-- ============ 2. Gols detalhados (para todos, grátis e Pro) ============
create table if not exists public.gols (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references public.jogos(id) on delete cascade,
  jogador_id uuid references public.jogadores(id) on delete cascade,     -- atleta do app
  nome text,                                                              -- ou nome da súmula (sem conta)
  tipo text check (tipo in ('pe_direito', 'pe_esquerdo', 'cabeca', 'falta', 'penalti', 'outro')),
  minuto integer check (minuto between 0 and 200),
  assistencia_jogador_id uuid references public.jogadores(id) on delete set null,
  assistencia_nome text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  check (jogador_id is not null or nullif(trim(nome), '') is not null)
);
create index if not exists gols_jogo on public.gols (jogo_id);
create index if not exists gols_jogador on public.gols (jogador_id);
alter table public.gols enable row level security;

drop policy if exists "ver gols" on public.gols;
create policy "ver gols" on public.gols for select using (
  public.eh_membro(jogador_id) or public.eh_membro(assistencia_jogador_id) or criado_por = auth.uid()
  or exists (select 1 from jogos g where g.id = gols.jogo_id and public.eh_dono_time(g.time_id)));

-- quem pode escrever: quem pode editar o jogo; gol de atleta do app só pela família dele ou pelo técnico do time;
-- gol só com nome (súmula) só pelo técnico do time
create or replace function public.pode_lancar_gol(p_jogo uuid, p_jogador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.pode_editar_jogo(p_jogo) and (
    exists (select 1 from jogos g where g.id = p_jogo and public.eh_dono_time(g.time_id))
    or (p_jogador is not null and public.eh_responsavel(p_jogador)))
$$;
drop policy if exists "lançar gol" on public.gols;
create policy "lançar gol" on public.gols for insert with check (public.pode_lancar_gol(jogo_id, jogador_id));
drop policy if exists "editar gol" on public.gols;
create policy "editar gol" on public.gols for update using (public.pode_lancar_gol(jogo_id, jogador_id)) with check (public.pode_lancar_gol(jogo_id, jogador_id));
drop policy if exists "apagar gol" on public.gols;
create policy "apagar gol" on public.gols for delete using (public.pode_lancar_gol(jogo_id, jogador_id));

-- ============ Funções de apoio às estatísticas ============
-- Jogo que conta nas estatísticas oficiais: não é treino/pelada, já aconteceu, não está em andamento e não foi substituído
create or replace function public.jogo_oficial(g public.jogos) returns boolean
language sql stable as $$
  select g.tipo not in ('treino', 'pelada') and g.substituido_por is null and g.data_hora <= now() and coalesce(g.encerrado, true)
$$;
-- Gols do atleta na disputa de pênaltis (como no app)
create or replace function public.gols_na_disputa(g public.jogos, j uuid) returns integer
language sql immutable as $$
  select case when coalesce(g.penaltis, false) and g.cobrancas is not null then
    (select count(*)::int from jsonb_array_elements(g.cobrancas) c
      where c->>'lado' = 'nos' and c->>'jogador_id' = j::text and c->>'resultado' = 'gol')
  else 0 end
$$;
-- "Acima da categoria" (igual ao app): na base, uma Sub maior que a natural; ou base jogando adulto
create or replace function public.jogou_acima(nascimento date, categoria text, temporada int) returns boolean
language sql immutable as $$
  select case
    when temporada - extract(year from nascimento)::int > public.fim_da_base() then false
    when categoria !~ '^Sub-[0-9]+$' then true
    else substring(categoria from 5)::int > greatest(temporada - extract(year from nascimento)::int, 5)
  end
$$;

create or replace function public.exigir_pro(j uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_membro(j) then raise exception 'Você não tem acesso a este atleta.'; end if;
  if not public.familia_pro(j) then raise exception 'PRO_NECESSARIO: esta função é do Modo Pro.'; end if;
end $$;

-- ============ 3. Card do craque (Pro) ============
create or replace function public.card_do_craque(p_jogador uuid, p_temporada int default extract(year from now())::int)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb; v record;
begin
  perform public.exigir_pro(p_jogador);
  select t.nome as time, jt.numero_camisa, jt.posicao, t.cor, t.escudo_url into v
    from jogador_times jt join times t on t.id = jt.time_id
   where jt.jogador_id = p_jogador and jt.status = 'ativo'
   order by (jt.fim is null) desc, jt.inicio desc nulls last, jt.criado_em desc limit 1;
  select jsonb_build_object(
    'jogos', count(*),
    'gols', coalesce(sum(p.gols + public.gols_na_disputa(g, p_jogador)), 0),
    'assistencias', coalesce(sum(p.assistencias), 0),
    'craque', count(*) filter (where p.craque_do_jogo)) into r
    from jogo_participacoes p join jogos g on g.id = p.jogo_id
   where p.jogador_id = p_jogador and public.jogo_oficial(g)
     and extract(year from g.data_hora at time zone 'America/Sao_Paulo') = p_temporada;
  return r || jsonb_build_object('time', v.time, 'numero', v.numero_camisa, 'posicao', v.posicao, 'cor', v.cor, 'escudo_url', v.escudo_url, 'temporada', p_temporada);
end $$;

-- ============ 4. Estatísticas avançadas (Pro) ============
create or replace function public.estatisticas_avancadas(p_jogador uuid, p_temporada int, p_time uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  nasc date; meses int[] := array[0,0,0,0,0,0,0,0,0,0,0,0];
  jogos int := 0; gols int := 0; assist int := 0; acima int := 0; seq int := 0; melhor int := 0;
  ant_jogos int; ant_gols int; ant_assist int; ext_jogos int; ext_gols int; tipos jsonb; l record;
begin
  perform public.exigir_pro(p_jogador);
  select data_nascimento into nasc from jogadores where id = p_jogador;
  for l in
    select g.data_hora, g.categoria, p.gols + public.gols_na_disputa(g, p_jogador) as gj, p.assistencias
      from jogo_participacoes p join jogos g on g.id = p.jogo_id
     where p.jogador_id = p_jogador and public.jogo_oficial(g) and (p_time is null or g.time_id = p_time)
       and extract(year from g.data_hora at time zone 'America/Sao_Paulo') = p_temporada
     order by g.data_hora
  loop
    jogos := jogos + 1; gols := gols + l.gj; assist := assist + l.assistencias;
    meses[extract(month from l.data_hora at time zone 'America/Sao_Paulo')::int] := meses[extract(month from l.data_hora at time zone 'America/Sao_Paulo')::int] + l.gj;
    if l.gj > 0 then seq := seq + 1; melhor := greatest(melhor, seq); else seq := 0; end if;
    if nasc is not null and public.jogou_acima(nasc, l.categoria, p_temporada) then acima := acima + 1; end if;
  end loop;

  select coalesce(jsonb_object_agg(t, n), '{}'::jsonb) into tipos from (
    select coalesce(x.tipo, 'sem_info') as t, count(*) as n
      from gols x join jogos g on g.id = x.jogo_id
     where x.jogador_id = p_jogador and public.jogo_oficial(g) and (p_time is null or g.time_id = p_time)
       and extract(year from g.data_hora at time zone 'America/Sao_Paulo') = p_temporada
     group by 1) s;

  select count(*), coalesce(sum(p.gols + public.gols_na_disputa(g, p_jogador)), 0), coalesce(sum(p.assistencias), 0)
    into ant_jogos, ant_gols, ant_assist
    from jogo_participacoes p join jogos g on g.id = p.jogo_id
   where p.jogador_id = p_jogador and public.jogo_oficial(g) and (p_time is null or g.time_id = p_time)
     and extract(year from g.data_hora at time zone 'America/Sao_Paulo') = p_temporada - 1;

  select count(*), coalesce(sum(p.gols), 0) into ext_jogos, ext_gols
    from jogo_participacoes p join jogos g on g.id = p.jogo_id
   where p.jogador_id = p_jogador and g.tipo in ('treino', 'pelada') and g.substituido_por is null and g.data_hora <= now()
     and (p_time is null or g.time_id = p_time)
     and extract(year from g.data_hora at time zone 'America/Sao_Paulo') = p_temporada;

  return jsonb_build_object(
    'temporada', p_temporada, 'jogos', jogos, 'gols', gols, 'assistencias', assist,
    'gols_por_jogo', case when jogos > 0 then round(gols::numeric / jogos, 2) else 0 end,
    'sequencia', melhor, 'acima', acima, 'gols_por_mes', to_jsonb(meses), 'tipos', tipos,
    'anterior', case when ant_jogos > 0 then jsonb_build_object('jogos', ant_jogos, 'gols', ant_gols, 'assistencias', ant_assist,
      'gols_por_jogo', round(ant_gols::numeric / ant_jogos, 2)) end,
    'extras', jsonb_build_object('jogos', ext_jogos, 'gols', ext_gols));
end $$;

-- ============ 5. Conquistas (Pro) ============
create table if not exists public.conquistas_def (
  id serial primary key,
  codigo text unique not null,
  nome text not null,
  descricao text not null,
  meta integer not null,
  ordem integer not null
);
alter table public.conquistas_def enable row level security;
drop policy if exists "ver conquistas" on public.conquistas_def;
create policy "ver conquistas" on public.conquistas_def for select using (auth.uid() is not null);
insert into public.conquistas_def (codigo, nome, descricao, meta, ordem) values
  ('primeiro_gol', 'Primeiro gol', 'Marcar o primeiro gol da temporada', 1, 1),
  ('gol_cabeca', 'Gol de cabeça', 'Marcar um gol de cabeça', 1, 2),
  ('dez_jogos', '10 jogos', 'Jogar 10 jogos na temporada', 10, 3),
  ('craque_3x', 'Craque do jogo 3x', 'Ser o craque do jogo 3 vezes', 3, 4),
  ('cinco_assist', '5 assistências', 'Dar 5 assistências na temporada', 5, 5),
  ('acima_categoria', 'Jogou acima da categoria', 'Jogar numa categoria acima da sua', 1, 6),
  ('hat_trick', 'Hat-trick', 'Fazer 3 gols num jogo', 3, 7),
  ('temporada_completa', 'Temporada completa', 'Jogar de fevereiro a dezembro', 2, 8)
on conflict (codigo) do update set nome = excluded.nome, descricao = excluded.descricao, meta = excluded.meta, ordem = excluded.ordem;

create table if not exists public.conquistas_atleta (
  jogador_id uuid not null references public.jogadores(id) on delete cascade,
  conquista_id integer not null references public.conquistas_def(id) on delete cascade,
  temporada integer not null,
  conquistada_em date not null,
  primary key (jogador_id, conquista_id, temporada)
);
alter table public.conquistas_atleta enable row level security;
drop policy if exists "ver conquistas do atleta" on public.conquistas_atleta;
create policy "ver conquistas do atleta" on public.conquistas_atleta for select
  using (public.eh_membro(jogador_id) and public.familia_pro(jogador_id));
-- sem política de escrita: só a função abaixo grava (calculado a partir dos jogos)

create or replace function public.conquistas_do_atleta(p_jogador uuid, p_temporada int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  nasc date; l record; d record;
  jogos int := 0; gols int := 0; assist int := 0; craques int := 0; maior int := 0; cabeca int := 0; acima int := 0;
  inicio boolean := false; fim boolean := false;
  quando jsonb := '{}'::jsonb; atual jsonb; saida jsonb := '[]'::jsonb;
begin
  perform public.exigir_pro(p_jogador);
  select data_nascimento into nasc from jogadores where id = p_jogador;
  for l in
    select g.id, (g.data_hora at time zone 'America/Sao_Paulo')::date as dia, g.categoria,
           p.gols + public.gols_na_disputa(g, p_jogador) as gj, p.assistencias, p.craque_do_jogo,
           (select count(*) from gols x where x.jogo_id = g.id and x.jogador_id = p_jogador and x.tipo = 'cabeca')::int as cab
      from jogo_participacoes p join jogos g on g.id = p.jogo_id
     where p.jogador_id = p_jogador and public.jogo_oficial(g)
       and extract(year from g.data_hora at time zone 'America/Sao_Paulo') = p_temporada
     order by g.data_hora
  loop
    jogos := jogos + 1; gols := gols + l.gj; assist := assist + l.assistencias; cabeca := cabeca + l.cab;
    if l.craque_do_jogo then craques := craques + 1; end if;
    maior := greatest(maior, l.gj);
    if nasc is not null and public.jogou_acima(nasc, l.categoria, p_temporada) then acima := acima + 1; end if;
    if extract(month from l.dia) <= 2 then inicio := true; end if;
    if extract(month from l.dia) = 12 then fim := true; end if;
    if gols >= 1 and not quando ? 'primeiro_gol' then quando := quando || jsonb_build_object('primeiro_gol', l.dia); end if;
    if cabeca >= 1 and not quando ? 'gol_cabeca' then quando := quando || jsonb_build_object('gol_cabeca', l.dia); end if;
    if jogos >= 10 and not quando ? 'dez_jogos' then quando := quando || jsonb_build_object('dez_jogos', l.dia); end if;
    if craques >= 3 and not quando ? 'craque_3x' then quando := quando || jsonb_build_object('craque_3x', l.dia); end if;
    if assist >= 5 and not quando ? 'cinco_assist' then quando := quando || jsonb_build_object('cinco_assist', l.dia); end if;
    if acima >= 1 and not quando ? 'acima_categoria' then quando := quando || jsonb_build_object('acima_categoria', l.dia); end if;
    if l.gj >= 3 and not quando ? 'hat_trick' then quando := quando || jsonb_build_object('hat_trick', l.dia); end if;
    if inicio and fim and not quando ? 'temporada_completa' then quando := quando || jsonb_build_object('temporada_completa', l.dia); end if;
  end loop;

  atual := jsonb_build_object('primeiro_gol', least(gols, 1), 'gol_cabeca', least(cabeca, 1), 'dez_jogos', least(jogos, 10),
    'craque_3x', least(craques, 3), 'cinco_assist', least(assist, 5), 'acima_categoria', least(acima, 1),
    'hat_trick', least(maior, 3), 'temporada_completa', (inicio::int + fim::int));

  for d in select * from conquistas_def order by ordem loop
    if quando ? d.codigo then
      insert into conquistas_atleta (jogador_id, conquista_id, temporada, conquistada_em)
      values (p_jogador, d.id, p_temporada, (quando->>d.codigo)::date)
      on conflict (jogador_id, conquista_id, temporada) do update set conquistada_em = excluded.conquistada_em;
    else
      -- se um jogo foi corrigido e a conquista deixou de valer, ela sai
      delete from conquistas_atleta where jogador_id = p_jogador and conquista_id = d.id and temporada = p_temporada;
    end if;
    saida := saida || jsonb_build_array(jsonb_build_object('codigo', d.codigo, 'nome', d.nome, 'descricao', d.descricao,
      'meta', d.meta, 'atual', coalesce((atual->>d.codigo)::int, 0), 'conquistada_em', quando->>d.codigo));
  end loop;
  return jsonb_build_object('temporada', p_temporada, 'conquistas', saida);
end $$;

-- ============ 6. Diário do atleta (Pro; só a família e a torcida leem) ============
create table if not exists public.diario (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references public.jogos(id) on delete cascade,
  jogador_id uuid not null references public.jogadores(id) on delete cascade,
  sentimento text check (sentimento in ('muito_bem', 'bem', 'normal', 'cansado')),
  aprendizado text check (char_length(aprendizado) <= 1000),
  momento text check (char_length(momento) <= 200),
  criado_por uuid not null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (jogo_id, jogador_id)
);
alter table public.diario enable row level security;
drop policy if exists "ler diário" on public.diario;
create policy "ler diário" on public.diario for select
  using (public.eh_membro(jogador_id) and public.familia_pro(jogador_id));
drop policy if exists "escrever diário" on public.diario;
create policy "escrever diário" on public.diario for insert
  with check (public.eh_responsavel(jogador_id) and public.familia_pro(jogador_id) and criado_por = auth.uid());
drop policy if exists "editar diário" on public.diario;
create policy "editar diário" on public.diario for update
  using (public.eh_responsavel(jogador_id) and public.familia_pro(jogador_id))
  with check (public.eh_responsavel(jogador_id) and public.familia_pro(jogador_id));
drop policy if exists "apagar diário" on public.diario;
create policy "apagar diário" on public.diario for delete using (public.eh_responsavel(jogador_id));

-- ============ 7. Torcida da família (Pro) ============
-- A torcida é o papel 'leitor' (já existia): vê tudo da família, não edita nada.
alter table public.consentimentos drop constraint if exists consentimentos_tipo_check;
alter table public.consentimentos add constraint consentimentos_tipo_check check (tipo = any (array[
  'maior_18', 'termos_uso', 'politica_privacidade', 'responsavel_legal', 'tratamento_dados_menor',
  'acesso_tecnico', 'visibilidade_perfil', 'torcida']));

-- Convite para a torcida só com o Pro
drop policy if exists "criar convite" on public.convites_responsavel;
create policy "criar convite" on public.convites_responsavel for insert
  with check (public.eh_responsavel(jogador_id) and criado_por = auth.uid() and (papel <> 'leitor' or public.familia_pro(jogador_id)));

-- Regras ao entrar/mudar na família: torcida só com Pro e só adulto; no máximo 4 responsáveis
create or replace function public.regras_da_familia() returns trigger
language plpgsql security definer set search_path = public as $$
declare nasc date;
begin
  if new.status = 'ativo' and new.papel = 'leitor'
     and (tg_op = 'INSERT' or old.papel <> 'leitor' or old.status <> 'ativo') then
    if not public.familia_pro(new.jogador_id) then
      raise exception 'A torcida da família faz parte do Modo Pro. Peça ao responsável para ativar o Pro.';
    end if;
    select data_nascimento into nasc from usuarios where id = new.usuario_id;
    if nasc is not null and nasc > (current_date - interval '18 years') then
      raise exception 'A torcida da família é só para adultos (18 anos ou mais).';
    end if;
  end if;
  if new.status = 'ativo' and new.papel in ('titular', 'responsavel')
     and (tg_op = 'INSERT' or old.papel not in ('titular', 'responsavel') or old.status <> 'ativo')
     and (select count(*) from jogador_responsaveis
           where jogador_id = new.jogador_id and status = 'ativo' and papel in ('titular', 'responsavel')
             and usuario_id <> new.usuario_id) >= 4 then
    raise exception 'O atleta já tem 4 responsáveis. Coloque esta pessoa na torcida (só ver) ou remova alguém.';
  end if;
  return new;
end $$;
drop trigger if exists regras_da_familia on public.jogador_responsaveis;
create trigger regras_da_familia before insert or update on public.jogador_responsaveis
  for each row execute function public.regras_da_familia();

-- Entrar e sair da torcida fica registrado nos consentimentos
create or replace function public.registrar_torcida() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('INSERT', 'UPDATE') and new.papel = 'leitor' and new.status = 'ativo'
     and (tg_op = 'INSERT' or old.papel <> 'leitor' or old.status <> 'ativo') then
    insert into consentimentos (usuario_id, jogador_id, tipo, valor, versao_documento)
    values (new.usuario_id, new.jogador_id, 'torcida', 'entrou (aprovado por ' || coalesce(new.aprovado_por::text, '?') || ')', 'modo-pro-1');
  elsif tg_op = 'DELETE' and old.papel = 'leitor' and old.status = 'ativo' then
    insert into consentimentos (usuario_id, jogador_id, tipo, valor, versao_documento, revogado_em)
    values (old.usuario_id, old.jogador_id, 'torcida', 'removido por ' || coalesce(auth.uid()::text, 'sistema'), 'modo-pro-1', now());
  elsif tg_op = 'UPDATE' and old.papel = 'leitor' and old.status = 'ativo' and (new.status <> 'ativo' or new.papel <> 'leitor') then
    insert into consentimentos (usuario_id, jogador_id, tipo, valor, versao_documento, revogado_em)
    values (old.usuario_id, old.jogador_id, 'torcida', 'saiu da torcida (' || new.status || '/' || new.papel || ') por ' || coalesce(auth.uid()::text, 'sistema'), 'modo-pro-1', now());
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists registrar_torcida on public.jogador_responsaveis;
create trigger registrar_torcida after insert or update or delete on public.jogador_responsaveis
  for each row execute function public.registrar_torcida();

-- Qualquer responsável pode tirar alguém da torcida (não só quem cadastrou)
create or replace function public.remover_da_torcida(p_jogador uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_responsavel(p_jogador) then raise exception 'Só um responsável pode tirar alguém da torcida.'; end if;
  if not exists (select 1 from jogador_responsaveis where jogador_id = p_jogador and usuario_id = p_usuario and papel = 'leitor') then
    raise exception 'Esta pessoa não está na torcida.';
  end if;
  delete from jogador_responsaveis where jogador_id = p_jogador and usuario_id = p_usuario and papel = 'leitor';
end $$;

-- Permissões de execução
revoke all on function public.definir_plano(uuid, text, timestamptz) from public, anon;
grant execute on function public.definir_plano(uuid, text, timestamptz) to authenticated;
grant execute on function public.familia_pro(uuid), public.card_do_craque(uuid, int), public.estatisticas_avancadas(uuid, int, uuid),
  public.conquistas_do_atleta(uuid, int), public.remover_da_torcida(uuid, uuid) to authenticated;
revoke execute on function public.card_do_craque(uuid, int), public.estatisticas_avancadas(uuid, int, uuid),
  public.conquistas_do_atleta(uuid, int), public.remover_da_torcida(uuid, uuid), public.familia_pro(uuid) from anon;
