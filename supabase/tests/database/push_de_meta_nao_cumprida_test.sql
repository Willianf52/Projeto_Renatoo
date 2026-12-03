-- ============================================================================
-- pgTAP -- aviso aos gestores de quem NAO cumpriu a meta (migration 0123)
--
--   1) Na manha seguinte ao fim do prazo, o gestor da trava recebe um aviso
--      por inspetor, com os lugares e periodos que ele nao cumpriu.
--   2) Quem cumpriu, ou cuja meta ainda nao valia, fica de fora.
--   3) O gestor fora da trava nao recebe.
--   4) O gestor da trava recebe UM e-mail com todos que nao cumpriram.
--   5) Rodar de novo no mesmo dia nao repete (nem push, nem e-mail).
-- ============================================================================

begin;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001231', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta23.gestor@teste.local'),
  ('f0000000-0000-0000-0000-000000001232', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta23.fora@teste.local'),
  ('f0000000-0000-0000-0000-000000001233', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta23.ana@teste.local'),
  ('f0000000-0000-0000-0000-000000001234', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta23.bruno@teste.local'),
  ('f0000000-0000-0000-0000-000000001235', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta23.carla@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', email = 'meta23.gestor@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001231';
update public.profiles set ativo = true, cargo = 'GESTOR', email = 'meta23.fora@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001232';
update public.profiles set ativo = true, cargo = 'INSPETOR', nome_completo = 'Ana Teste', email = 'meta23.ana@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001233';
update public.profiles set ativo = true, cargo = 'INSPETOR', nome_completo = 'Bruno Teste'
 where id = 'f0000000-0000-0000-0000-000000001234';
update public.profiles set ativo = true, cargo = 'INSPETOR', nome_completo = 'Carla Teste'
 where id = 'f0000000-0000-0000-0000-000000001235';

update manutencao.aviso_de_inspecao set somente_para = array['meta23.gestor@teste.local'];

insert into public.grupos_sites (nome) values ('Grupo 0123');
insert into public.sites (grupo_site_id, nome) select id, 'Posto 0123' from public.grupos_sites where nome = 'Grupo 0123';

-- O aviso roda na segunda 07/12/2026: fecharam o dia 06/12 e a semana 30/11 a 06/12.
insert into public.metas_de_visita (usuario_id, site_id, periodo, quantidade, inicia_em)
select m.u, s.id, m.periodo, m.qtd, m.inicio
  from (values
    -- Ana: nao visitou no dia nem na semana.
    ('f0000000-0000-0000-0000-000000001233'::uuid, 'DIARIA', 1, date '2026-12-01'),
    ('f0000000-0000-0000-0000-000000001233'::uuid, 'SEMANAL', 2, date '2026-11-30'),
    -- Bruno: visitou no dia 06/12.
    ('f0000000-0000-0000-0000-000000001234'::uuid, 'DIARIA', 1, date '2026-12-01'),
    -- Carla: a meta so comeca hoje.
    ('f0000000-0000-0000-0000-000000001235'::uuid, 'DIARIA', 1, date '2026-12-07')
  ) as m(u, periodo, qtd, inicio)
  cross join public.sites s
 where s.nome = 'Posto 0123';

insert into public.visitas (numero_coleta, site_id, funcionario_id, criado_em)
select '0123-bruno', s.id, 'f0000000-0000-0000-0000-000000001234', timestamptz '2026-12-06 10:00-03'
  from public.sites s where s.nome = 'Posto 0123';
insert into public.checklists_visita (visita_id, tipo, motivo, assinatura_path, criado_em)
select v.id, 'CORRETIVA', 'visita do Bruno', v.id || '/a.png', timestamptz '2026-12-06 10:30-03'
  from public.visitas v where v.numero_coleta = '0123-bruno';

-- 1) e 2) -------------------------------------------------------------------------
select is(
  manutencao.avisar_metas_nao_cumpridas('2026-12-07'),
  1,
  'um aviso: a Ana, para o gestor da trava'
);

select is(
  (select titulo from public.notificacoes where destinatario_id = 'f0000000-0000-0000-0000-000000001231'),
  'Ana Teste não cumpriu 2 metas de visitas',
  'o titulo diz quem nao cumpriu'
);

select ok(
  (select texto like '%Posto 0123: 0 de 1 (dia 06/12)%' and texto like '%Posto 0123: 0 de 2 (semana 30/11 a 06/12)%'
     from public.notificacoes where destinatario_id = 'f0000000-0000-0000-0000-000000001231'),
  'o texto traz o lugar, o feito e o periodo de cada meta'
);

select is(
  (select count(*)::int from public.notificacoes
    where destinatario_id = 'f0000000-0000-0000-0000-000000001231'
      and (titulo like '%Bruno%' or titulo like '%Carla%')),
  0,
  'quem cumpriu e quem ainda nao tinha meta ficam de fora'
);

-- 3) ------------------------------------------------------------------------------
select is(
  (select count(*)::int from public.notificacoes where destinatario_id = 'f0000000-0000-0000-0000-000000001232'),
  0,
  'o gestor fora da trava nao recebe'
);

-- 4) E-mail -----------------------------------------------------------------------
select ok(
  (select count(*) = 1
      and bool_and(assunto = 'Metas de visita: 1 pessoa não cumpriu a meta')
      and bool_and(corpo like '%Ana Teste:%Posto 0123: 0 de 1 visitas (dia 06/12/2026)%')
      and bool_and(corpo like '%Posto 0123: 0 de 2 visitas (semana de 30/11 a 06/12/2026)%')
     from public.meta_emails where destinatario = 'meta23.gestor@teste.local'),
  'o gestor da trava recebe um e-mail com quem nao cumpriu, o lugar e o periodo'
);

select is(
  (select count(*)::int from public.meta_emails where destinatario like 'meta23.%' and destinatario <> 'meta23.gestor@teste.local'),
  0,
  'nem o gestor fora da trava nem os inspetores recebem e-mail'
);

-- 5) ------------------------------------------------------------------------------
select is(
  manutencao.avisar_metas_nao_cumpridas('2026-12-07'),
  0,
  'rodar de novo no mesmo dia nao repete o aviso'
);

select is(
  (select count(*)::int from public.meta_emails where destinatario = 'meta23.gestor@teste.local'),
  1,
  'nem o e-mail'
);

select * from finish();
rollback;
