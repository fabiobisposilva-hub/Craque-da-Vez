-- Craque da Vez: cadastro sem burocracia.
-- - Conta nova já entra liberada (o administrador continua podendo bloquear depois).
-- - Celular opcional. Entrar com Google: a conta é criada e o app pede o aceite dos termos num toque.
-- Pode rodar mais de uma vez. Não apaga dados.

alter table public.usuarios alter column aprovacao set default 'liberado';
update public.usuarios set aprovacao = 'liberado', aprovado_em = coalesce(aprovado_em, now()) where aprovacao = 'pendente';

create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}');
  nasc date := nullif(meta ->> 'data_nascimento', '')::date;
  por_email boolean := coalesce(new.raw_app_meta_data ->> 'provider', 'email') = 'email';
  versao text := coalesce(nullif(meta ->> 'versao_termos', ''), '1.1');
  nome text := coalesce(nullif(trim(meta ->> 'nome'), ''), nullif(trim(meta ->> 'full_name'), ''), nullif(trim(meta ->> 'name'), ''), split_part(new.email, '@', 1));
begin
  if por_email then
    if nasc is null and coalesce(meta ->> 'maior_18', '') <> 'true' then
      raise exception 'Confirme que você tem 18 anos ou mais.';
    end if;
    if nasc is not null and age(current_date, nasc) < interval '18 years' then
      raise exception 'Você precisa ter 18 anos ou mais para criar uma conta. Peça para seu pai, mãe ou responsável criar a conta e cadastrar você.';
    end if;
    if coalesce(meta ->> 'aceitou_termos', '') <> 'true' then
      raise exception 'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.';
    end if;
  end if;
  insert into usuarios (id, nome, data_nascimento, telefone, termos_aceitos_em)
  values (new.id, nome, nasc, nullif(regexp_replace(coalesce(meta ->> 'telefone', ''), '\D', '', 'g'), ''), case when por_email then now() end);
  if por_email then
    insert into consentimentos (usuario_id, tipo, valor, versao_documento, user_agent)
    values (new.id, 'maior_18', 'aceito', versao, left(meta ->> 'user_agent', 300)),
           (new.id, 'termos_uso', 'aceito', versao, left(meta ->> 'user_agent', 300)),
           (new.id, 'politica_privacidade', 'aceito', versao, left(meta ->> 'user_agent', 300));
  end if;
  return new;
end $$;

-- Quem entrou com Google aceita aqui (um toque no app)
create or replace function public.aceitar_termos_conta(p_versao text, p_user_agent text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  update usuarios set termos_aceitos_em = now() where id = auth.uid() and termos_aceitos_em is null;
  insert into consentimentos (usuario_id, tipo, valor, versao_documento, user_agent)
  values (auth.uid(), 'maior_18', 'aceito', p_versao, left(p_user_agent, 300)),
         (auth.uid(), 'termos_uso', 'aceito', p_versao, left(p_user_agent, 300)),
         (auth.uid(), 'politica_privacidade', 'aceito', p_versao, left(p_user_agent, 300));
end $$;

-- Situação da conta para o app: 'termos' (falta aceitar), 'recusado' (bloqueada) ou 'liberado'
create or replace function public.minha_aprovacao() returns text
language sql stable security definer set search_path = public as $$
  select case
    when public.eh_admin() then 'liberado'
    when (select termos_aceitos_em from usuarios where id = auth.uid()) is null then 'termos'
    else (select aprovacao from usuarios where id = auth.uid()) end
$$;

-- Dados do Perfil: o celular pode ser completado depois
create or replace function public.atualizar_meu_celular(p_telefone text) returns void
language sql security definer set search_path = public as $$
  update usuarios set telefone = nullif(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), '') where id = auth.uid()
$$;

revoke execute on function public.aceitar_termos_conta(text, text), public.atualizar_meu_celular(text) from anon, public;
grant execute on function public.aceitar_termos_conta(text, text), public.atualizar_meu_celular(text) to authenticated;
