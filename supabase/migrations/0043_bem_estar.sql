-- Etapa 4: bem-estar do atleta (3 perguntas rápidas depois do jogo).
-- Não é diagnóstico: serve para a família e, se ela autorizar, o técnico acompanharem o atleta.

alter table public.consentimentos drop constraint if exists consentimentos_tipo_check;
alter table public.consentimentos add constraint consentimentos_tipo_check check (tipo in
  ('maior_18', 'termos_uso', 'politica_privacidade', 'responsavel_legal', 'tratamento_dados_menor', 'acesso_tecnico',
   'visibilidade_perfil', 'torcida', 'bem_estar_tecnico'));

create table if not exists public.bem_estar (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references public.jogos(id) on delete cascade,
  jogador_id uuid not null references public.jogadores(id) on delete cascade,
  no_jogo text check (no_jogo in ('confiante', 'bem', 'ansioso', 'medo', 'sem_vontade')),
  fora text check (fora in ('tudo_bem', 'cansado', 'escola', 'casa')),
  conversar text check (conversar in ('nao', 'familia', 'professor')),
  texto text check (char_length(texto) <= 1000),
  leitores text not null default 'familia' check (leitores in ('familia', 'familia_professor')),
  criado_por uuid not null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (jogo_id, jogador_id)
);
alter table public.bem_estar enable row level security;
revoke all on public.bem_estar from anon;
grant select, insert, update, delete on public.bem_estar to authenticated;
-- Só a família responsável (titular/responsável) lê e escreve direto. A torcida não vê.
drop policy if exists "familia le bem-estar" on public.bem_estar;
create policy "familia le bem-estar" on public.bem_estar for select using (public.eh_responsavel(jogador_id));
drop policy if exists "familia escreve bem-estar" on public.bem_estar;
create policy "familia escreve bem-estar" on public.bem_estar for insert with check (public.eh_responsavel(jogador_id) and criado_por = auth.uid());
drop policy if exists "familia edita bem-estar" on public.bem_estar;
create policy "familia edita bem-estar" on public.bem_estar for update using (public.eh_responsavel(jogador_id)) with check (public.eh_responsavel(jogador_id));
drop policy if exists "familia apaga bem-estar" on public.bem_estar;
create policy "familia apaga bem-estar" on public.bem_estar for delete using (public.eh_responsavel(jogador_id));

-- A família autorizou o técnico a acompanhar o diário e o bem-estar deste atleta?
create or replace function public.bem_estar_autorizado(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from consentimentos c
                 where c.jogador_id = j and c.tipo = 'bem_estar_tecnico' and c.valor = 'aceito' and c.revogado_em is null)
$$;

-- Acompanhamento do técnico: só para o dono do time do técnico, só atletas ativos no time e com autorização.
-- O texto livre só vai quando o atleta escolheu "família e professor".
create or replace function public.acompanhamento_do_time(p_time uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare saida jsonb := '[]'::jsonb; a record; sem int := 0;
begin
  if not exists (select 1 from times where id = p_time and tipo = 'tecnico' and dono_id = auth.uid()) then
    raise exception 'Só o técnico do time vê o acompanhamento.';
  end if;
  for a in
    select j.id, coalesce(nullif(trim(j.apelido), ''), split_part(j.nome, ' ', 1)) as nome, jt.categoria
      from jogador_times jt join jogadores j on j.id = jt.jogador_id
     where jt.time_id = p_time and jt.status = 'ativo'
  loop
    if not public.bem_estar_autorizado(a.id) then sem := sem + 1; continue; end if;
    saida := saida || jsonb_build_array(jsonb_build_object(
      'jogador_id', a.id, 'nome', a.nome, 'categoria', a.categoria,
      'entradas', coalesce((
        select jsonb_agg(x.e order by x.e->>'data' desc) from (
          select jsonb_build_object(
            'jogo_id', g.id, 'data', g.data_hora, 'adversario', g.adversario, 'gols_pro', g.gols_pro, 'gols_contra', g.gols_contra,
            'resultado', g.resultado, 'no_jogo', b.no_jogo, 'fora', b.fora, 'conversar', b.conversar,
            'texto', case when b.leitores = 'familia_professor' then b.texto end,
            'sentimento', di.sentimento, 'sensacao', di.sensacao, 'momento', di.momento, 'aprendizado', di.aprendizado, 'melhorar', di.melhorar
          ) as e
            from jogos g
            left join bem_estar b on b.jogo_id = g.id and b.jogador_id = a.id
            left join diario di on di.jogo_id = g.id and di.jogador_id = a.id
           where (b.id is not null or di.id is not null)
           order by g.data_hora desc limit 6
        ) x), '[]'::jsonb)));
  end loop;
  return jsonb_build_object('atletas', saida, 'sem_autorizacao', sem);
end $$;
revoke all on function public.acompanhamento_do_time(uuid) from public, anon;
grant execute on function public.acompanhamento_do_time(uuid) to authenticated;
revoke all on function public.bem_estar_autorizado(uuid) from public, anon;
grant execute on function public.bem_estar_autorizado(uuid) to authenticated;
