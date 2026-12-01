-- Testes: entrar no time do técnico depois do jogo lançado já conta os números (0024)
do $$
declare tec uuid := gen_random_uuid(); t uuid; j uuid; g uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data) values (tec, 'tec24@t.local', '{"nome":"Técnico Pai","maior_18":"true","aceitou_termos":"true"}');
  update usuarios set aprovacao = 'liberado' where id = tec;
  perform set_config('request.jwt.claim.sub', tec::text, true);
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Miguel Bispo', 'Bispo', '2016-11-01', tec) returning id into j;
  insert into times (nome, modalidade, tipo, dono_id, codigo) values ('Magnus Téc', 'futsal', 'tecnico', tec, 'ZZ2424') returning id into t;
  insert into jogos (time_id, categoria, data_hora, adversario, gols_pro, gols_contra, lancado_por, escalacao)
    values (t, 'Sub-10', now() - interval '1 hour', 'Gama', 4, 0, tec, '[{"nome":"Bispo","posicao":"Pivô","titular":true,"gols":2,"assistencias":1}]') returning id into g;
  if exists (select 1 from jogo_participacoes where jogo_id = g) then raise exception 'FALHOU: contou antes de entrar no time'; end if;
  perform entrar_no_time('zz2424', j);
  if (select gols from jogo_participacoes where jogo_id = g and jogador_id = j) is distinct from 2 then raise exception 'FALHOU: não contou ao entrar no time'; end if;
  raise notice 'ok testes_0024';
end $$;
