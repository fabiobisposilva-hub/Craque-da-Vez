-- Segurança (F1): a pessoa não muda a própria liberação.
-- Antes, uma conta "recusada" podia mudar aprovacao para 'liberado' direto pela API.
-- Agora, mudanças feitas direto pelo app (papel authenticated) não podem tocar em
-- aprovacao, aprovado_em nem termos_aceitos_em. As funções do próprio banco
-- (definir_aprovacao do admin, aceitar_termos_conta) continuam funcionando.
-- Não muda nenhum dado. Desfazer: supabase/desfazer/0048_desfazer.sql
create or replace function public.protege_liberacao()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.aprovacao is distinct from old.aprovacao
    or new.aprovado_em is distinct from old.aprovado_em
    or new.termos_aceitos_em is distinct from old.termos_aceitos_em) then
    raise exception 'Só o administrador muda a liberação da conta.';
  end if;
  return new;
end $$;

drop trigger if exists protege_liberacao on public.usuarios;
create trigger protege_liberacao before update on public.usuarios
  for each row execute function public.protege_liberacao();
