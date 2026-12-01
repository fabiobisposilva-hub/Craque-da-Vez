-- Testes: súmula do técnico alimenta o desempenho do atleta (0021)
do $$
declare tec uuid := gen_random_uuid(); pai uuid := gen_random_uuid(); t uuid; j uuid; j2 uuid; g uuid; r record;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (tec, 'tec21@t.local', '{"nome":"Técnico","maior_18":"true","aceitou_termos":"true"}'),
    (pai, 'pai21@t.local', '{"nome":"Pai","maior_18":"true","aceitou_termos":"true"}');
  update usuarios set aprovacao = 'liberado' where id in (tec, pai);
  perform set_config('request.jwt.claim.sub', pai::text, true);
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Miguel Bispo Baldez', 'Bispo', '2016-11-01', pai) returning id into j;
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Otto Lima', 'Ottinho', '2016-05-01', pai) returning id into j2;
  perform set_config('request.jwt.claim.sub', tec::text, true);
  insert into times (nome, modalidade, tipo, dono_id) values ('Escola X', 'futsal', 'tecnico', tec) returning id into t;
  reset role;
  insert into jogador_times (jogador_id, time_id, status) values (j, t, 'ativo'), (j2, t, 'ativo');
  perform set_config('request.jwt.claim.sub', tec::text, true);
  insert into jogos (time_id, categoria, data_hora, adversario, gols_pro, gols_contra, lancado_por) values (t, 'Sub-10', now() - interval '1 hour', 'Y', 3, 2, tec) returning id into g;
  update jogos set escalacao = '[{"nome":"bispo","posicao":"Pivô","titular":true,"gols":2,"assistencias":1,"craque":true},
    {"nome":"Otto","posicao":"Goleiro","titular":true,"defesas":7,"defesas_dificeis":3},
    {"nome":"Cadu","posicao":"Fixo","titular":true,"gols":1}]' where id = g;
  select * into r from jogo_participacoes where jogo_id = g and jogador_id = j;
  if r.gols <> 2 or r.assistencias <> 1 or not r.craque_do_jogo then raise exception 'FALHOU: números do Bispo (apelido)'; end if;
  select * into r from jogo_participacoes where jogo_id = g and jogador_id = j2;
  if not r.goleiro or r.defesas <> 7 or r.defesas_dificeis <> 3 or r.gols_sofridos <> 2 then raise exception 'FALHOU: goleiro pelo primeiro nome'; end if;
  if (select count(*) from jogo_participacoes where jogo_id = g) <> 2 then raise exception 'FALHOU: Cadu (sem conta) não deveria virar participação'; end if;
  -- técnico tira o Otto da súmula
  update jogos set escalacao = '[{"nome":"Bispo","posicao":"Pivô","titular":true,"gols":3}]' where id = g;
  if exists (select 1 from jogo_participacoes where jogo_id = g and jogador_id = j2) then raise exception 'FALHOU: Otto saiu da súmula e ficou no jogo'; end if;
  if (select gols from jogo_participacoes where jogo_id = g and jogador_id = j) <> 3 then raise exception 'FALHOU: atualizar gols'; end if;
  raise notice 'ok testes_0021';
end $$;
