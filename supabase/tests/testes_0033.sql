-- Testes: seguir o atleta com aprovação do responsável (0033)
reset role;
create temp table t33 (pai uuid, amigo uuid);
insert into t33 values (gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) select pai, 'pai33@t.local', '{"nome":"Pai","maior_18":"true","aceitou_termos":"true"}' from t33;
insert into auth.users (id, email, raw_user_meta_data) select amigo, 'amigo33@t.local', '{"nome":"Amigo","maior_18":"true","aceitou_termos":"true"}' from t33;
update usuarios set aprovacao = 'liberado' where id in (select pai from t33 union select amigo from t33);
grant select on t33 to authenticated;
set role authenticated;
do $$
declare pai uuid; amigo uuid; j uuid; c text; c2 text; r record; n int;
begin
  select t.pai, t.amigo into pai, amigo from t33 t;
  perform set_config('request.jwt.claim.sub', pai::text, true);
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Miguel Bispo', 'Bispo', '2016-11-01', pai) returning id into j;
  c := link_de_seguir(j);
  if c is null or link_de_seguir(j) <> c then raise exception 'FALHOU: link deve ser fixo'; end if;

  -- amigo não consegue gerar link nem ver o perfil antes de aprovado
  perform set_config('request.jwt.claim.sub', amigo::text, true);
  begin perform link_de_seguir(j); raise exception 'FALHOU: amigo gerou link'; exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  select * into r from pedir_para_seguir(lower(c));
  if r.situacao <> 'pedido' or r.apelido <> 'Bispo' then raise exception 'FALHOU: pedido %', r; end if;
  if exists (select 1 from perfil_publico where id = j) then raise exception 'FALHOU: viu antes de aprovar'; end if;
  if exists (select 1 from jogadores where id = j) then raise exception 'FALHOU: amigo vê a tabela de jogadores'; end if;

  -- pai aprova
  perform set_config('request.jwt.claim.sub', pai::text, true);
  select count(*) into n from seguidores_do_jogador(j) where situacao = 'pedido';
  if n <> 1 then raise exception 'FALHOU: pedido não apareceu'; end if;
  perform decidir_seguidor(j, amigo, 'aprovar');

  perform set_config('request.jwt.claim.sub', amigo::text, true);
  if not exists (select 1 from perfil_publico where id = j) then raise exception 'FALHOU: seguidor não vê o perfil público'; end if;
  if exists (select 1 from jogadores where id = j) then raise exception 'FALHOU: seguidor vê dados completos'; end if;
  if (select situacao from pedir_para_seguir(c)) <> 'seguindo' then raise exception 'FALHOU: situação seguindo'; end if;

  -- novo link invalida o anterior; remover tira o acesso
  perform set_config('request.jwt.claim.sub', pai::text, true);
  c2 := link_de_seguir(j, true);
  if c2 = c then raise exception 'FALHOU: link novo igual'; end if;
  perform decidir_seguidor(j, amigo, 'remover');
  perform set_config('request.jwt.claim.sub', amigo::text, true);
  if exists (select 1 from perfil_publico where id = j) then raise exception 'FALHOU: removido ainda vê'; end if;
  begin perform pedir_para_seguir(c); raise exception 'FALHOU: link velho funcionou'; exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok testes_0033';
end $$;
reset role;
