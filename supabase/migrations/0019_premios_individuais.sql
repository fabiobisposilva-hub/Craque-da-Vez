-- Craque da Vez: prêmios individuais do atleta num campeonato (artilheiro, melhor jogador, melhor goleiro...).
-- Lançados pelos responsáveis do atleta; aparecem na Sala de troféus. Só a família vê.
-- Pode rodar mais de uma vez. Não apaga dados.
create table if not exists public.premios (
  id uuid primary key default gen_random_uuid(),
  jogador_id uuid not null references public.jogadores (id) on delete cascade,
  campeonato_id uuid not null references public.campeonatos (id) on delete cascade,
  tipo text not null check (tipo in ('artilheiro', 'melhor_jogador', 'melhor_goleiro', 'revelacao', 'destaque', 'fair_play', 'outro')),
  descricao text check (descricao is null or length(descricao) between 1 and 60),
  gols int check (gols is null or gols >= 0),
  criado_por uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  criado_em timestamptz not null default now(),
  unique (jogador_id, campeonato_id, tipo, descricao)
);
alter table public.premios enable row level security;
drop policy if exists "ver prêmios" on public.premios;
create policy "ver prêmios" on public.premios for select using (public.eh_membro(jogador_id));
drop policy if exists "dar prêmio" on public.premios;
create policy "dar prêmio" on public.premios for insert with check (public.eh_responsavel(jogador_id) and criado_por = auth.uid());
drop policy if exists "tirar prêmio" on public.premios;
create policy "tirar prêmio" on public.premios for delete using (public.eh_responsavel(jogador_id));
grant select, insert, delete on public.premios to authenticated;
revoke all on public.premios from anon;

drop trigger if exists exige_liberado on public.premios;
create trigger exige_liberado before insert or update on public.premios for each row execute function public.exige_conta_liberada();
