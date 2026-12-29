-- Testes: funções e leituras só com o necessário (0050). Dados fictícios.
\set ON_ERROR_STOP 1
reset role;
create temp table t50 (pai uuid, tec uuid, est uuid, rec uuid, j uuid, tf uuid, tt uuid);
insert into t50 values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) select x, n || '50@t.local', jsonb_build_object('nome', n, 'maior_18', 'true', 'aceitou_termos', 'true')
  from t50, lateral (values (pai, 'pai'), (tec, 'tec'), (est, 'est'), (rec, 'rec')) v(x, n);
update usuarios set aprovacao = 'recusado' where id = (select rec from t50);
do $$ declare r t50; v uuid; begin
  select * into r from t50;
  insert into jogadores (nome, apelido, data_nascimento, criado_por, visibilidade) values ('Lia Teste', 'Lia', '2016-01-01', r.pai, 'publico') returning id into v; update t50 set j = v;
  insert into times (nome, modalidade, tipo, dono_id) values ('Segredo Familiar 50', 'futsal', 'particular', r.pai) returning id into v; update t50 set tf = v;
  insert into jogador_times (jogador_id, time_id, status) values ((select j from t50), v, 'ativo');
  insert into times (nome, modalidade, tipo, dono_id) values ('Escolinha Aberta 50', 'futsal', 'tecnico', r.tec) returning id into v; update t50 set tt = v;
end $$;
grant select on t50 to authenticated, anon;
set role authenticated;
do $$ declare r t50; begin
  select * into r from t50;
  -- F8
  perform set_config('request.jwt.claim.sub', r.est::text, true);
  if exists (select 1 from nomes_de_times() where nome = 'Segredo Familiar 50') then raise exception 'FALHOU: estranho viu time particular'; end if;
  if not exists (select 1 from nomes_de_times() where nome = 'Escolinha Aberta 50') then raise exception 'FALHOU: sumiu time de técnico'; end if;
  perform set_config('request.jwt.claim.sub', r.pai::text, true);
  if not exists (select 1 from nomes_de_times() where nome = 'Segredo Familiar 50') then raise exception 'FALHOU: família não vê o próprio time'; end if;
  raise notice 'ok 1: nomes de times sem os particulares de outras famílias';
  -- F9
  begin perform atleta_pelo_nome(r.tf, 'Lia'); raise exception 'FALHOU: atleta_pelo_nome aberto';
  exception when insufficient_privilege then null; end;
  begin perform eh_pro_usuario(r.pai); raise exception 'FALHOU: eh_pro_usuario aberto';
  exception when insufficient_privilege then null; end;
  perform familia_pro(r.j);   -- o app usa: continua funcionando para quem está logado
  raise notice 'ok 2: funções internas fechadas; familia_pro segue para logados';
  -- F10
  perform set_config('request.jwt.claim.sub', r.est::text, true);
  if not exists (select 1 from perfil_publico where id = r.j) then raise exception 'FALHOU: conta liberada não vê perfil público'; end if;
  perform set_config('request.jwt.claim.sub', r.rec::text, true);
  if exists (select 1 from perfil_publico) then raise exception 'FALHOU: conta recusada vê perfil público'; end if;
  raise notice 'ok 3: perfil público só para conta liberada';
end $$;
reset role;
set role anon;
do $$ begin perform familia_pro((select j from t50)); raise exception 'FALHOU: familia_pro sem login';
exception when insufficient_privilege then raise notice 'ok 4: sem login não pergunta se é Pro'; end $$;
reset role;
-- uso interno continua: a súmula acha o atleta pelo nome
do $$ begin if atleta_pelo_nome((select tf from t50), 'Lia') is null then raise exception 'FALHOU: uso interno quebrou'; end if; raise notice 'ok 5: uso interno de atleta_pelo_nome continua'; end $$;
