-- Craque da Vez: o amigo aprovado (seguidor) vê a foto do perfil, o papel de parede, os jogos que já
-- aconteceram e a Sala de troféus. Continua sem ver: nome completo, data de nascimento, cidade,
-- local e horário dos jogos, jogos futuros e as outras fotos da galeria. Pode rodar mais de uma vez.

-- Segue este atleta (aprovado pela família) e o perfil não está fechado
create or replace function public.segue_aprovado(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from seguidores_aprovados s join jogadores jj on jj.id = s.jogador_id
     where s.jogador_id = j and s.usuario_id = auth.uid() and jj.visibilidade <> 'privado')
$$;

-- Papel de parede do atleta para quem segue: o escolhido pela família (quem cadastrou primeiro)
create or replace function public.papel_do_atleta(j uuid) returns text
language sql stable security definer set search_path = public as $$
  select p.caminho from papeis_de_parede p
    join jogador_responsaveis r on r.usuario_id = p.usuario_id and r.jogador_id = j and r.status = 'ativo'
   where p.alvo = j::text
   order by (r.papel = 'titular') desc, p.atualizado_em desc
   limit 1
$$;

-- Arquivo que o seguidor pode abrir: foto do perfil, fotos dos troféus e o papel de parede do atleta
create or replace function public.seguidor_pode_ver_arquivo(p_bucket text, p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare j uuid;
begin
  if p_bucket = 'fotos' then
    j := public.pasta_jogador(p_nome);
    if j is null or not public.segue_aprovado(j) then return false; end if;
    return exists (select 1 from jogadores where id = j and foto_url = p_nome)
        or exists (select 1 from trofeu_fotos where jogador_id = j and caminho = p_nome)
        or public.papel_do_atleta(j) = 'fotos/' || p_nome;
  elsif p_bucket = 'papeis' then
    return exists (
      select 1 from papeis_de_parede p
       where p.caminho = 'papeis/' || p_nome and p.alvo ~ '^[0-9a-f-]{36}$'
         and public.segue_aprovado(p.alvo::uuid) and public.papel_do_atleta(p.alvo::uuid) = p.caminho);
  end if;
  return false;
end $$;

drop policy if exists "fotos e papéis: seguidor vê" on storage.objects;
create policy "fotos e papéis: seguidor vê" on storage.objects for select to authenticated
  using (bucket_id in ('fotos', 'papeis') and public.seguidor_pode_ver_arquivo(bucket_id, name));

-- Tudo o que o seguidor vê de um atleta, numa chamada só
create or replace function public.perfil_seguido(p_jogador uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; jj jogadores;
begin
  if not (public.segue_aprovado(p_jogador) or public.eh_membro(p_jogador)) then
    raise exception 'Você não segue este atleta.';
  end if;
  select * into jj from jogadores where id = p_jogador;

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
    'foto', jj.foto_url,
    'papel', public.papel_do_atleta(p_jogador),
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
      from trofeu_fotos f where f.jogador_id = p_jogador), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- Lista do Início de quem segue
create or replace function public.quem_eu_sigo() returns setof uuid
language sql stable security definer set search_path = public as $$
  select s.jogador_id from seguidores_aprovados s join jogadores j on j.id = s.jogador_id
   where s.usuario_id = auth.uid() and j.visibilidade <> 'privado'
$$;

revoke all on function public.segue_aprovado(uuid), public.papel_do_atleta(uuid), public.seguidor_pode_ver_arquivo(text, text),
  public.perfil_seguido(uuid), public.quem_eu_sigo() from public, anon;
grant execute on function public.segue_aprovado(uuid), public.papel_do_atleta(uuid), public.seguidor_pode_ver_arquivo(text, text),
  public.perfil_seguido(uuid), public.quem_eu_sigo() to authenticated;
