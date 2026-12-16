-- Permissões das tabelas do Modo Pro (a RLS continua decidindo linha a linha)
grant select, insert, update, delete on public.gols to authenticated;
grant select, insert, update, delete on public.diario to authenticated;
grant select on public.contas_plano to authenticated;
grant select on public.conquistas_atleta, public.conquistas_def to authenticated;
grant select, update on public.pagamento_config to authenticated;
revoke truncate, references, trigger on public.gols, public.diario, public.contas_plano, public.conquistas_atleta,
  public.conquistas_def, public.pagamento_config from anon, authenticated;
