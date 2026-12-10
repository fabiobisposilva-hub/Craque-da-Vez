-- Craque da Vez: catálogo de escudos dos times (começando por Brasília).
-- O administrador cadastra nome + escudo numa pasta própria ("catalogo") do armazenamento de escudos.
-- O app usa o catálogo quando o time ou o adversário não tem escudo próprio.
create table if not exists public.escudos_catalogo (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 60),
  cidade text not null default 'Brasília',
  modalidade text check (modalidade is null or modalidade in ('futsal', 'campo', 'society')),
  escudo_url text not null,
  criado_por uuid default auth.uid() references public.usuarios (id) on delete set null,
  criado_em timestamptz not null default now()
);
create unique index if not exists escudos_catalogo_nome on public.escudos_catalogo (lower(trim(nome)));
alter table public.escudos_catalogo enable row level security;
drop policy if exists "ver catálogo" on public.escudos_catalogo;
create policy "ver catálogo" on public.escudos_catalogo for select using (auth.uid() is not null);
drop policy if exists "admin cuida do catálogo" on public.escudos_catalogo;
create policy "admin cuida do catálogo" on public.escudos_catalogo for all using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.escudos_catalogo to authenticated;
revoke all on public.escudos_catalogo from anon;

-- A pasta "catalogo" do armazenamento de escudos: só o administrador envia, troca ou apaga
drop policy if exists "escudos: catálogo do admin" on storage.objects;
create policy "escudos: catálogo do admin" on storage.objects for all
  using (bucket_id = 'escudos' and (storage.foldername(name))[1] = 'catalogo' and public.eh_admin())
  with check (bucket_id = 'escudos' and (storage.foldername(name))[1] = 'catalogo' and public.eh_admin());

-- Começa com os escudos que as famílias já colocaram (times locais; os de torneio interno ficam de fora)
insert into public.escudos_catalogo (nome, escudo_url, criado_por)
select distinct on (lower(trim(nome))) trim(nome), escudo_url, null
from (select nome, escudo_url, criado_em from public.adversarios where escudo_url is not null
      union all select nome, escudo_url, criado_em from public.times where escudo_url is not null) x
where nome !~* '(interno|argentina|coreia|inglaterra|m[eé]xico|holanda|usa)'
order by lower(trim(nome)), criado_em desc
on conflict do nothing;

-- Os nomes do catálogo também entram nas sugestões ao digitar o adversário
create or replace function public.nomes_de_times() returns table (nome text, usos int)
language sql stable security definer set search_path = public as $$
  with todos as (
    select regexp_replace(trim(adversario), '\s+', ' ', 'g') as n from jogos
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from adversarios
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from times
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from escudos_catalogo
  ), contados as (
    select n, lower(n) as chave, count(*) as c from todos where length(n) between 2 and 60 group by n
  )
  select distinct on (chave) n, (sum(c) over (partition by chave))::int from contados order by chave, c desc
$$;
grant select, insert, update, delete on public.escudos_catalogo to service_role;
