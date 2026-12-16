-- Torcida da família: quem entra pelo link de torcida fica aguardando até um responsável aprovar.
create or replace function public.aceitar_convite(p_codigo text, p_parentesco text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  c convites_responsavel;
  atual jogador_responsaveis;
  st text;
begin
  select * into c from convites_responsavel where codigo = upper(trim(p_codigo)) for update;
  if c.codigo is null or c.usado_por is not null or c.cancelado or (c.expira_em is not null and c.expira_em < now()) then
    raise exception 'Convite inválido, já usado ou cancelado. Peça um novo código ao responsável.';
  end if;
  if p_parentesco is null then
    raise exception 'Escolha o que você é do atleta (pai, mãe, avó, tio…).';
  end if;
  select * into atual from jogador_responsaveis where jogador_id = c.jogador_id and usuario_id = auth.uid();
  if atual.status = 'bloqueado' then
    raise exception 'Seu acesso a este atleta foi bloqueado pelo responsável. Fale com ele para liberar.';
  end if;
  if p_parentesco in ('pai','mae') and exists (
      select 1 from jogador_responsaveis
      where jogador_id = c.jogador_id and parentesco = p_parentesco and status = 'ativo' and usuario_id <> auth.uid()) then
    raise exception 'Este atleta já tem %. Escolha outro parentesco.', case when p_parentesco = 'pai' then 'pai cadastrado' else 'mãe cadastrada' end;
  end if;

  -- torcida (só ver) aguarda a aprovação de um responsável; responsável entra direto (o convite já é a aprovação)
  st := case when c.papel = 'leitor' and coalesce(atual.status, '') <> 'ativo' then 'convidado' else 'ativo' end;
  insert into jogador_responsaveis (jogador_id, usuario_id, papel, status, convidado_por, aprovado_por, parentesco)
  values (c.jogador_id, auth.uid(), c.papel, st, c.criado_por, case when st = 'ativo' then c.criado_por end, p_parentesco)
  on conflict (jogador_id, usuario_id) do update
    set status = case when jogador_responsaveis.status = 'ativo' or excluded.papel = 'responsavel' then 'ativo' else 'convidado' end,
        parentesco = excluded.parentesco,
        papel = case when jogador_responsaveis.papel = 'leitor' then excluded.papel else jogador_responsaveis.papel end,
        aprovado_por = case when excluded.papel = 'responsavel' then excluded.convidado_por else jogador_responsaveis.aprovado_por end;
  update convites_responsavel set usado_por = auth.uid() where codigo = c.codigo;
  return c.jogador_id;
end $$;

-- Qualquer responsável aprova a entrada na torcida (as regras de Pro e 18+ são checadas pelo gatilho)
create or replace function public.aprovar_torcida(p_jogador uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_responsavel(p_jogador) then raise exception 'Só um responsável pode aprovar a torcida.'; end if;
  update jogador_responsaveis set status = 'ativo', aprovado_por = auth.uid()
   where jogador_id = p_jogador and usuario_id = p_usuario and papel = 'leitor' and status = 'convidado';
  if not found then raise exception 'Não há pedido desta pessoa aguardando.'; end if;
end $$;

-- Recusar um pedido também vale (remover_da_torcida apaga o pedido pendente)
revoke all on function public.aprovar_torcida(uuid, uuid) from public, anon;
grant execute on function public.aprovar_torcida(uuid, uuid) to authenticated;
