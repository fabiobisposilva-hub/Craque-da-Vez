-- Craque da Vez: jogo "Em andamento" até salvarem o resultado final.
-- agendado (horário no futuro) → em andamento (horário passou, encerrado = false) → encerrado (resultado salvo).
-- Pode rodar mais de uma vez. Não apaga dados.

alter table public.jogos add column if not exists encerrado boolean not null default false;

-- Jogos que já passaram e já têm resultado contam como encerrados
update public.jogos set encerrado = true
 where not encerrado and data_hora <= now()
   and (data_hora < now() - interval '1 day' or gols_pro + gols_contra > 0 or resumo is not null);

-- Jogo lançado depois do horário já nasce encerrado; jogo remarcado para o futuro volta a "agendado".
create or replace function public.ajusta_encerrado() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.data_hora > now() then
    new.encerrado := false;
  elsif tg_op = 'INSERT' then
    new.encerrado := not coalesce(new.ao_vivo, false);
  end if;
  return new;
end $$;
drop trigger if exists ajusta_encerrado on public.jogos;
create trigger ajusta_encerrado before insert or update on public.jogos
  for each row execute function public.ajusta_encerrado();

-- Perfil público só conta jogos encerrados
create or replace view public.perfil_publico as
select
  j.id,
  j.apelido,
  public.categoria_natural(j.data_nascimento) as categoria,
  (select string_agg(t.nome, ', ' order by t.nome) from jogador_times jt join times t on t.id = jt.time_id
     where jt.jogador_id = j.id and jt.status = 'ativo') as times,
  count(jp.jogo_id)::int as jogos,
  coalesce(sum(jp.gols), 0)::int as gols,
  coalesce(sum(jp.assistencias), 0)::int as assistencias,
  coalesce(sum(jp.amarelos + jp.vermelho::int), 0)::int as cartoes
from public.jogadores j
left join (
  select p.* from public.jogo_participacoes p
  join public.jogos g on g.id = p.jogo_id
  where g.substituido_por is null and g.data_hora <= now() and g.encerrado and g.tipo not in ('treino', 'pelada')
) jp on jp.jogador_id = j.id
where j.visibilidade = 'publico'
   or public.eh_membro(j.id)
   or (j.visibilidade = 'aprovados' and exists (
         select 1 from public.seguidores_aprovados s where s.jogador_id = j.id and s.usuario_id = auth.uid()))
group by j.id;
revoke all on public.perfil_publico from anon, public;
grant select on public.perfil_publico to authenticated;
