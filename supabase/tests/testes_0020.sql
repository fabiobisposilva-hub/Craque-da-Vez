-- Testes: no time do técnico só o técnico altera (0020)
do $$
declare tec uuid := gen_random_uuid(); pai uuid := gen_random_uuid(); t uuid; j uuid; g uuid; c uuid; ok boolean;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (tec, 'tec@t.local', '{"nome":"Técnico","maior_18":"true","aceitou_termos":"true"}'),
    (pai, 'pai@t.local', '{"nome":"Pai","maior_18":"true","aceitou_termos":"true"}');
  update usuarios set aprovacao = 'liberado' where id in (tec, pai);
  perform set_config('request.jwt.claim.sub', tec::text, true);
  insert into times (nome, modalidade, tipo, dono_id) values ('Time Técnico', 'futsal', 'tecnico', tec) returning id into t;
  insert into jogos (time_id, categoria, data_hora, adversario, lancado_por) values (t, 'Sub-10', now() - interval '1 day', 'X', tec) returning id into g;
  insert into campeonatos (time_id, nome, temporada, criado_por) values (t, 'Copa', 2026, tec) returning id into c;

  perform set_config('request.jwt.claim.sub', pai::text, true);
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Filho', 'Fi', '2016-01-01', pai) returning id into j;
  if public.pode_editar_jogo(g) then raise exception 'FALHOU: pai pode editar jogo do técnico'; end if;
  begin
    insert into jogos (time_id, categoria, data_hora, adversario, lancado_por) values (t, 'Sub-10', now(), 'Y', pai);
    raise exception 'FALHOU: pai lançou jogo no time do técnico';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin
    update campeonatos set situacao = 'campeao' where id = c;
    if found then raise exception 'FALHOU: pai alterou campeonato'; end if;
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  perform set_config('request.jwt.claim.sub', tec::text, true);
  if not public.pode_editar_jogo(g) then raise exception 'FALHOU: técnico não edita o próprio jogo'; end if;
  update jogos set gols_pro = 2 where id = g;
  raise notice 'ok testes_0020';
end $$;
