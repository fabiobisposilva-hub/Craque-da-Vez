-- Testes: código do time seguro e vínculo que não troca de time (0049). Dados fictícios.
\set ON_ERROR_STOP 1
reset role;
create temp table t49 (tec uuid, mae uuid, pai uuid, invasor uuid, jm uuid, jp uuid, ji uuid, tt uuid, tf uuid, cod_tec text, cod_fam text, conv text);
insert into t49 (tec, mae, pai, invasor) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) select x, n || '49@t.local', jsonb_build_object('nome', n, 'maior_18', 'true', 'aceitou_termos', 'true')
  from t49, lateral (values (tec, 'tec'), (mae, 'mae'), (pai, 'pai'), (invasor, 'inv')) v(x, n);
do $$
declare r t49; v uuid;
begin
  select * into r from t49;
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Mia Teste', 'Mia', '2016-01-01', r.mae) returning id into v; update t49 set jm = v;
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Pepe Teste', 'Pepe', '2016-01-01', r.pai) returning id into v; update t49 set jp = v;
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Ivo Teste', 'Ivo', '2016-01-01', r.invasor) returning id into v; update t49 set ji = v;
  insert into times (nome, modalidade, tipo, dono_id, codigo) values ('Escolinha 49', 'futsal', 'tecnico', r.tec, 'ABC123') returning id into v; update t49 set tt = v, cod_tec = 'ABC123';
  insert into times (nome, modalidade, tipo, dono_id, codigo) values ('Familia 49', 'futsal', 'particular', r.pai, 'FAM999') returning id into v; update t49 set tf = v, cod_fam = 'FAM999';
  insert into jogador_times (jogador_id, time_id, status) values ((select jp from t49), v, 'ativo');
  insert into jogos (time_id, data_hora, adversario, gols_pro, gols_contra, tipo, encerrado, categoria, lancado_por, origem, local) values (v, now(), 'Rival', 1, 0, 'amistoso', true, 'Sub-10', r.pai, 'responsavel', 'Endereço da família');
  insert into convites_responsavel (jogador_id, criado_por, codigo) values ((select jp from t49), r.pai, 'CONV4949') ;
end $$;
grant select on t49 to authenticated;
set role authenticated;
do $$
declare r t49; x uuid; a jsonb; i int; n int;
begin
  select * into r from t49;
  -- 1. código certo de técnico continua entrando (prévia + entrar)
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  a := time_pelo_codigo('abc123');
  if a ->> 'nome' <> 'Escolinha 49' then raise exception 'FALHOU: prévia do técnico %', a; end if;
  x := entrar_no_time('ABC123', r.jm, null, null, null, '61999990000');
  if x is distinct from r.tt then raise exception 'FALHOU: não entrou no time do técnico'; end if;
  raise notice 'ok 1: código do técnico continua funcionando';

  -- 2. código de time de família não serve mais
  perform set_config('request.jwt.claim.sub', r.invasor::text, true);
  if time_pelo_codigo(r.cod_fam) is not null then raise exception 'FALHOU: prévia do time da família'; end if;
  if entrar_no_time(r.cod_fam, r.ji) is not null then raise exception 'FALHOU: entrou no time da família pelo código'; end if;
  if eh_codigo_de_time(r.cod_fam) then raise exception 'FALHOU: código da família reconhecido'; end if;
  raise notice 'ok 2: código de time de família não entra';

  -- 3. limite: 20 códigos errados por hora (incompletos não contam); depois, nem o certo passa
  for i in 1..30 loop perform time_pelo_codigo('ZZ'); end loop;           -- digitando: não conta
  -- (os 3 códigos de família do passo 2 já contaram: 3 + 14 = 17)
  for i in 1..14 loop perform time_pelo_codigo('ERR' || lpad(i::text, 3, '0')); end loop;
  if time_pelo_codigo('ABC123') is null then raise exception 'FALHOU: bloqueou cedo demais'; end if;
  begin perform time_pelo_codigo('ERR999'); perform time_pelo_codigo('ERR998'); perform time_pelo_codigo('ERR997'); exception when others then raise exception 'FALHOU: bloqueou antes de 20: %', sqlerrm; end;
  begin perform time_pelo_codigo('ABC123'); raise exception 'FALHOU: sem limite';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; if sqlerrm not like 'Muitas tentativas%' then raise exception 'FALHOU: mensagem %', sqlerrm; end if; end;
  begin perform entrar_no_time('ABC123', r.ji); raise exception 'FALHOU: entrou bloqueado';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  if eh_codigo_de_time('ABC123') then raise exception 'FALHOU: eh_codigo_de_time sem limite'; end if;
  raise notice 'ok 3: 20 códigos errados por hora; digitação incompleta não conta';

  -- 4. o limite é de cada conta; código de convite da família não conta como erro
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  if time_pelo_codigo('ABC123') is null then raise exception 'FALHOU: limite vazou para outra conta'; end if;
  for i in 1..25 loop perform eh_codigo_de_time('CONV4949'); end loop;
  if time_pelo_codigo('ABC123') is null then raise exception 'FALHOU: convite da família contou como erro'; end if;
  raise notice 'ok 4: limite por conta; convite da família não conta';

  -- 5. F14: vínculo não troca de time nem de atleta
  begin update jogador_times set time_id = r.tf where jogador_id = r.jm and time_id = r.tt; raise exception 'FALHOU: trocou o time do vínculo';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  select count(*) into n from jogos where time_id = r.tf;
  if n <> 0 then raise exception 'FALHOU: mãe vê jogos da família'; end if;
  -- o resto continua editável (no time da família, a própria família edita)
  perform set_config('request.jwt.claim.sub', r.pai::text, true);
  update jogador_times set posicao = 'Ala' where jogador_id = r.jp and time_id = r.tf;
  if not exists (select 1 from jogador_times where jogador_id = r.jp and time_id = r.tf and posicao = 'Ala') then raise exception 'FALHOU: não editou a posição'; end if;
  begin update jogador_times set time_id = r.tt where jogador_id = r.jp and time_id = r.tf; raise exception 'FALHOU: pai trocou o time do vínculo';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 5: vínculo não troca de time; posição continua editável';

  -- 6. sem login: nada
  perform set_config('request.jwt.claim.sub', '', true);
  if time_pelo_codigo('ABC123') is not null then raise exception 'FALHOU: sem login viu prévia'; end if;
  raise notice 'ok 6: sem login não vê nada';
end $$;
reset role;
-- 7. sem acesso à tabela de tentativas
set role authenticated;
do $$ begin perform count(*) from tentativas_codigo; raise exception 'FALHOU: leu tentativas';
exception when insufficient_privilege then raise notice 'ok 7: tabela de tentativas fechada'; end $$;
reset role;
-- 8. time novo ganha código de 8 letras
do $$ declare c text; begin
  insert into times (nome, modalidade, tipo, dono_id) values ('Novo 49', 'futsal', 'tecnico', (select tec from t49)) returning codigo into c;
  if length(c) <> 8 then raise exception 'FALHOU: código novo com % letras', length(c); end if;
  raise notice 'ok 8: time novo com código de 8 letras';
end $$;
