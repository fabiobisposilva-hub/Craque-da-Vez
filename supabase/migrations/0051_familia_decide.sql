-- Privacidade (F3 e F4): a família decide.
-- F3: o técnico só vê o dia do aniversário (dia e mês) se a família marcar.
--     Vínculos que já existem continuam mostrando (a família aceitou isso ao entrar);
--     daqui para frente começa desmarcado. Só a família muda essa escolha.
-- F4: amigos que seguem (link de seguir) só veem foto do perfil, papel de parede e
--     fotos dos troféus se a família ligar. Começa desligado para todos.
--     A família (responsáveis e torcida da família) continua vendo tudo.
-- Não apaga nem muda dado existente. Desfazer: supabase/desfazer/0051_desfazer.sql

-- F3
alter table public.jogador_times add column if not exists mostra_aniversario boolean not null default true;
alter table public.jogador_times alter column mostra_aniversario set default false;
grant update (mostra_aniversario) on public.jogador_times to authenticated;

create or replace function public.so_familia_escolhe_aniversario()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.eh_responsavel(new.jogador_id) then
    if tg_op = 'INSERT' then new.mostra_aniversario := false;
    elsif new.mostra_aniversario is distinct from old.mostra_aniversario then
      raise exception 'Só a família escolhe se o técnico vê o aniversário.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists so_familia_escolhe_aniversario on public.jogador_times;
create trigger so_familia_escolhe_aniversario before insert or update on public.jogador_times
  for each row execute function public.so_familia_escolhe_aniversario();

CREATE OR REPLACE FUNCTION public.elenco_completo_do_time(p_time uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
        'aniversario', case when dono and v.mostra_aniversario then to_char(j.data_nascimento, 'MM-DD') end, 'telefone', case when dono then f.telefone end, 'no_app', true) a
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
end $function$
;

drop function if exists public.entrar_no_time(text, uuid, text, integer, text, text);
CREATE OR REPLACE FUNCTION public.entrar_no_time(p_codigo text, p_jogador uuid, p_posicao text DEFAULT NULL::text, p_numero integer DEFAULT NULL::integer, p_categoria text DEFAULT NULL::text, p_telefone text DEFAULT NULL::text, p_aniversario boolean DEFAULT false)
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
  if public.codigo_bloqueado() then
    raise exception 'Muitas tentativas de código. Espere uma hora e tente de novo.';
  end if;
  select id into v_time from times where tipo = 'tecnico' and codigo = upper(trim(p_codigo));
  if v_time is null then
    perform public.anotar_codigo_errado(p_codigo);
    return null;
  end if;
  select categoria into v_cat from time_categorias where time_id = v_time and categoria = p_categoria;
  insert into jogador_times (jogador_id, time_id, posicao, numero_camisa, status, aprovado_por_responsavel, categoria, mostra_aniversario)
  values (p_jogador, v_time, p_posicao, p_numero, 'ativo', auth.uid(), v_cat, coalesce(p_aniversario, false))
  on conflict (jogador_id, time_id) do update
    set status = 'ativo', aprovado_por_responsavel = auth.uid(), mostra_aniversario = coalesce(p_aniversario, false),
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
revoke execute on function public.entrar_no_time(text, uuid, text, integer, text, text, boolean) from public, anon;
grant execute on function public.entrar_no_time(text, uuid, text, integer, text, text, boolean) to authenticated;

-- F4
alter table public.jogadores add column if not exists amigos_veem_fotos boolean not null default false;
grant update (amigos_veem_fotos) on public.jogadores to authenticated;

