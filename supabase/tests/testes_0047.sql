-- Testes: colaboradores do técnico (0047). Dados fictícios.
\set ON_ERROR_STOP 1
reset role;
create temp table t47 (tec uuid, mae uuid, estranho uuid, menor uuid, c uuid[], j uuid, tt uuid, g1 uuid, camp uuid);
insert into t47 (tec, mae, estranho, menor, c) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
  array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()]);
insert into auth.users (id, email, raw_user_meta_data) select tec, 'tec47@t.local', '{"nome":"Técnico Dono","maior_18":"true","aceitou_termos":"true"}' from t47;
insert into auth.users (id, email, raw_user_meta_data) select mae, 'mae47@t.local', '{"nome":"Mae","maior_18":"true","aceitou_termos":"true"}' from t47;
insert into auth.users (id, email, raw_user_meta_data) select estranho, 'x47@t.local', '{"nome":"X","maior_18":"true","aceitou_termos":"true"}' from t47;
insert into auth.users (id, email, raw_user_meta_data) select menor, 'm47@t.local', '{"nome":"Menor","maior_18":"true","aceitou_termos":"true"}' from t47;
insert into auth.users (id, email, raw_user_meta_data) select x, 'c' || i || '_47@t.local', jsonb_build_object('nome', 'Colab' || i, 'maior_18', 'true', 'aceitou_termos', 'true')
  from t47, unnest(c) with ordinality u(x, i);
do $$
declare r t47; vj uuid; vtt uuid; vg uuid; vc uuid;
begin
  select * into r from t47;
  update usuarios set data_nascimento = current_date - interval '16 years' where id = r.menor;
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Atleta Teste', 'Tetê', '2016-01-01', r.mae) returning id into vj;
  insert into times (nome, modalidade, tipo, dono_id) values ('Escolinha Teste', 'futsal', 'tecnico', r.tec) returning id into vtt;
  insert into jogador_times (jogador_id, time_id, status, categoria) values (vj, vtt, 'ativo', 'Sub-10');
  insert into ficha_atleta (time_id, jogador_id, telefone, numero) values (vtt, vj, '61999990000', 7);
  insert into jogos (time_id, data_hora, adversario, gols_pro, gols_contra, tipo, encerrado, categoria, lancado_por, origem) values (vtt, now() - interval '3 days', 'Rival A', 1, 0, 'amistoso', true, 'Sub-10', r.tec, 'tecnico') returning id into vg;
  insert into campeonatos (time_id, nome, temporada, criado_por) values (vtt, 'Copa Teste', 2026, r.tec) returning id into vc;
  insert into diario (jogo_id, jogador_id, sentimento, sensacao, criado_por, leitores) values (vg, vj, 'bem', 'texto secreto do atleta', r.mae, 'familia_professor');
  insert into bem_estar (jogo_id, jogador_id, no_jogo, criado_por) values (vg, vj, 'normal', r.mae);
  update t47 set j = vj, tt = vtt, g1 = vg, camp = vc;
end $$;
grant select on t47 to authenticated;
set role authenticated;

