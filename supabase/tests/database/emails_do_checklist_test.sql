-- ============================================================================
-- pgTAP -- "Email" e "Envio Email" do checklist (migration 0126)
--
--   1) site_e_checklist: recebem os e-mails do site e os do modelo.
--   2) so_site: so os do site.
--   3) so_checklist: so os do modelo.
--   4) nenhum: ninguem, nem quem fez a inspecao.
--   5) A trava vale para a lista do modelo: so passa quem esta nela.
-- ============================================================================

begin;

select plan(5);

create temporary table ids_teste (chave text primary key, valor bigint);
grant select, insert on ids_teste to public;

insert into auth.users (id, instance_id, aud, role, email)
values ('f0000000-0000-0000-0000-000000001261', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pdm.inspetor@teste.local');

update public.profiles set ativo = true, cargo = 'INSPETOR', email_superior_checklist = false
 where id = 'f0000000-0000-0000-0000-000000001261';

insert into public.grupos_sites (nome) values ('Grupo 0126');
insert into public.sites (grupo_site_id, nome, emails_checklist)
  select id, 'Site 0126', array['pdm.site@teste.local'] from public.grupos_sites where nome = 'Grupo 0126';
insert into ids_teste (chave, valor) select 'site', id from public.sites where nome = 'Site 0126';

insert into public.modelos_checklist (nome, emails) values ('Modelo 0126', array['Pdm.Modelo@Teste.local', 'pdm.outro@teste.local']);
insert into ids_teste (chave, valor) select 'modelo', id from public.modelos_checklist where nome = 'Modelo 0126';
insert into public.perguntas_checklist (modelo_id, ordem, texto, tipo_resposta)
  select m.id, 1, 'Pergunta 0126', 'CNA' from public.modelos_checklist m where m.nome = 'Modelo 0126';
insert into ids_teste (chave, valor) select 'p1', id from public.perguntas_checklist where texto = 'Pergunta 0126';

insert into public.visitas (numero_coleta, site_id, funcionario_id)
  select '91260' || n, (select valor from ids_teste where chave = 'site'), 'f0000000-0000-0000-0000-000000001261'
    from generate_series(1, 5) as n;
insert into ids_teste (chave, valor) select 'v' || right(numero_coleta, 1), id from public.visitas where numero_coleta like '91260_';

-- Registra o checklist da visita como o inspetor, com o envio dado.
create function pg_temp.enviar(p_visita text, p_envio text) returns void language plpgsql as $f$
begin
  update public.modelos_checklist set envio_email = p_envio where nome = 'Modelo 0126';
  set local role authenticated;
  set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001261", "role": "authenticated"}';
  perform public.registrar_checklist(
    (select valor from ids_teste where chave = p_visita), 'CONSULTORIA', '',
    format('%s/assinatura.png', (select valor from ids_teste where chave = p_visita)),
    array[]::text[],
    jsonb_build_array(jsonb_build_object('pergunta_id', (select valor from ids_teste where chave = 'p1'), 'resposta', 'SIM')),
    (select valor from ids_teste where chave = 'modelo'));
  reset role;
end;
$f$;

create function pg_temp.destinatarios(p_visita text) returns text[] language sql as $f$
  select coalesce(array_agg(ce.destinatario order by ce.destinatario), '{}')
    from public.checklist_emails ce
    join public.checklists_visita c on c.id = ce.checklist_id
   where c.visita_id = (select valor from ids_teste where chave = p_visita)
     and ce.destinatario like 'pdm.%';
$f$;

update manutencao.aviso_de_inspecao set somente_para = null;

select pg_temp.enviar('v1', 'site_e_checklist');
select is(
  pg_temp.destinatarios('v1'),
  array['pdm.inspetor@teste.local', 'pdm.modelo@teste.local', 'pdm.outro@teste.local', 'pdm.site@teste.local'],
  'por site e pelo checklist: site, modelo (em minusculas) e quem fez'
);

select pg_temp.enviar('v2', 'so_site');
select is(
  pg_temp.destinatarios('v2'),
  array['pdm.inspetor@teste.local', 'pdm.site@teste.local'],
  'apenas por site: os do modelo ficam de fora'
);

select pg_temp.enviar('v3', 'so_checklist');
select is(
  pg_temp.destinatarios('v3'),
  array['pdm.inspetor@teste.local', 'pdm.modelo@teste.local', 'pdm.outro@teste.local'],
  'apenas pelo checklist: os do site ficam de fora'
);

select pg_temp.enviar('v4', 'nenhum');
select is(
  (select count(*)::int from public.checklist_emails ce join public.checklists_visita c on c.id = ce.checklist_id
    where c.visita_id = (select valor from ids_teste where chave = 'v4')),
  0,
  'nao enviar e-mails: ninguem recebe'
);

update manutencao.aviso_de_inspecao set somente_para = array['pdm.modelo@teste.local'];
select pg_temp.enviar('v5', 'site_e_checklist');
select is(
  pg_temp.destinatarios('v5'),
  array['pdm.modelo@teste.local'],
  'com a trava restrita, so o e-mail do modelo que esta na lista recebe'
);

select * from finish();
rollback;