CREATE OR REPLACE FUNCTION public.perfil_seguido(p_jogador uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb; jj jogadores; fotos boolean;
begin
  if not (public.segue_aprovado(p_jogador) or public.eh_membro(p_jogador)) then
    raise exception 'Você não segue este atleta.';
  end if;
  select * into jj from jogadores where id = p_jogador;
  -- amigos que seguem só veem fotos se a família ligou (F4); a família vê sempre
  fotos := jj.amigos_veem_fotos or public.eh_membro(p_jogador);

  with jogos_dele as (
    select g.id, g.data_hora, g.adversario, g.gols_pro, g.gols_contra, g.resultado, g.penaltis, g.penaltis_pro, g.penaltis_contra,
           g.fase, g.time_id, g.campeonato_id, p.gols, p.assistencias, p.craque_do_jogo
      from jogos g join jogo_participacoes p on p.jogo_id = g.id and p.jogador_id = p_jogador
     where g.substituido_por is null and g.encerrado and g.data_hora <= now() and g.tipo not in ('treino', 'pelada')
  ), camps as (
    select distinct c.* from campeonatos c
     where c.id in (select campeonato_id from jogos_dele)
        or c.time_id in (select time_id from jogador_times where jogador_id = p_jogador)
  )
  select jsonb_build_object(
    'id', jj.id,
    'apelido', coalesce(jj.apelido, split_part(jj.nome, ' ', 1)),
    'categoria', public.categoria_natural(jj.data_nascimento),
    'time', coalesce(
       (select t.nome from jogos_dele d join times t on t.id = d.time_id order by d.data_hora desc limit 1),
       (select t.nome from jogador_times jt join times t on t.id = jt.time_id where jt.jogador_id = p_jogador and jt.status = 'ativo' limit 1)),
    'foto', case when fotos then jj.foto_url end,
    'papel', case when fotos then public.papel_do_atleta(p_jogador) end,
    'jogos', (select count(*) from jogos_dele),
    'gols', (select coalesce(sum(gols), 0) from jogos_dele),
    'assistencias', (select coalesce(sum(assistencias), 0) from jogos_dele),
    'craque', (select count(*) from jogos_dele where craque_do_jogo),
    'lista', coalesce((select jsonb_agg(jsonb_build_object(
        'dia', to_char(d.data_hora at time zone 'America/Sao_Paulo', 'DD/MM/YY'),
        'adversario', d.adversario, 'pro', d.gols_pro, 'contra', d.gols_contra, 'resultado', d.resultado,
        'penaltis', d.penaltis, 'pen_pro', d.penaltis_pro, 'pen_contra', d.penaltis_contra,
        'fase', d.fase, 'campeonato', c.nome, 'time', t.nome,
        'gols', d.gols, 'assistencias', d.assistencias, 'craque', d.craque_do_jogo) order by d.data_hora desc)
      from jogos_dele d join times t on t.id = d.time_id left join campeonatos c on c.id = d.campeonato_id), '[]'::jsonb),
    'titulos', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'situacao', c.situacao, 'nome', c.nome, 'temporada', c.temporada, 'time', t.nome) order by c.temporada desc, c.situacao)
      from camps c join times t on t.id = c.time_id where c.situacao in ('campeao', 'vice', 'terceiro')), '[]'::jsonb),
    'premios', coalesce((select jsonb_agg(jsonb_build_object(
        'tipo', pr.tipo, 'descricao', pr.descricao, 'gols', pr.gols, 'campeonato', c.nome, 'temporada', c.temporada))
      from premios pr left join campeonatos c on c.id = pr.campeonato_id where pr.jogador_id = p_jogador), '[]'::jsonb),
    'fotos_trofeus', coalesce((select jsonb_agg(jsonb_build_object('chave', f.chave, 'caminho', f.caminho))
      from trofeu_fotos f where f.jogador_id = p_jogador and fotos), '[]'::jsonb)
  ) into r;
  return r;
end $function$
;

CREATE OR REPLACE FUNCTION public.seguidor_pode_ver_arquivo(p_bucket text, p_nome text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare j uuid;
begin
  if p_bucket = 'fotos' then
    j := public.pasta_jogador(p_nome);
    if j is null or not public.segue_aprovado(j)
       or not exists (select 1 from jogadores where id = j and amigos_veem_fotos) then return false; end if;
    return exists (select 1 from jogadores where id = j and foto_url = p_nome)
        or exists (select 1 from trofeu_fotos where jogador_id = j and caminho = p_nome)
        or public.papel_do_atleta(j) = 'fotos/' || p_nome;
  elsif p_bucket = 'papeis' then
    return exists (
      select 1 from papeis_de_parede p
       where p.caminho = 'papeis/' || p_nome and p.alvo ~ '^[0-9a-f-]{36}$'
         and public.segue_aprovado(p.alvo::uuid)
         and exists (select 1 from jogadores x where x.id = p.alvo::uuid and x.amigos_veem_fotos)
         and public.papel_do_atleta(p.alvo::uuid) = p.caminho);
  end if;
  return false;
end $function$
;