do $$
declare r t47; cod text[] := '{}'; x text; n int; a jsonb; vg uuid; vc uuid;
begin
  select * into r from t47;
  -- família autoriza o técnico dono a ver bem-estar (para provar que o colaborador continua sem ver)
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  perform registrar_consentimento(r.j, 'bem_estar_tecnico', 'aceito', 'teste');

  -- 1. só o dono convida; 7º convite recusado
  perform set_config('request.jwt.claim.sub', r.estranho::text, true);
  begin perform criar_convite_colaborador(r.tt); raise exception 'FALHOU: estranho convidou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  for i in 1..6 loop cod := cod || criar_convite_colaborador(r.tt); end loop;
  begin perform criar_convite_colaborador(r.tt); raise exception 'FALHOU: 7º convite aceito';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 1: só o dono convida e o 7º convite é recusado';

  -- 2. menor de 18 não aceita; estranho vê só nome do time
  perform set_config('request.jwt.claim.sub', r.menor::text, true);
  begin perform aceitar_convite_colaborador(cod[1]); raise exception 'FALHOU: menor aceitou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  a := ver_convite_colaborador(cod[1]);
  if a ->> 'situacao' <> 'valido' or a ->> 'time' <> 'Escolinha Teste' or a ->> 'tecnico' <> 'Técnico' then raise exception 'FALHOU: ver convite %', a; end if;
  raise notice 'ok 2: menor de 18 não vira colaborador';

  -- 3. aceitar; convite usado não serve de novo
  for i in 1..6 loop
    perform set_config('request.jwt.claim.sub', r.c[i]::text, true);
    perform aceitar_convite_colaborador(cod[i]);
  end loop;
  perform set_config('request.jwt.claim.sub', r.c[7]::text, true);
  begin perform aceitar_convite_colaborador(cod[1]); raise exception 'FALHOU: convite usado de novo';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  begin perform criar_convite_colaborador(r.tt); raise exception 'FALHOU: convite com 6 ativos';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 3: convite é de uso único e com 6 colaboradores não há 7º';

  -- 4. colaborador lança e edita jogo, cria campeonato, vê elenco SEM telefone
  perform set_config('request.jwt.claim.sub', r.c[1]::text, true);
  select count(*) into n from jogos where time_id = r.tt; if n <> 1 then raise exception 'FALHOU: colaborador não vê jogos (%)', n; end if;
  vg := lancar_jogo(jsonb_build_object('time_id', r.tt, 'categoria', 'Sub-10', 'data_hora', now(), 'adversario', 'Rival B', 'gols_pro', 2, 'gols_contra', 1), '[]');
  select count(*) into n from jogos where id = vg and origem = 'tecnico' and oficial and lancado_por = r.c[1]; if n <> 1 then raise exception 'FALHOU: lançamento do colaborador'; end if;
  perform set_config('request.jwt.claim.sub', r.c[2]::text, true);
  perform editar_jogo(vg, jsonb_build_object('categoria', 'Sub-10', 'data_hora', now(), 'adversario', 'Rival B', 'gols_pro', 3, 'gols_contra', 1), '[]');
  update jogos set escalacao = '[{"nome":"Tetê","posicao":"Ala","titular":true,"gols":3}]' where id = vg;
  select count(*) into n from jogos where id = vg and gols_pro = 3 and editado_por = r.c[2]; if n <> 1 then raise exception 'FALHOU: edição do colaborador'; end if;
  select count(*) into n from jogo_participacoes where jogo_id = vg and jogador_id = r.j and gols = 3; if n <> 1 then raise exception 'FALHOU: súmula não chegou ao atleta'; end if;
  a := autores_do_jogo(vg);
  if a ->> 'lancado' <> 'Colab1' or a ->> 'editado' <> 'Colab2' then raise exception 'FALHOU: autores %', a; end if;
  insert into campeonatos (time_id, nome, temporada, criado_por) values (r.tt, 'Copa do Colab', 2026, r.c[2]) returning id into vc;
  update campeonatos set nome = 'Copa do Colab 2' where id = vc;
  a := elenco_completo_do_time(r.tt);
  if a -> 0 ->> 'telefone' is not null or a -> 0 ->> 'aniversario' is not null or (a -> 0 ->> 'numero')::int <> 7 then raise exception 'FALHOU: elenco do colaborador %', a; end if;
  perform salvar_ficha_basica(r.tt, r.j, null, 10, '{Ala}', 'Sub-10');
  select count(*) from ficha_atleta into n;
  if n <> 0 then raise exception 'FALHOU: colaborador leu a tabela ficha_atleta'; end if;
  raise notice 'ok 4: colaborador lança, edita, cria campeonato, ajusta número; não vê telefone nem aniversário';

  -- 5. colaborador não exclui jogo, campeonato nem time; não convida nem remove
  delete from jogos where id = vg; get diagnostics n = row_count; if n <> 0 then raise exception 'FALHOU: colaborador excluiu jogo'; end if;
  begin perform excluir_campeonato(vc); raise exception 'FALHOU: colaborador excluiu campeonato';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  delete from times where id = r.tt; get diagnostics n = row_count; if n <> 0 then raise exception 'FALHOU: colaborador excluiu time'; end if;
  begin perform criar_convite_colaborador(r.tt); raise exception 'FALHOU: colaborador convidou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform remover_colaborador(r.tt, r.c[1]); raise exception 'FALHOU: colaborador removeu outro';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  select count(*) into n from convocacoes; if n <> 0 then raise exception 'FALHOU: colaborador vê convocações'; end if;
  raise notice 'ok 5: colaborador não exclui, não convida nem remove';

  -- 6. colaborador não lê diário nem bem-estar, nem direto nas tabelas
  select count(*) into n from diario; if n <> 0 then raise exception 'FALHOU: colaborador leu diario'; end if;
  select count(*) into n from bem_estar; if n <> 0 then raise exception 'FALHOU: colaborador leu bem_estar'; end if;
  begin perform acompanhamento_do_time(r.tt); raise exception 'FALHOU: colaborador abriu acompanhamento';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  a := acompanhamento_do_time(r.tt);
  if a::text not like '%texto secreto do atleta%' then raise exception 'FALHOU: dono autorizado deveria ver o texto marcado'; end if;
  raise notice 'ok 6: colaborador não lê diário nem bem-estar (o dono autorizado continua vendo)';

  -- 7. removido perde acesso na hora
  perform remover_colaborador(r.tt, r.c[1]);
  perform set_config('request.jwt.claim.sub', r.c[1]::text, true);
  select count(*) into n from jogos where time_id = r.tt; if n <> 0 then raise exception 'FALHOU: removido ainda vê jogos (%)', n; end if;
  begin perform lancar_jogo(jsonb_build_object('time_id', r.tt, 'categoria', 'Sub-10', 'data_hora', now(), 'adversario', 'X', 'gols_pro', 0, 'gols_contra', 0), '[]'); raise exception 'FALHOU: removido lançou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  update jogos set gols_pro = 9 where id = vg; get diagnostics n = row_count; if n <> 0 then raise exception 'FALHOU: removido editou'; end if;
  begin perform elenco_completo_do_time(r.tt); raise exception 'FALHOU: removido viu elenco';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 7: removido perde o acesso na hora';

  -- 8. com uma vaga livre: convite novo funciona; vencido e cancelado não
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  x := criar_convite_colaborador(r.tt);
  perform cancelar_convite_colaborador(x);
  perform set_config('request.jwt.claim.sub', r.c[7]::text, true);
  begin perform aceitar_convite_colaborador(x); raise exception 'FALHOU: aceitou cancelado';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  x := criar_convite_colaborador(r.tt);
  reset role; update convites_colaborador set expira_em = now() - interval '1 minute' where codigo = x; set role authenticated;
  perform set_config('request.jwt.claim.sub', r.c[7]::text, true);
  begin perform aceitar_convite_colaborador(x); raise exception 'FALHOU: aceitou vencido';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  x := criar_convite_colaborador(r.tt);
  perform set_config('request.jwt.claim.sub', r.c[7]::text, true);
  perform aceitar_convite_colaborador(x);
  select count(*) into n from jogos where time_id = r.tt; if n <> 2 then raise exception 'FALHOU: novo colaborador não vê'; end if;
  raise notice 'ok 8: convite cancelado e vencido não valem; vaga liberada aceita outro';

  -- 9. dono continua igual: exclui campeonato e jogo
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  perform excluir_campeonato(vc);
  delete from jogos where id = vg; get diagnostics n = row_count; if n <> 1 then raise exception 'FALHOU: dono não excluiu jogo'; end if;
  raise notice 'ok 9: dono continua excluindo';
end $$;
reset role;
select 'TODOS OS TESTES 0047 PASSARAM' as resultado;
