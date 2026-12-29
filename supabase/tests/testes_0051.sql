-- Testes: a família decide o aniversário para o técnico e as fotos para os amigos (0051). Dados fictícios.
\set ON_ERROR_STOP 1
reset role;
create temp table t51 (mae uuid, tec uuid, amigo uuid, avo uuid, j uuid, tt uuid, foto text);
insert into t51 (mae, tec, amigo, avo) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) select x, n || '51@t.local', jsonb_build_object('nome', n, 'maior_18', 'true', 'aceitou_termos', 'true')
  from t51, lateral (values (mae, 'mae'), (tec, 'tec'), (amigo, 'amigo'), (avo, 'avo')) v(x, n);
do $$ declare r t51; v uuid; begin
  select * into r from t51;
  insert into jogadores (nome, apelido, data_nascimento, criado_por, visibilidade) values ('Rui Teste', 'Rui', '2016-03-12', r.mae, 'aprovados') returning id into v;
  update t51 set j = v, foto = v || '/perfil.jpg';
  update jogadores set foto_url = v || '/perfil.jpg' where id = v;
  insert into contas_plano (usuario_id, plano) values (r.mae, 'pro') on conflict do nothing;   -- torcida da família é do Pro
  insert into jogador_responsaveis (jogador_id, usuario_id, papel, status) values (v, r.avo, 'leitor', 'ativo');
  insert into seguidores_aprovados (jogador_id, usuario_id, aprovado_por) values (v, r.amigo, r.mae);
  insert into times (nome, modalidade, tipo, dono_id, codigo) values ('Escola 51', 'futsal', 'tecnico', r.tec, 'ESC051') returning id into v; update t51 set tt = v;
end $$;
grant select on t51 to authenticated;
set role authenticated;
do $$ declare r t51; a jsonb; begin
  select * into r from t51;
  -- F3: entrar sem marcar → técnico não vê o aniversário
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  perform entrar_no_time('ESC051', r.j);
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  a := elenco_completo_do_time(r.tt) -> 0;
  if a ->> 'aniversario' is not null then raise exception 'FALHOU: técnico viu aniversário sem a família marcar'; end if;
  if a ->> 'nome' <> 'Rui Teste' then raise exception 'FALHOU: sumiu o nome'; end if;
  raise notice 'ok 1: sem marcar, técnico não vê o aniversário';
  -- técnico não consegue ligar sozinho
  begin update jogador_times set mostra_aniversario = true where jogador_id = r.j and time_id = r.tt; raise exception 'FALHOU: técnico ligou o aniversário';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 2: técnico não muda a escolha da família';
  -- família liga → técnico vê dia e mês
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  update jogador_times set mostra_aniversario = true where jogador_id = r.j and time_id = r.tt;
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  if elenco_completo_do_time(r.tt) -> 0 ->> 'aniversario' <> '03-12' then raise exception 'FALHOU: família marcou e técnico não viu'; end if;
  raise notice 'ok 3: família marcou, técnico vê dia e mês';
  -- entrar marcando direto
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  update jogador_times set mostra_aniversario = false where jogador_id = r.j and time_id = r.tt;
  perform entrar_no_time('ESC051', r.j, null, null, null, null, true);
  if not (select mostra_aniversario from jogador_times where jogador_id = r.j and time_id = r.tt) then raise exception 'FALHOU: entrar marcando'; end if;
  raise notice 'ok 4: entrar já marcando funciona';

  -- F4: amigo não vê fotos com o botão desligado
  perform set_config('request.jwt.claim.sub', r.amigo::text, true);
  a := perfil_seguido(r.j);
  if a ->> 'foto' is not null or a ->> 'papel' is not null then raise exception 'FALHOU: amigo viu foto desligada'; end if;
  if a ->> 'apelido' <> 'Rui' then raise exception 'FALHOU: amigo perdeu o apelido'; end if;
  if seguidor_pode_ver_arquivo('fotos', r.foto) then raise exception 'FALHOU: amigo abre o arquivo da foto'; end if;
  raise notice 'ok 5: botão desligado, amigo vê apelido e jogos, sem fotos';
  -- avó (torcida da família) continua vendo
  perform set_config('request.jwt.claim.sub', r.avo::text, true);
  if perfil_seguido(r.j) ->> 'foto' is null then raise exception 'FALHOU: avó perdeu a foto'; end if;
  raise notice 'ok 6: torcida da família continua vendo a foto';
  -- amigo não liga sozinho
  perform set_config('request.jwt.claim.sub', r.amigo::text, true);
  update jogadores set amigos_veem_fotos = true where id = r.j;
  if (select amigos_veem_fotos from jogadores where id = r.j) then raise exception 'FALHOU: amigo ligou'; end if;
  -- família liga → amigo vê
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  update jogadores set amigos_veem_fotos = true where id = r.j;
  perform set_config('request.jwt.claim.sub', r.amigo::text, true);
  if perfil_seguido(r.j) ->> 'foto' is null or not seguidor_pode_ver_arquivo('fotos', r.foto) then raise exception 'FALHOU: família ligou e amigo não viu'; end if;
  raise notice 'ok 7: família ligou, amigo vê as fotos; amigo não liga sozinho';
end $$;
reset role;
-- vínculos que já existiam continuam mostrando o aniversário
do $$ begin
  if (select column_default from information_schema.columns where table_name = 'jogador_times' and column_name = 'mostra_aniversario') <> 'false' then raise exception 'FALHOU: padrão'; end if;
  raise notice 'ok 8: vínculos novos começam desmarcados';
end $$;
