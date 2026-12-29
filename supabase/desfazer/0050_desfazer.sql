-- Desfaz 0050. Não mexe em dados.
begin;
CREATE OR REPLACE FUNCTION public.nomes_de_times()
 RETURNS TABLE(nome text, usos integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with todos as (
    select regexp_replace(trim(adversario), '\s+', ' ', 'g') as n from jogos
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from adversarios
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from times
    union all select regexp_replace(trim(nome), '\s+', ' ', 'g') from escudos_catalogo
  ), contados as (
    select n, lower(n) as chave, count(*) as c from todos where length(n) between 2 and 60 group by n
  )
  select distinct on (chave) n, (sum(c) over (partition by chave))::int from contados order by chave, c desc
$function$
;
revoke execute on function public.nomes_de_times() from public, anon;
grant execute on function public.nomes_de_times() to authenticated;
grant execute on function public.atleta_pelo_nome(uuid, text) to authenticated;
grant execute on function public.eh_pro_usuario(uuid) to public, authenticated;
grant execute on function public.familia_pro(uuid) to public, authenticated;
create or replace view public.perfil_publico as
SELECT j.id,
    j.apelido,
    categoria_natural(j.data_nascimento) AS categoria,
    ( SELECT string_agg(t.nome, ', '::text ORDER BY t.nome) AS string_agg
           FROM (jogador_times jt
             JOIN times t ON ((t.id = jt.time_id)))
          WHERE ((jt.jogador_id = j.id) AND (jt.status = 'ativo'::text))) AS times,
    (count(jp.jogo_id))::integer AS jogos,
    (COALESCE(sum(jp.gols), (0)::bigint))::integer AS gols,
    (COALESCE(sum(jp.assistencias), (0)::bigint))::integer AS assistencias,
    (COALESCE(sum((jp.amarelos + (jp.vermelho)::integer)), (0)::bigint))::integer AS cartoes
   FROM (jogadores j
     LEFT JOIN ( SELECT p.jogo_id,
            p.jogador_id,
            p.gols,
            p.assistencias,
            p.amarelos,
            p.vermelho,
            p.suspenso_proximo,
            p.titular,
            p.craque_do_jogo,
            p.observacao,
            p.goleiro,
            p.gols_sofridos,
            p.defesas,
            p.defesas_dificeis,
            p.penaltis_defendidos,
            p.relato_defesas
           FROM (jogo_participacoes p
             JOIN jogos g ON ((g.id = p.jogo_id)))
          WHERE ((g.substituido_por IS NULL) AND (g.data_hora <= now()) AND g.encerrado AND (g.tipo <> ALL (ARRAY['treino'::text, 'pelada'::text])))) jp ON ((jp.jogador_id = j.id)))
  WHERE ((j.visibilidade = 'publico'::text) OR eh_membro(j.id) OR ((j.visibilidade = 'aprovados'::text) AND (EXISTS ( SELECT 1
           FROM seguidores_aprovados s
          WHERE ((s.jogador_id = j.id) AND (s.usuario_id = auth.uid()))))))
  GROUP BY j.id;
commit;
