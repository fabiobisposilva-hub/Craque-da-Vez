-- Testes: jogo em andamento (0016) e cadastro rápido (0017)
do $$
declare u uuid := gen_random_uuid(); t uuid; g1 uuid; g2 uuid; g3 uuid; e boolean;
begin
  insert into auth.users (id, email, raw_user_meta_data) values (u, 'rapido@teste.local',
    jsonb_build_object('nome', 'Pai Rápido', 'telefone', '61999990000', 'maior_18', 'true', 'aceitou_termos', 'true'));
  if not exists (select 1 from usuarios where id = u and data_nascimento is null) then raise exception 'FALHOU: cadastro rápido sem data'; end if;
  if (select count(*) from consentimentos where usuario_id = u) <> 3 then raise exception 'FALHOU: consentimentos da conta'; end if;
  begin
    insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'semdecl@teste.local', jsonb_build_object('nome', 'X', 'aceitou_termos', 'true'));
    raise exception 'FALHOU: aceitou sem declarar 18 anos';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;

  insert into times (nome, modalidade, tipo, dono_id) values ('Teste FC', 'futsal', 'particular', u) returning id into t;
  insert into jogos (time_id, categoria, data_hora, adversario, gols_pro, gols_contra, lancado_por) values (t, 'Sub-10', now() + interval '2 days', 'Futuro', 0, 0, u) returning id into g1;
  insert into jogos (time_id, categoria, data_hora, adversario, gols_pro, gols_contra, lancado_por) values (t, 'Sub-10', now() - interval '1 hour', 'Passado', 2, 1, u) returning id into g2;
  select encerrado into e from jogos where id = g1; if e then raise exception 'FALHOU: futuro encerrado'; end if;
  select encerrado into e from jogos where id = g2; if not e then raise exception 'FALHOU: lançado depois do horário deveria estar encerrado'; end if;
  -- agendado que passou do horário continua em andamento até salvar
  update jogos set data_hora = now() - interval '10 minutes' where id = g1;
  select encerrado into e from jogos where id = g1; if e then raise exception 'FALHOU: passou do horário e encerrou sozinho'; end if;
  update jogos set encerrado = true, gols_pro = 1 where id = g1;
  select encerrado into e from jogos where id = g1; if not e then raise exception 'FALHOU: salvar resultado não encerrou'; end if;
  -- remarcado para o futuro volta a agendado
  update jogos set data_hora = now() + interval '1 day' where id = g2;
  select encerrado into e from jogos where id = g2; if e then raise exception 'FALHOU: remarcado continua encerrado'; end if;
  raise notice 'ok testes_0016';
end $$;
