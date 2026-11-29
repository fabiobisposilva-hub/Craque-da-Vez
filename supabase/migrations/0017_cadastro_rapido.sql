-- Craque da Vez: cadastro rápido da conta (nome, celular, e-mail, senha + declaração de 18 anos e aceite dos termos).
-- A data de nascimento do adulto deixa de ser obrigatória: vale a declaração "tenho 18 anos ou mais" (guardada em consentimentos).
-- Pode rodar mais de uma vez. Não apaga dados.

alter table public.usuarios alter column data_nascimento drop not null;

create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  nasc date := nullif(new.raw_user_meta_data ->> 'data_nascimento', '')::date;
  declarou boolean := coalesce(new.raw_user_meta_data ->> 'maior_18', '') = 'true';
  versao text := coalesce(nullif(new.raw_user_meta_data ->> 'versao_termos', ''), '1.1');
begin
  if nasc is null and not declarou then
    raise exception 'Confirme que você tem 18 anos ou mais.';
  end if;
  if nasc is not null and age(current_date, nasc) < interval '18 years' then
    raise exception 'Você precisa ter 18 anos ou mais para criar uma conta. Peça para seu pai, mãe ou responsável criar a conta e cadastrar você.';
  end if;
  if coalesce(new.raw_user_meta_data ->> 'aceitou_termos', '') <> 'true' then
    raise exception 'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.';
  end if;
  insert into usuarios (id, nome, data_nascimento, telefone, termos_aceitos_em)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)),
    nasc,
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'telefone', ''), '\D', '', 'g'), ''),
    now()
  );
  insert into consentimentos (usuario_id, tipo, valor, versao_documento, user_agent)
  values (new.id, 'maior_18', 'aceito', versao, left(new.raw_user_meta_data ->> 'user_agent', 300)),
         (new.id, 'termos_uso', 'aceito', versao, left(new.raw_user_meta_data ->> 'user_agent', 300)),
         (new.id, 'politica_privacidade', 'aceito', versao, left(new.raw_user_meta_data ->> 'user_agent', 300));
  return new;
end $$;
