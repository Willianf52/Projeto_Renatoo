-- ============================================================================
-- pgTAP -- "Tipo Calculo" da nota (migration 0127)
--
-- Respostas de exemplo: Conforme peso 3, Nao conforme peso 1, um N.A. e um
-- Sim/Nao; 4 respondidas de 8 perguntas.
--   1) media_aritmetica: 1 de 2 = 50 (o peso nao conta).
--   2) media_ponderada: 3 de 4 = 75.
--   3) somatorio: 3 pontos.
--   4) percentual_de_preenchimento: 4 de 8 = 50.
--   5) media_harmonica conta como media_aritmetica.
--   6) Sem nada para medir: nula.
--   7) historico_de_checklist devolve a nota pelo tipo do modelo.
-- ============================================================================

begin;

select plan(7);

select is(public.nota_pelo_tipo_de_calculo('media_aritmetica', 1, 2, 3, 4, 4, 8), 50, 'media aritmetica ignora o peso');
select is(public.nota_pelo_tipo_de_calculo('media_ponderada', 1, 2, 3, 4, 4, 8), 75, 'media ponderada conta o peso');
select is(public.nota_pelo_tipo_de_calculo('somatorio', 1, 2, 3, 4, 4, 8), 3, 'somatorio soma os pesos dos Conformes');
select is(public.nota_pelo_tipo_de_calculo('percentual_de_preenchimento', 1, 2, 3, 4, 4, 8), 50, '% de preenchimento: respondidas sobre o total');
select is(public.nota_pelo_tipo_de_calculo('media_harmonica', 1, 2, 3, 4, 4, 8), 50, 'harmonica conta como media aritmetica');
select is(public.nota_pelo_tipo_de_calculo('media_aritmetica', 0, 0, 0, 0, 1, 1), null::integer, 'sem o que medir, nula');

-- Um checklist real: modelo em media_ponderada, Conforme peso 3 e Nao conforme peso 1.
insert into auth.users (id, instance_id, aud, role, email)
values ('f0000000-0000-0000-0000-000000001271', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'nota.gestor@teste.local');
update public.profiles set ativo = true, cargo = 'GESTOR' where id = 'f0000000-0000-0000-0000-000000001271';

insert into public.modelos_checklist (nome, tipo_calculo) values ('Modelo 0127', 'media_ponderada');
insert into public.perguntas_checklist (modelo_id, ordem, texto, peso)
  select id, o, 'P' || o || ' 0127', case when o = 1 then 3 else 1 end
    from public.modelos_checklist, generate_series(1, 2) as o
   where nome = 'Modelo 0127';
insert into public.grupos_sites (nome) values ('Grupo 0127');
insert into public.sites (grupo_site_id, nome)
  select id, 'Site 0127' from public.grupos_sites where nome = 'Grupo 0127';
insert into public.visitas (numero_coleta, site_id, funcionario_id)
  select '0127-1', id, 'f0000000-0000-0000-0000-000000001271' from public.sites where nome = 'Site 0127';
insert into public.checklists_visita (visita_id, tipo, assinatura_path, modelo_id)
  select v.id, 'CONSULTORIA', v.id || '/assinatura.png', m.id
    from public.visitas v, public.modelos_checklist m
   where v.numero_coleta = '0127-1' and m.nome = 'Modelo 0127';
insert into public.checklist_respostas (checklist_id, pergunta_id, resposta)
  select c.id, p.id, case when p.ordem = 1 then 'SIM' else 'NAO' end
    from public.checklists_visita c
    join public.visitas v on v.id = c.visita_id
    join public.perguntas_checklist p on p.modelo_id = c.modelo_id
   where v.numero_coleta = '0127-1';

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001271", "role": "authenticated"}';

select is(
  (
    select (l ->> 'nota')::integer
      from jsonb_array_elements(public.historico_de_checklist('{}'::jsonb) -> 'linhas') l
     where l ->> 'modelo_nome' = 'Modelo 0127'
  ),
  75,
  'historico_de_checklist usa o tipo de calculo do modelo'
);

select * from finish();
rollback;
