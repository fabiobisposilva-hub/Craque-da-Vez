-- Desfaz 0047 (colaboradores). Volta as funções e regras de acesso como estavam.
-- Mantém as tabelas time_colaboradores e convites_colaborador e as colunas editado_por/editado_em (sem efeito depois disto).
begin;
drop trigger if exists marcar_edicao_jogo on public.jogos;
drop function if exists public.marcar_edicao_jogo();
drop function if exists public.criar_convite_colaborador(uuid);
drop function if exists public.cancelar_convite_colaborador(text);
drop function if exists public.ver_convite_colaborador(text);
drop function if exists public.aceitar_convite_colaborador(text);
drop function if exists public.remover_colaborador(uuid, uuid);
drop function if exists public.colaboradores_do_time(uuid);
drop function if exists public.meus_times_colaborador();
drop function if exists public.autores_do_jogo(uuid);
drop function if exists public.salvar_ficha_basica(uuid, uuid, uuid, int, text[], text);
drop policy if exists "ver colaboradores" on public.time_colaboradores;
drop policy if exists "dono vê convites" on public.convites_colaborador;
-- regras de acesso antigas
alter policy "cadastrar colega" on public.time_colegas with check (((criado_por = auth.uid()) AND (eh_dono_time(time_id) OR eh_familia_do_time(time_id))));
alter policy "editar colega" on public.time_colegas using ((eh_dono_time(time_id) OR eh_familia_do_time(time_id)));
alter policy "remover colega" on public.time_colegas using ((eh_dono_time(time_id) OR eh_familia_do_time(time_id)));
alter policy "dar prêmio" on public.premios with check (((criado_por = auth.uid()) AND (EXISTS ( SELECT 1
   FROM campeonatos c
  WHERE ((c.id = premios.campeonato_id) AND (eh_dono_time(c.time_id) OR ((NOT time_do_tecnico(c.time_id)) AND eh_responsavel(premios.jogador_id))))))));
alter policy "tirar prêmio" on public.premios using ((EXISTS ( SELECT 1
   FROM campeonatos c
  WHERE ((c.id = premios.campeonato_id) AND (eh_dono_time(c.time_id) OR ((NOT time_do_tecnico(c.time_id)) AND eh_responsavel(premios.jogador_id)))))));
alter policy "ver prêmios" on public.premios using ((eh_membro(jogador_id) OR (EXISTS ( SELECT 1
   FROM campeonatos c
  WHERE ((c.id = premios.campeonato_id) AND eh_dono_time(c.time_id))))));
alter policy "editar categorias do time" on public.time_categorias using (eh_dono_time(time_id)) with check (eh_dono_time(time_id));
alter policy "editar vínculo" on public.jogador_times using ((eh_responsavel(jogador_id) OR eh_dono_time(time_id)));
alter policy "ver elenco" on public.jogador_times using ((eh_responsavel(jogador_id) OR eh_dono_time(time_id)));
alter policy "ver participações" on public.jogo_participacoes using ((eh_membro(jogador_id) OR (EXISTS ( SELECT 1
   FROM jogos g
  WHERE ((g.id = jogo_participacoes.jogo_id) AND eh_dono_time(g.time_id))))));
alter policy "editar campeonato" on public.campeonatos using (((criado_por = auth.uid()) OR eh_dono_time(time_id)));
alter policy "ver gols" on public.gols using ((eh_membro(jogador_id) OR eh_membro(assistencia_jogador_id) OR (criado_por = auth.uid()) OR (EXISTS ( SELECT 1
   FROM jogos g
  WHERE ((g.id = gols.jogo_id) AND eh_dono_time(g.time_id))))));

