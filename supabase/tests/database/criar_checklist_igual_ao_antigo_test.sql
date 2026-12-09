-- ============================================================================
-- pgTAP -- campos do "Criar Checklist" do sistema antigo (migration 0125)
--
--   1) Modelo novo nasce com os padroes que os 77 checklists do antigo usam.
--   2) GESTOR grava os campos novos.
--   3) Valor fora da lista e recusado pelo check -- 23514.
--   4) GESTOR troca Usuarios e Grupos de Usuarios pela RPC, com repeticao.
--   5) A troca substitui (nao acumula).
--   6) INSPETOR le as ligacoes (o app vai precisar).
--   7) INSPETOR nao liga usuario a modelo -- 42501.
--   8) duplicar_modelo leva os campos novos e as ligacoes.
--   9) A auditoria registra a ligacao com a chave composta.
-- ============================================================================

begin;

select plan(9);

create temporary table ids_teste (chave text primary key, valor bigint);
grant select, insert on ids_teste to public;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001251', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cc.gestor@teste.local'),
  ('f0000000-0000-0000-0000-000000001252', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cc.inspetor@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR'
  where id = 'f0000000-0000-0000-0000-000000001251';
update public.profiles set ativo = true, cargo = 'INSPETOR'
  where id = 'f0000000-0000-0000-0000-000000001252';

insert into public.grupos_usuarios (nome) values ('Grupo Usuarios 0125');
insert into ids_teste (chave, valor) select 'gu', id from public.grupos_usuarios where nome = 'Grupo Usuarios 0125';

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001251", "role": "authenticated"}';

insert into public.modelos_checklist (nome) values ('Modelo 0125');
insert into ids_teste (chave, valor) select 'modelo', id from public.modelos_checklist where nome = 'Modelo 0125';

-- 1) Padroes
select is(
  (select row(ordem_respostas_aleatoria, emails, envio_email, exibir_assinatura_no_pdf, modulo, tipo_preenchimento,
              tipo_calculo, visualizacao_app, layout_pdf, layout_pdf_respostas, layout_pdf_imagens)::text
     from public.modelos_checklist where nome = 'Modelo 0125'),
  row(false, '{}'::text[], 'site_e_checklist', false, 'checklab', 'ambos', 'media_aritmetica', 'horizontal',
      'normal', 'vertical', 'pequenas')::text,
  'modelo novo nasce com os padroes do sistema antigo'
);

-- 2) Grava os campos
update public.modelos_checklist
   set ordem_respostas_aleatoria = true, emails = array['a@teste.local', 'b@teste.local'], envio_email = 'so_checklist',
       exibir_assinatura_no_pdf = true, modulo = 'checklab', tipo_preenchimento = 'avulso', tipo_calculo = 'somatorio',
       visualizacao_app = 'vertical', layout_pdf = 'compacto', layout_pdf_respostas = 'selecionadas', layout_pdf_imagens = 'grandes'
 where nome = 'Modelo 0125';

select is(
  (select envio_email || '/' || tipo_calculo || '/' || layout_pdf_respostas || '/' || cardinality(emails)
     from public.modelos_checklist where nome = 'Modelo 0125'),
  'so_checklist/somatorio/selecionadas/2',
  'gestor grava os campos novos'
);

-- 3) Check
select throws_ok(
  $$ update public.modelos_checklist set tipo_calculo = 'mediana' where nome = 'Modelo 0125' $$,
  '23514',
  null,
  'valor fora da lista e recusado'
);

-- 4) RPC com repeticao
select lives_ok(
  $$ select public.sincronizar_responsaveis_do_modelo(
       (select valor from ids_teste where chave = 'modelo'),
       array['f0000000-0000-0000-0000-000000001252', 'f0000000-0000-0000-0000-000000001252']::uuid[],
       array[(select valor from ids_teste where chave = 'gu'), (select valor from ids_teste where chave = 'gu')]) $$,
  'gestor troca usuarios e grupos de usuarios, com repeticao na lista'
);

-- 5) Substitui
select public.sincronizar_responsaveis_do_modelo(
  (select valor from ids_teste where chave = 'modelo'),
  array['f0000000-0000-0000-0000-000000001251']::uuid[],
  '{}'::bigint[]);

select is(
  (select count(*)::int from public.modelos_checklist_usuarios where modelo_id = (select valor from ids_teste where chave = 'modelo'))
  + (select count(*)::int from public.modelos_checklist_grupos_usuarios where modelo_id = (select valor from ids_teste where chave = 'modelo')),
  1,
  'a troca substitui o conjunto anterior'
);

-- 6-7) Inspetor
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001252", "role": "authenticated"}';

select is(
  (select count(*)::int from public.modelos_checklist_usuarios where modelo_id = (select valor from ids_teste where chave = 'modelo')),
  1,
  'inspetor le os usuarios do modelo'
);

select throws_ok(
  $$ insert into public.modelos_checklist_usuarios (modelo_id, perfil_id)
     values ((select valor from ids_teste where chave = 'modelo'), 'f0000000-0000-0000-0000-000000001252') $$,
  '42501',
  null,
  'inspetor nao liga usuario a modelo'
);

-- 8) Duplicar
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001251", "role": "authenticated"}';

select public.duplicar_modelo((select valor from ids_teste where chave = 'modelo'), 'Copia 0125');

select is(
  (select m.tipo_calculo || '/' || m.layout_pdf || '/' || cardinality(m.emails) || '/'
          || (select count(*) from public.modelos_checklist_usuarios u where u.modelo_id = m.id)
     from public.modelos_checklist m where m.nome = 'Copia 0125'),
  'somatorio/compacto/2/1',
  'duplicar leva os campos novos e os usuarios'
);

-- 9) Auditoria
reset role;

select is(
  (select count(*)::int from public.auditoria
    where tabela = 'modelos_checklist_usuarios'
      and registro_id = (select valor from ids_teste where chave = 'modelo')::text || ':f0000000-0000-0000-0000-000000001251'),
  1,
  'auditoria registra a ligacao com a chave composta'
);

select * from finish();
rollback;
