-- Craque da Vez: o banco chama a função de avisos (de hora em hora e quando alguém curte/comenta).
-- O segredo fica no cofre (vault): segredo 'avisos_segredo', criado uma vez pelo administrador.
create or replace function public.chamar_avisos(p_corpo jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare seg text;
begin
  select decrypted_secret into seg from vault.decrypted_secrets where name = 'avisos_segredo';
  if seg is null then return; end if;
  perform net.http_post(
    url := 'https://gygxtmuytzgiqiserlbx.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-segredo', seg),
    body := p_corpo);
end $$;
revoke execute on function public.chamar_avisos(jsonb) from anon, public, authenticated;

create or replace function public.aviso_de_interacao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.chamar_avisos(jsonb_build_object('tipo', case when tg_table_name = 'curtidas' then 'curtida' else 'comentario' end,
    'jogo_id', new.jogo_id, 'jogador_id', new.jogador_id, 'usuario_id', new.usuario_id, 'alvo', new.alvo));
  return new;
exception when others then return new; -- aviso nunca impede a curtida
end $$;
drop trigger if exists aviso_curtida on public.curtidas;
create trigger aviso_curtida after insert on public.curtidas for each row execute function public.aviso_de_interacao();
drop trigger if exists aviso_comentario on public.comentarios;
create trigger aviso_comentario after insert on public.comentarios for each row execute function public.aviso_de_interacao();

-- De hora em hora (minuto 5): véspera do jogo e "lance o placar"
select cron.unschedule('avisos-rodada') where exists (select 1 from cron.job where jobname = 'avisos-rodada');
select cron.schedule('avisos-rodada', '5 * * * *', $$select public.chamar_avisos('{"tipo":"rodada"}'::jsonb)$$);