-- funções antigas
CREATE OR REPLACE FUNCTION public.editar_jogo(p_jogo_id uuid, p_jogo jsonb, p_participacoes jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  g jogos;
  v_data timestamptz := (p_jogo ->> 'data_hora')::timestamptz;
  v_categoria text := p_jogo ->> 'categoria';
  p jsonb;
  v_jogador jogadores;
  v_tecnico boolean;
begin
  select * into g from jogos where id = p_jogo_id for update;
  if g.id is null or not public.pode_editar_jogo(g.id) then
    raise exception 'Você não pode alterar este jogo.';
  end if;
  v_tecnico := public.eh_dono_time(g.time_id);

  update jogos set
    categoria = v_categoria, data_hora = v_data, adversario = p_jogo ->> 'adversario',
    tipo = coalesce(p_jogo ->> 'tipo', 'amistoso'), campeonato_id = nullif(p_jogo ->> 'campeonato_id', '')::uuid,
    fase = nullif(p_jogo ->> 'fase', ''), local = nullif(p_jogo ->> 'local', ''), casa_fora = nullif(p_jogo ->> 'casa_fora', ''),
    gols_pro = coalesce((p_jogo ->> 'gols_pro')::int, 0), gols_contra = coalesce((p_jogo ->> 'gols_contra')::int, 0),
    resumo = nullif(p_jogo ->> 'resumo', '')
  where id = g.id;

  -- Refaz as participações dos jogadores que a pessoa pode lançar
  delete from jogo_participacoes jp
  where jp.jogo_id = g.id and (v_tecnico or public.eh_responsavel(jp.jogador_id));

  for p in select * from jsonb_array_elements(coalesce(p_participacoes, '[]'))
  loop
    select * into v_jogador from jogadores where id = (p ->> 'jogador_id')::uuid;
    if v_jogador.id is null then raise exception 'Jogador não encontrado.'; end if;
    if not (public.eh_responsavel(v_jogador.id) or (v_tecnico and exists (
        select 1 from jogador_times where jogador_id = v_jogador.id and time_id = g.time_id and status = 'ativo'))) then
      raise exception 'Você não pode lançar dados de %.', v_jogador.nome;
    end if;
    if not public.pode_jogar_idade(v_jogador.data_nascimento, v_categoria, extract(year from v_data)::int) then
      raise exception '% não pode jogar no %.', v_jogador.nome, v_categoria;
    end if;
    insert into jogo_participacoes (jogo_id, jogador_id, gols, assistencias, amarelos, vermelho,
                                    suspenso_proximo, titular, craque_do_jogo, observacao)
    values (g.id, v_jogador.id, coalesce((p ->> 'gols')::int, 0), coalesce((p ->> 'assistencias')::int, 0),
            coalesce((p ->> 'amarelos')::int, 0), coalesce((p ->> 'vermelho')::boolean, false),
            coalesce((p ->> 'suspenso_proximo')::boolean, false), coalesce((p ->> 'titular')::boolean, true),
            coalesce((p ->> 'craque_do_jogo')::boolean, false), nullif(p ->> 'observacao', ''));
  end loop;
  return g.id;
end $function$
;

CREATE OR REPLACE FUNCTION public.elenco_completo_do_time(p_time uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION public.elenco_do_time(p_time uuid)
 RETURNS TABLE(id uuid, nome text, apelido text, ano_nascimento integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.eh_dono_time(p_time) then
    raise exception 'Só o técnico (dono do time) vê o elenco.';
  end if;
  return query
    select j.id, j.nome, j.apelido, extract(year from j.data_nascimento)::int
    from jogadores j join jogador_times jt on jt.jogador_id = j.id
    where jt.time_id = p_time and jt.status = 'ativo';
end $function$
;

CREATE OR REPLACE FUNCTION public.excluir_campeonato(p_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c campeonatos;
  v_jogos int;
begin
  select * into c from campeonatos where id = p_id;
  if c.id is null then raise exception 'Campeonato não encontrado.'; end if;
  if not (c.criado_por = auth.uid() or public.eh_dono_time(c.time_id) or public.eh_familia_do_time(c.time_id)) then
    raise exception 'Você não pode excluir este campeonato.';
  end if;
  update jogos set tipo = 'amistoso', campeonato_id = null, fase = null where campeonato_id = c.id;
  get diagnostics v_jogos = row_count;
  delete from campeonatos where id = c.id;
  return v_jogos;
end $function$
;

CREATE OR REPLACE FUNCTION public.lancar_jogo(p_jogo jsonb, p_participacoes jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_time times;
  v_jogo_id uuid;
  v_origem text;
  v_data timestamptz := (p_jogo ->> 'data_hora')::timestamptz;
  v_categoria text := p_jogo ->> 'categoria';
  p jsonb;
  v_jogador jogadores;
  v_dup uuid;
begin
  select * into v_time from times where id = (p_jogo ->> 'time_id')::uuid;
  if v_time.id is null or not (public.eh_dono_time(v_time.id) or public.eh_familia_do_time(v_time.id)) then
    raise exception 'Você não pode lançar jogos deste time.';
  end if;
  v_origem := case when v_time.tipo = 'tecnico' and v_time.dono_id = auth.uid() then 'tecnico' else 'responsavel' end;

  insert into jogos (time_id, categoria, data_hora, adversario, tipo, campeonato_id, fase, local, casa_fora,
                     gols_pro, gols_contra, origem, oficial, lancado_por, ao_vivo)
  values (v_time.id, v_categoria, v_data, p_jogo ->> 'adversario',
          coalesce(p_jogo ->> 'tipo', 'amistoso'), nullif(p_jogo ->> 'campeonato_id', '')::uuid,
          nullif(p_jogo ->> 'fase', ''), nullif(p_jogo ->> 'local', ''), nullif(p_jogo ->> 'casa_fora', ''),
          coalesce((p_jogo ->> 'gols_pro')::int, 0), coalesce((p_jogo ->> 'gols_contra')::int, 0),
          v_origem, v_origem = 'tecnico' or v_time.tipo = 'particular', auth.uid(),
          coalesce((p_jogo ->> 'ao_vivo')::boolean, false))
  returning id into v_jogo_id;

  for p in select * from jsonb_array_elements(coalesce(p_participacoes, '[]'))
  loop
    select * into v_jogador from jogadores where id = (p ->> 'jogador_id')::uuid;
    if v_jogador.id is null then raise exception 'Jogador não encontrado.'; end if;
    -- Responsável só lança os próprios jogadores; técnico, os do elenco
    if not (public.eh_responsavel(v_jogador.id) or (v_origem = 'tecnico' and exists (
        select 1 from jogador_times where jogador_id = v_jogador.id and time_id = v_time.id and status = 'ativo'))) then
      raise exception 'Você não pode lançar dados de %.', v_jogador.nome;
    end if;
    if not public.pode_jogar_idade(v_jogador.data_nascimento, v_categoria, extract(year from v_data)::int) then
      raise exception '% não pode jogar no %.', v_jogador.nome, v_categoria;
    end if;
    insert into jogo_participacoes (jogo_id, jogador_id, gols, assistencias, amarelos, vermelho,
                                    suspenso_proximo, titular, craque_do_jogo, observacao)
    values (v_jogo_id, v_jogador.id, coalesce((p ->> 'gols')::int, 0), coalesce((p ->> 'assistencias')::int, 0),
            coalesce((p ->> 'amarelos')::int, 0), coalesce((p ->> 'vermelho')::boolean, false),
            coalesce((p ->> 'suspenso_proximo')::boolean, false), coalesce((p ->> 'titular')::boolean, true),
            coalesce((p ->> 'craque_do_jogo')::boolean, false), nullif(p ->> 'observacao', ''));
  end loop;

  if v_origem = 'tecnico' then
    -- Jogos do responsável no mesmo time, categoria e dia passam a ser substituídos pelo oficial
    for v_dup in
      select id from jogos
      where time_id = v_time.id and categoria = v_categoria and origem = 'responsavel'
        and substituido_por is null and (data_hora at time zone 'America/Sao_Paulo')::date
          = (v_data at time zone 'America/Sao_Paulo')::date
    loop
      update jogos set substituido_por = v_jogo_id, oficial = false where id = v_dup;
      insert into notificacoes (usuario_id, tipo, payload)
      select distinct r.usuario_id, 'divergencia',
             jsonb_build_object('jogo_oficial', v_jogo_id, 'jogo_substituido', v_dup, 'time', v_time.nome)
      from jogo_participacoes jp join jogador_responsaveis r on r.jogador_id = jp.jogador_id and r.status = 'ativo'
      where jp.jogo_id = v_dup;
    end loop;

    -- Aviso para cada responsável dos atletas que jogaram
    insert into notificacoes (usuario_id, tipo, payload)
    select r.usuario_id, 'jogo_lancado_tecnico',
           jsonb_build_object('jogo_id', v_jogo_id, 'time', v_time.nome, 'adversario', p_jogo ->> 'adversario',
                              'jogador', j.nome, 'gols', jp.gols, 'assistencias', jp.assistencias)
    from jogo_participacoes jp
    join jogadores j on j.id = jp.jogador_id
    join jogador_responsaveis r on r.jogador_id = jp.jogador_id and r.status = 'ativo'
    where jp.jogo_id = v_jogo_id and r.usuario_id <> auth.uid();
  end if;

  return v_jogo_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.pode_editar_jogo(g uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from jogos j join times t on t.id = j.time_id
    where j.id = g and (
      public.eh_dono_time(j.time_id)
      or (t.tipo <> 'tecnico' and (
        j.lancado_por = auth.uid()
        or exists (select 1 from jogo_participacoes p where p.jogo_id = j.id and public.eh_responsavel(p.jogador_id))
        or exists (select 1 from jogador_times jt where jt.time_id = j.time_id and jt.status = 'ativo' and public.eh_responsavel(jt.jogador_id))
      ))
    ))
$function$
;

CREATE OR REPLACE FUNCTION public.pode_lancar_gol(p_jogo uuid, p_jogador uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.eh_pro_usuario(auth.uid()) and public.pode_editar_jogo(p_jogo) and (
    exists (select 1 from jogos g where g.id = p_jogo and public.eh_dono_time(g.time_id))
    or (p_jogador is not null and public.eh_responsavel(p_jogador)))
$function$
;

CREATE OR REPLACE FUNCTION public.pode_ver_time(t uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.eh_dono_time(t) or public.eh_membro_do_time(t)
$function$
;

CREATE OR REPLACE FUNCTION public.so_tecnico_altera()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record := coalesce(new, old);
  t uuid;
begin
  if auth.uid() is null or public.eh_admin() then return coalesce(new, old); end if;
  t := r.time_id;
  if t is not null and public.time_do_tecnico(t) and not public.eh_dono_time(t) then
    raise exception 'Neste time, só o técnico faz alterações.';
  end if;
  return coalesce(new, old);
end $function$
;

CREATE OR REPLACE FUNCTION public.so_tecnico_altera_elenco()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or public.eh_admin() or not public.time_do_tecnico(new.time_id) or public.eh_dono_time(new.time_id) then
    return new;
  end if;
  if (new.posicao, new.numero_camisa, new.categoria, new.inicio, new.fim) is distinct from (old.posicao, old.numero_camisa, old.categoria, old.inicio, old.fim) then
    raise exception 'Neste time, só o técnico faz alterações.';
  end if;
  return new;
end $function$
;

-- só depois de nada mais usar
drop function if exists public.pode_cuidar_time(uuid);
drop function if exists public.eh_colaborador_time(uuid);
commit;
