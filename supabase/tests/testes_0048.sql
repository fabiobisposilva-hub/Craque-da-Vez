-- Testes: só o admin muda a liberação (0048). Dados fictícios.
\set ON_ERROR_STOP 1
reset role;
create temp table t48 (adm uuid, rec uuid, ok uuid);
insert into t48 values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) select adm, 'adm48@t.local', '{"nome":"Adm","maior_18":"true","aceitou_termos":"true"}' from t48;
insert into auth.users (id, email, raw_user_meta_data) select rec, 'rec48@t.local', '{"nome":"Rec","maior_18":"true","aceitou_termos":"true"}' from t48;
insert into auth.users (id, email, raw_user_meta_data) select ok, 'ok48@t.local', '{"nome":"Ok","maior_18":"true","aceitou_termos":"true"}' from t48;
insert into admins (usuario_id) select adm from t48;
update usuarios set aprovacao = 'recusado', termos_aceitos_em = null where id = (select rec from t48);
grant select on t48 to authenticated;
set role authenticated;
do $$
declare r t48; n int;
begin
  select * into r from t48;
  -- 1. conta recusada não se libera (nem aprovado_em, nem termos)
  perform set_config('request.jwt.claim.sub', r.rec::text, true);
  begin update usuarios set aprovacao = 'liberado' where id = r.rec; raise exception 'FALHOU: se liberou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin update usuarios set aprovado_em = now() where id = r.rec; raise exception 'FALHOU: mudou aprovado_em';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin update usuarios set termos_aceitos_em = now() - interval '1 year' where id = r.rec; raise exception 'FALHOU: forjou termos';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin insert into jogadores (nome, apelido, data_nascimento, criado_por) values ('X', 'X', '2016-01-01', r.rec); raise exception 'FALHOU: recusada criou atleta';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 1: conta recusada não muda a própria liberação';

  -- 2. o que o app usa continua: aceitar termos, celular, marcar acesso, editar o próprio nome
  perform aceitar_termos_conta('teste', 'teste');
  perform atualizar_meu_celular('61 99999-0000');
  perform marcar_acesso();
  update usuarios set nome = 'Rec Novo' where id = r.rec;
  select count(*) into n from usuarios where id = r.rec and termos_aceitos_em is not null and telefone = '61999990000' and nome = 'Rec Novo' and aprovacao = 'recusado';
  if n <> 1 then raise exception 'FALHOU: funções do app pararam'; end if;
  raise notice 'ok 2: termos, celular, acesso e nome continuam funcionando';

  -- 3. admin libera pela função
  perform set_config('request.jwt.claim.sub', r.adm::text, true);
  perform definir_aprovacao(r.rec, 'liberado');
  perform set_config('request.jwt.claim.sub', r.rec::text, true);
  if not usuario_liberado() then raise exception 'FALHOU: admin não liberou'; end if;
  raise notice 'ok 3: admin libera normalmente';

  -- 4. conta liberada também não muda a própria situação
  perform set_config('request.jwt.claim.sub', r.ok::text, true);
  begin update usuarios set aprovacao = 'pendente' where id = r.ok; raise exception 'FALHOU: liberada mudou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'ok 4: ninguém mexe na própria liberação';
end $$;
reset role;
