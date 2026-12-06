-- Craque da Vez: avisos no celular (véspera do jogo, lançar o placar, curtida/comentário da família).
create table if not exists public.inscricoes_aviso (
  endpoint text primary key,
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  criado_em timestamptz not null default now()
);
create index if not exists inscricoes_aviso_usuario on public.inscricoes_aviso (usuario_id);
alter table public.inscricoes_aviso enable row level security;
drop policy if exists "minha inscrição" on public.inscricoes_aviso;
create policy "minha inscrição" on public.inscricoes_aviso for all using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
grant select, insert, update, delete on public.inscricoes_aviso to authenticated;
grant select, insert, update, delete on public.inscricoes_aviso to service_role;
revoke all on public.inscricoes_aviso from anon;

-- Para não mandar o mesmo aviso duas vezes
create table if not exists public.avisos_enviados (
  chave text primary key,
  enviado_em timestamptz not null default now()
);
alter table public.avisos_enviados enable row level security;
revoke all on public.avisos_enviados from anon, authenticated;
grant select, insert, delete on public.avisos_enviados to service_role;
