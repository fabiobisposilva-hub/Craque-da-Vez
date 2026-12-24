-- Fase 1: diário do jogo num formulário só, com uma regra única de privacidade.
-- Não apaga nem converte dados. Para desfazer: supabase/desfazer/0046_desfazer.sql
--
-- Regra:
--   • Sem autorização da família, o técnico não recebe nada do diário.
--   • Com autorização, o técnico do time recebe o sentimento no jogo e as respostas de "fora do jogo".
--   • Os textos (partida, melhor momento, aprendizado) só vão para ele se o registro estiver marcado "Família e professor".
--   • Retirar a autorização vale na hora, qualquer que seja o responsável que retire.

-- 1. Quem pode ler os textos do diário (registros antigos ficam "só família", a regra com que foram escritos)
alter table public.diario add column if not exists leitores text not null default 'familia';
do $$ begin
  alter table public.diario add constraint diario_leitores_check check (leitores in ('familia', 'familia_professor'));
exception when duplicate_object then null; end $$;

-- 2. "Como você se sentiu no jogo?" ganha a opção Normal
alter table public.bem_estar drop constraint if exists bem_estar_no_jogo_check;
alter table public.bem_estar add constraint bem_estar_no_jogo_check
  check (no_jogo in ('confiante', 'bem', 'normal', 'ansioso', 'medo', 'sem_vontade'));

-- 3. Salvar o diário de uma vez (as duas tabelas na mesma transação; repetir o envio não duplica).
--    Roda com as permissões de quem chama: as regras de acesso das tabelas continuam valendo.
create or replace function public.salvar_diario_jogo(
  p_jogo uuid, p_jogador uuid,
  p_no_jogo text, p_fora text, p_conversar text,
  p_sensacao text, p_momento text, p_aprendizado text, p_melhorar text,
  p_texto text, p_leitores text
) returns void language plpgsql security invoker set search_path = public as $$
declare v_leitores text := case when p_leitores = 'familia_professor' then 'familia_professor' else 'familia' end;
begin
  if not public.eh_responsavel(p_jogador) then raise exception 'Só a família do atleta escreve no diário.'; end if;
  insert into bem_estar (jogo_id, jogador_id, no_jogo, fora, conversar, texto, leitores, atualizado_em)
  values (p_jogo, p_jogador, nullif(p_no_jogo, ''), nullif(p_fora, ''), nullif(p_conversar, ''), nullif(trim(p_texto), ''), v_leitores, now())
  on conflict (jogo_id, jogador_id) do update set
    no_jogo = excluded.no_jogo, fora = excluded.fora, conversar = excluded.conversar,
    texto = excluded.texto, leitores = excluded.leitores, atualizado_em = now();
  insert into diario (jogo_id, jogador_id, sensacao, momento, aprendizado, melhorar, leitores, atualizado_em)
  values (p_jogo, p_jogador, nullif(trim(p_sensacao), ''), nullif(trim(p_momento), ''), nullif(trim(p_aprendizado), ''), nullif(trim(p_melhorar), ''), v_leitores, now())
  on conflict (jogo_id, jogador_id) do update set
    sensacao = excluded.sensacao, momento = excluded.momento, aprendizado = excluded.aprendizado,
    melhorar = excluded.melhorar, leitores = excluded.leitores, atualizado_em = now();
    -- a coluna antiga "sentimento" (Muito bem/Cansado…) não é tocada: fica guardada como estava
end $$;
revoke all on function public.salvar_diario_jogo(uuid, uuid, text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.salvar_diario_jogo(uuid, uuid, text, text, text, text, text, text, text, text, text) to authenticated;

-- 4. O que o técnico recebe. Só jogos do próprio time; textos só com "Família e professor".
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
            'sensacao', case when di.leitores = 'familia_professor' then di.sensacao end,
            'momento', case when di.leitores = 'familia_professor' then di.momento end,
            'aprendizado', case when di.leitores = 'familia_professor' then di.aprendizado end,
            'melhorar', case when di.leitores = 'familia_professor' then di.melhorar end
          ) as e
            from jogos g
            left join bem_estar b on b.jogo_id = g.id and b.jogador_id = a.id
            left join diario di on di.jogo_id = g.id and di.jogador_id = a.id
           where g.time_id = p_time
             and (b.no_jogo is not null or b.fora is not null or b.conversar is not null
                  or (b.leitores = 'familia_professor' and b.texto is not null)
                  or (di.leitores = 'familia_professor' and coalesce(di.sensacao, di.momento, di.aprendizado, di.melhorar) is not null))
           order by g.data_hora desc limit 6
        ) x), '[]'::jsonb)));
  end loop;
  return jsonb_build_object('atletas', saida, 'sem_autorizacao', sem);
end $$;
revoke all on function public.acompanhamento_do_time(uuid) from public, anon;
grant execute on function public.acompanhamento_do_time(uuid) to authenticated;

-- 5. Retirar a autorização do técnico vale para todos os responsáveis, na hora.
create or replace function public.registrar_consentimento(p_jogador uuid, p_tipo text, p_valor text, p_versao text)
returns void language plpgsql security definer set search_path = public as $$
declare h json;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_jogador is not null and not public.eh_responsavel(p_jogador) then
    raise exception 'Só o responsável pelo atleta pode dar ou retirar consentimento.';
  end if;
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  update consentimentos set revogado_em = now()
   where jogador_id is not distinct from p_jogador and tipo = p_tipo and revogado_em is null
     and (usuario_id = auth.uid() or (p_tipo = 'bem_estar_tecnico' and p_jogador is not null));
  insert into consentimentos (usuario_id, jogador_id, tipo, valor, versao_documento, ip, user_agent)
  values (auth.uid(), p_jogador, p_tipo, p_valor, p_versao,
          coalesce(split_part(h ->> 'x-forwarded-for', ',', 1), h ->> 'x-real-ip'), left(h ->> 'user-agent', 300));
end $$;
