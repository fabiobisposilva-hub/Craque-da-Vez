-- Craque da Vez: entrar com digital / rosto (chave de acesso, "passkey").
-- Guarda só a CHAVE PÚBLICA do aparelho. A digital nunca sai do celular.
create table if not exists public.chaves_acesso (
  id text primary key,                 -- id da credencial (base64url)
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  chave_publica text not null,         -- base64url
  contador bigint not null default 0,
  transportes text[],
  aparelho text,
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);
create index if not exists chaves_acesso_usuario on public.chaves_acesso (usuario_id);
alter table public.chaves_acesso enable row level security;
drop policy if exists "ver minhas chaves" on public.chaves_acesso;
create policy "ver minhas chaves" on public.chaves_acesso for select using (usuario_id = auth.uid());
drop policy if exists "apagar minhas chaves" on public.chaves_acesso;
create policy "apagar minhas chaves" on public.chaves_acesso for delete using (usuario_id = auth.uid());
grant select, delete on public.chaves_acesso to authenticated;
revoke all on public.chaves_acesso from anon;

-- Desafios de uso único (5 minutos), só a função do servidor mexe
create table if not exists public.desafios_acesso (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references public.usuarios (id) on delete cascade,
  desafio text not null,
  criado_em timestamptz not null default now()
);
alter table public.desafios_acesso enable row level security;
revoke all on public.desafios_acesso from anon, authenticated;
grant select, insert, update, delete on public.desafios_acesso, public.chaves_acesso to service_role;
