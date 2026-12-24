-- Testes: diário único e regra de privacidade do técnico (0046). Dados fictícios.
\set ON_ERROR_STOP 1
reset role;
create temp table t46 (mae uuid, pai uuid, tec uuid, estranho uuid, j uuid, tt uuid, tf uuid, g1 uuid, g2 uuid, g3 uuid);
insert into t46 (mae, pai, tec, estranho) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) select mae, 'mae46@t.local', '{"nome":"Mae","maior_18":"true","aceitou_termos":"true"}' from t46;
insert into auth.users (id, email, raw_user_meta_data) select pai, 'pai46@t.local', '{"nome":"Pai","maior_18":"true","aceitou_termos":"true"}' from t46;
insert into auth.users (id, email, raw_user_meta_data) select tec, 'tec46@t.local', '{"nome":"Tec","maior_18":"true","aceitou_termos":"true"}' from t46;
insert into auth.users (id, email, raw_user_meta_data) select estranho, 'x46@t.local', '{"nome":"X","maior_18":"true","aceitou_termos":"true"}' from t46;
do $$
declare r t46; vj uuid; vtt uuid; vtf uuid; vg1 uuid; vg2 uuid; vg3 uuid;
begin
  select * into r from t46;
  insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('Atleta Teste', 'Tetê', '2016-01-01', r.mae) returning id into vj;
  insert into jogador_responsaveis (jogador_id, usuario_id, papel, status) values (vj, r.pai, 'responsavel', 'ativo') on conflict do nothing;
  insert into contas_plano (usuario_id, plano) values (r.mae, 'pro');
  insert into times (nome, modalidade, tipo, dono_id) values ('Time do Tec', 'futsal', 'tecnico', r.tec) returning id into vtt;
  insert into times (nome, modalidade, dono_id) values ('Time da Família', 'futsal', r.mae) returning id into vtf;
  insert into jogador_times (jogador_id, time_id, status) values (vj, vtt, 'ativo'), (vj, vtf, 'ativo');
  insert into jogos (time_id, data_hora, adversario, gols_pro, gols_contra, tipo, encerrado, categoria, lancado_por) values (vtt, now() - interval '3 days', 'Rival A', 1, 0, 'amistoso', true, 'Sub-10', r.tec) returning id into vg1;
  insert into jogos (time_id, data_hora, adversario, gols_pro, gols_contra, tipo, encerrado, categoria, lancado_por) values (vtf, now() - interval '2 days', 'Rival B', 2, 2, 'amistoso', true, 'Sub-10', r.mae) returning id into vg2;
  insert into jogos (time_id, data_hora, adversario, gols_pro, gols_contra, tipo, encerrado, categoria, lancado_por) values (vtt, now() - interval '10 days', 'Rival C', 0, 1, 'amistoso', true, 'Sub-10', r.tec) returning id into vg3;
  -- registro antigo, do formulário antigo (escrito quando o aviso dizia "Só a família lê")
  insert into diario (jogo_id, jogador_id, sentimento, sensacao, aprendizado, melhorar, criado_por) values (vg3, vj, 'muito_bem', 'texto antigo secreto', 'aprendi antigo', 'melhorar antigo', r.mae);
  update t46 set j = vj, tt = vtt, tf = vtf, g1 = vg1, g2 = vg2, g3 = vg3;
end $$;
grant select on t46 to authenticated;
set role authenticated;

