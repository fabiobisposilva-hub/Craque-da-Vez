-- Desfaz a 0046 (diário único). Não apaga dados:
--   • a coluna diario.leitores fica (só deixa de ser usada); apagá-la perderia a escolha "Família e professor".
--   • respostas "Normal" já gravadas continuam; a regra antiga volta sem revalidar as linhas existentes.

drop function if exists public.salvar_diario_jogo(uuid, uuid, text, text, text, text, text, text, text, text, text);

alter table public.bem_estar drop constraint if exists bem_estar_no_jogo_check;
alter table public.bem_estar add constraint bem_estar_no_jogo_check check (no_jogo in ('confiante', 'bem', 'ansioso', 'medo', 'sem_vontade')) not valid;

-- função do técnico como era antes
CREATE OR REPLACE FUNCTION public.acompanhamento_do_time(p_time uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$

;

-- consentimento como era antes
CREATE OR REPLACE FUNCTION public.registrar_consentimento(p_jogador uuid, p_tipo text, p_valor text, p_versao text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h json;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_jogador is not null and not public.eh_responsavel(p_jogador) then
    raise exception 'Só o responsável pelo atleta pode dar ou retirar consentimento.';
  end if;
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  update consentimentos set revogado_em = now()
   where usuario_id = auth.uid() and jogador_id is not distinct from p_jogador and tipo = p_tipo and revogado_em is null;
  insert into consentimentos (usuario_id, jogador_id, tipo, valor, versao_documento, ip, user_agent)
  values (auth.uid(), p_jogador, p_tipo, p_valor, p_versao,
          coalesce(split_part(h ->> 'x-forwarded-for', ',', 1), h ->> 'x-real-ip'), left(h ->> 'user-agent', 300));
end $function$

;

-- alter table public.diario drop column leitores;  -- só se quiser mesmo apagar a escolha de leitores
