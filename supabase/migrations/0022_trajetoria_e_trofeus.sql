-- Craque da Vez: temporadas antigas (resumo do ano sem lançar jogo por jogo) e foto leve de cada troféu.
-- Só a família do atleta vê. Pode rodar mais de uma vez. Não apaga dados.

create table if not exists public.temporadas_antigas (
  id uuid primary key default gen_random_uuid(),
  jogador_id uuid not null references public.jogadores (id) on delete cascade,
  ano int not null check (ano between 2000 and 2100),
  time_nome text not null check (length(trim(time_nome)) between 1 and 60),
  modalidade text not null default 'futsal' check (modalidade in ('futsal', 'campo', 'society')),
  jogos int not null default 0 check (jogos >= 0),
  gols int not null default 0 check (gols >= 0),
  assistencias int not null default 0 check (assistencias >= 0),
  titulos int not null default 0 check (titulos >= 0),
  vices int not null default 0 check (vices >= 0),
  criado_por uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.temporadas_antigas enable row level security;
drop policy if exists "ver temporadas antigas" on public.temporadas_antigas;
create policy "ver temporadas antigas" on public.temporadas_antigas for select using (public.eh_membro(jogador_id));
drop policy if exists "lançar temporada antiga" on public.temporadas_antigas;
create policy "lançar temporada antiga" on public.temporadas_antigas for insert with check (public.eh_responsavel(jogador_id) and criado_por = auth.uid());
drop policy if exists "editar temporada antiga" on public.temporadas_antigas;
create policy "editar temporada antiga" on public.temporadas_antigas for update using (public.eh_responsavel(jogador_id));
drop policy if exists "apagar temporada antiga" on public.temporadas_antigas;
create policy "apagar temporada antiga" on public.temporadas_antigas for delete using (public.eh_responsavel(jogador_id));
grant select, insert, update, delete on public.temporadas_antigas to authenticated;
revoke all on public.temporadas_antigas from anon;

-- Foto de cada troféu (título 'camp:<id>' ou prêmio 'premio:<id>'), uma por troféu, na pasta privada do atleta
create table if not exists public.trofeu_fotos (
  jogador_id uuid not null references public.jogadores (id) on delete cascade,
  chave text not null check (chave ~ '^(camp|premio):[0-9a-f-]{36}$'),
  caminho text not null,
  enviado_por uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  enviado_em timestamptz not null default now(),
  primary key (jogador_id, chave)
);
alter table public.trofeu_fotos enable row level security;
drop policy if exists "ver foto do troféu" on public.trofeu_fotos;
create policy "ver foto do troféu" on public.trofeu_fotos for select using (public.eh_membro(jogador_id));
drop policy if exists "pôr foto do troféu" on public.trofeu_fotos;
create policy "pôr foto do troféu" on public.trofeu_fotos for insert with check (public.eh_responsavel(jogador_id) and enviado_por = auth.uid());
drop policy if exists "trocar foto do troféu" on public.trofeu_fotos;
create policy "trocar foto do troféu" on public.trofeu_fotos for update using (public.eh_responsavel(jogador_id));
drop policy if exists "tirar foto do troféu" on public.trofeu_fotos;
create policy "tirar foto do troféu" on public.trofeu_fotos for delete using (public.eh_responsavel(jogador_id));
grant select, insert, update, delete on public.trofeu_fotos to authenticated;
revoke all on public.trofeu_fotos from anon;

do $$
declare x text;
begin
  foreach x in array array['temporadas_antigas','trofeu_fotos'] loop
    execute format('drop trigger if exists exige_liberado on public.%I', x);
    execute format('create trigger exige_liberado before insert or update on public.%I for each row execute function public.exige_conta_liberada()', x);
  end loop;
end $$;