do $$
declare r t46; a jsonb; n int;
begin
  select * into r from t46;

  -- 1. família salva (formulário único); dois toques não duplicam
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  perform salvar_diario_jogo(r.g1, r.j, 'ansioso', 'cansado', 'professor', 'partida secreta', 'meu gol', 'aprendi algo', null, null, 'familia');
  perform salvar_diario_jogo(r.g1, r.j, 'ansioso', 'cansado', 'professor', 'partida secreta', 'meu gol', 'aprendi algo', null, null, 'familia');
  select count(*) into n from diario where jogo_id = r.g1; if n <> 1 then raise exception 'FALHOU: diário duplicado (%)', n; end if;
  select count(*) into n from bem_estar where jogo_id = r.g1; if n <> 1 then raise exception 'FALHOU: bem-estar duplicado (%)', n; end if;
  perform salvar_diario_jogo(r.g2, r.j, 'normal', null, null, 'jogo do time da família', null, null, null, null, 'familia_professor');
  raise notice 'ok 1: salvar único, sem duplicar, opção Normal aceita';

  -- 2. editar o registro antigo sem perder nada (a tela manda todos os campos)
  perform salvar_diario_jogo(r.g3, r.j, 'bem', null, null, 'texto antigo secreto', null, 'aprendi antigo', 'melhorar antigo', null, 'familia');
  select count(*) into n from diario where jogo_id = r.g3 and sentimento = 'muito_bem' and melhorar = 'melhorar antigo' and aprendizado = 'aprendi antigo' and leitores = 'familia';
  if n <> 1 then raise exception 'FALHOU: registro antigo perdeu campo'; end if;
  raise notice 'ok 2: registro antigo editado sem perder campos';

  -- 3. estranho não escreve nem lê
  perform set_config('request.jwt.claim.sub', r.estranho::text, true);
  begin perform salvar_diario_jogo(r.g1, r.j, 'bem', null, null, 'x', null, null, null, null, 'familia'); raise exception 'FALHOU: estranho escreveu';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  select count(*) into n from diario where jogador_id = r.j; if n <> 0 then raise exception 'FALHOU: estranho leu diário'; end if;
  raise notice 'ok 3: estranho não escreve nem lê';

  -- 4. técnico SEM autorização: nada, nem direto nas tabelas
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  select count(*) into n from diario where jogador_id = r.j; if n <> 0 then raise exception 'FALHOU: técnico leu tabela diario'; end if;
  select count(*) into n from bem_estar where jogador_id = r.j; if n <> 0 then raise exception 'FALHOU: técnico leu tabela bem_estar'; end if;
  a := acompanhamento_do_time(r.tt);
  if jsonb_array_length(a->'atletas') <> 0 or (a->>'sem_autorizacao')::int <> 1 then raise exception 'FALHOU: sem autorização recebeu %', a; end if;
  raise notice 'ok 4: técnico sem autorização não recebe nada';

  -- 5. família autoriza: técnico recebe sentimento e "fora do jogo", sem textos "só família"
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  perform registrar_consentimento(r.j, 'bem_estar_tecnico', 'aceito', 'teste');
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  a := acompanhamento_do_time(r.tt);
  if a::text like '%partida secreta%' or a::text like '%meu gol%' or a::text like '%aprendi algo%' or a::text like '%aprendi antigo%' or a::text like '%texto antigo%' or a::text like '%muito_bem%' then
    raise exception 'FALHOU: texto só-família vazou: %', a; end if;
  if a::text like '%jogo do time da família%' or a::text like '%Rival B%' then raise exception 'FALHOU: jogo de outro time vazou'; end if;
  if a::text not like '%ansioso%' or a::text not like '%professor%' or a::text not like '%cansado%' then raise exception 'FALHOU: faltou sentimento/fora: %', a; end if;
  if a::text not like '%"bem"%' then raise exception 'FALHOU: faltou o sentimento do jogo antigo editado'; end if;
  raise notice 'ok 5: autorizado recebe só sentimento e fora do jogo';

  -- 6. atleta marca "Família e professor": técnico passa a receber os textos daquele registro
  perform set_config('request.jwt.claim.sub', r.mae::text, true);
  perform salvar_diario_jogo(r.g1, r.j, 'ansioso', 'cansado', 'professor', 'partida secreta', 'meu gol', 'aprendi algo', null, null, 'familia_professor');
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  a := acompanhamento_do_time(r.tt);
  if a::text not like '%partida secreta%' then raise exception 'FALHOU: texto marcado não chegou'; end if;
  if a::text like '%texto antigo%' then raise exception 'FALHOU: texto antigo (só família) vazou'; end if;
  raise notice 'ok 6: só os textos marcados "Família e professor" chegam';

  -- 7. o OUTRO responsável retira a autorização: efeito imediato
  perform set_config('request.jwt.claim.sub', r.pai::text, true);
  perform registrar_consentimento(r.j, 'bem_estar_tecnico', 'revogado', 'teste');
  perform set_config('request.jwt.claim.sub', r.tec::text, true);
  a := acompanhamento_do_time(r.tt);
  if jsonb_array_length(a->'atletas') <> 0 then raise exception 'FALHOU: continuou vendo depois da retirada: %', a; end if;
  raise notice 'ok 7: retirada por outro responsável vale na hora';

  -- 8. outro usuário não chama o acompanhamento do time
  perform set_config('request.jwt.claim.sub', r.estranho::text, true);
  begin perform acompanhamento_do_time(r.tt); raise exception 'FALHOU: estranho viu acompanhamento';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 8: só o técnico dono chama o acompanhamento';
end $$;
reset role;
select 'TODOS OS TESTES 0046 PASSARAM' as resultado;
