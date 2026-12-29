-- Testes: seguidor vê foto do perfil, troféus, papel de parede e jogos passados (0034)
reset role;
create temp table t34 (pai uuid, amigo uuid, estranho uuid);
insert into t34 values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) select pai, 'pai34@t.local', '{"nome":"Pai","maior_18":"true","aceitou_termos":"true"}' from t34;
insert into auth.users (id, email, raw_user_meta_data) select amigo, 'amigo34@t.local', '{"nome":"Amigo","maior_18":"true","aceitou_termos":"true"}' from t34;
insert into auth.users (id, email, raw_user_meta_data) select estranho, 'x34@t.local', '{"nome":"X","maior_18":"true","aceitou_termos":"true"}' from t34;
update usuarios set aprovacao = 'liberado' where id in (select pai from t34 union select amigo from t34 union select estranho from t34);
alter table t34 add column jid uuid;
do $$
declare pai uuid; j uuid; t uuid; c uuid; g uuid;
begin
  select x.pai into pai from t34 x;
  insert into jogadores (nome, apelido, data_nascimento, criado_por, foto_url) values ('Miguel Bispo', 'Bispo', '2016-11-01', pai, 'x') returning id into j;
  update jogadores set foto_url = j || '/foto-1.jpg' where id = j;
  -- desde a 0051 a família precisa ligar "amigos veem as fotos"; aqui ela ligou
  if exists (select 1 from information_schema.columns where table_name = 'jogadores' and column_name = 'amigos_veem_fotos') then
    execute 'update jogadores set amigos_veem_fotos = true where id = $1' using j;
  end if;
  update t34 set jid = j;
  insert into times (nome, modalidade, dono_id) values ('Magnus', 'futsal', pai) returning id into t;
  insert into jogador_times (jogador_id, time_id) values (j, t);
  insert into campeonatos (time_id, nome, temporada, situacao, criado_por) values (t, 'Copa', 2026, 'campeao', pai) returning id into c;
  insert into jogos (time_id, data_hora, adversario, gols_pro, gols_contra, tipo, campeonato_id, local, encerrado, categoria, lancado_por)
    values (t, now() - interval '2 days', 'Impacto', 3, 2, 'campeonato', c, 'Ginásio secreto', true, 'Sub-10', pai) returning id into g;
  insert into jogo_participacoes (jogo_id, jogador_id, gols, assistencias, craque_do_jogo) values (g, j, 1, 1, true);
  insert into jogos (time_id, data_hora, adversario, tipo, local, categoria, lancado_por) values (t, now() + interval '3 days', 'Futuro FC', 'amistoso', 'Rua X', 'Sub-10', pai);
  insert into trofeu_fotos (jogador_id, chave, caminho, enviado_por) values (j, 'camp:' || c, j || '/trofeu-1.jpg', pai);
  insert into papeis_de_parede (usuario_id, alvo, caminho) values (pai, j::text, 'papeis/' || pai || '/papel.jpg');
  insert into storage.objects (bucket_id, name) values ('fotos', j || '/foto-1.jpg'), ('fotos', j || '/trofeu-1.jpg'),
    ('fotos', j || '/galeria-privada.jpg'), ('papeis', pai || '/papel.jpg'), ('papeis', pai || '/outro.jpg');
end $$;
grant select on t34 to authenticated;
set role authenticated;
do $$
declare pai uuid; amigo uuid; estranho uuid; j uuid; p jsonb; n int; cod text;
begin
  select x.pai, x.amigo, x.estranho, x.jid into pai, amigo, estranho, j from t34 x;
  -- antes de seguir: nada
  perform set_config('request.jwt.claim.sub', amigo::text, true);
  begin perform perfil_seguido(j); raise exception 'FALHOU: viu sem seguir'; exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  select count(*) into n from storage.objects where name like '%' || j || '%' or name like pai || '%';
  if n <> 0 then raise exception 'FALHOU: viu % arquivos sem seguir', n; end if;

  perform set_config('request.jwt.claim.sub', pai::text, true);
  cod := link_de_seguir(j);
  perform set_config('request.jwt.claim.sub', amigo::text, true);
  perform pedir_para_seguir(cod);
  perform set_config('request.jwt.claim.sub', pai::text, true);
  perform decidir_seguidor(j, amigo, 'aprovar');

  -- seguidor
  perform set_config('request.jwt.claim.sub', amigo::text, true);
  p := perfil_seguido(j);
  if p->>'apelido' <> 'Bispo' or (p->>'jogos')::int <> 1 or (p->>'gols')::int <> 1 or (p->>'craque')::int <> 1 then raise exception 'FALHOU: números %', p; end if;
  if jsonb_array_length(p->'lista') <> 1 then raise exception 'FALHOU: jogo futuro apareceu'; end if;
  if p::text like '%Ginásio%' or p::text like '%Rua X%' or p::text like '%2016%' or p::text like '%Miguel%' then raise exception 'FALHOU: vazou dado privado %', p; end if;
  if jsonb_array_length(p->'titulos') <> 1 or p->>'papel' is null then raise exception 'FALHOU: títulos/papel %', p; end if;
  if not exists (select 1 from quem_eu_sigo() x where x = j) then raise exception 'FALHOU: quem_eu_sigo'; end if;
  select count(*) into n from storage.objects where bucket_id = 'fotos' and name in (j || '/foto-1.jpg', j || '/trofeu-1.jpg');
  if n <> 2 then raise exception 'FALHOU: não vê foto/troféu (%)', n; end if;
  if exists (select 1 from storage.objects where name = j || '/galeria-privada.jpg') then raise exception 'FALHOU: vê foto da galeria'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'papeis' and name = pai || '/papel.jpg') then raise exception 'FALHOU: não vê papel'; end if;
  if exists (select 1 from storage.objects where name = pai || '/outro.jpg') then raise exception 'FALHOU: vê outro arquivo do pai'; end if;

  -- estranho não vê; removido perde tudo
  perform set_config('request.jwt.claim.sub', estranho::text, true);
  if exists (select 1 from storage.objects where name like j || '%') then raise exception 'FALHOU: estranho vê arquivo'; end if;
  perform set_config('request.jwt.claim.sub', pai::text, true);
  perform decidir_seguidor(j, amigo, 'remover');
  perform set_config('request.jwt.claim.sub', amigo::text, true);
  if exists (select 1 from storage.objects where name like j || '%') then raise exception 'FALHOU: removido vê arquivo'; end if;
  begin perform perfil_seguido(j); raise exception 'FALHOU: removido vê perfil'; exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok testes_0034';
end $$;
reset role;
