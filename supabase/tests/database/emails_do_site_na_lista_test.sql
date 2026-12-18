-- ============================================================================
-- pgTAP -- os 3 contatos novos do site (migration 0129)
--
--   1) Os tres comecam vazios num site novo.
--   2) E-mail invalido em Ocorrencias ou FieldLab e recusado (23514).
--   3) Celular aceita so DDD + numero (10 ou 11 digitos).
--   4) Quem pode editar o site (GESTOR) grava os tres pela sessao.
-- ============================================================================

begin;

select plan(8);

create temporary table ids_teste (chave text primary key, valor bigint);
grant select, insert on ids_teste to public;

insert into auth.users (id, instance_id, aud, role, email)
values ('f0000000-0000-0000-0000-000000001291', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'emails.gestor.0129@teste.local');
update public.profiles set ativo = true, cargo = 'GESTOR' where id = 'f0000000-0000-0000-0000-000000001291';

insert into public.grupos_sites (nome) values ('Grupo Emails 0129');
insert into public.sites (grupo_site_id, nome)
  select id, 'Site Emails 0129' from public.grupos_sites where nome = 'Grupo Emails 0129';
insert into ids_teste (chave, valor) select 'site', id from public.sites where nome = 'Site Emails 0129';

-- 1) Comecam vazios
select is(
  (select array_length(emails_ocorrencias || emails_fieldlab || celulares_sms, 1)
     from public.sites where id = (select valor from ids_teste where chave = 'site')),
  null::integer,
  'os tres contatos novos comecam vazios'
);

-- 2) E-mails validados
select throws_ok(
  format($$ update public.sites set emails_ocorrencias = array['sem-arroba'] where id = %s $$,
    (select valor from ids_teste where chave = 'site')),
  '23514', null,
  'E-mails Ocorrencias recusa e-mail invalido'
);
select throws_ok(
  format($$ update public.sites set emails_fieldlab = array['sem-arroba'] where id = %s $$,
    (select valor from ids_teste where chave = 'site')),
  '23514', null,
  'E-mails FieldLab recusa e-mail invalido'
);

-- 3) Celulares
select throws_ok(
  format($$ update public.sites set celulares_sms = array['(11) 99999-9999'] where id = %s $$,
    (select valor from ids_teste where chave = 'site')),
  '23514', null,
  'Celulares SMS recusa numero com mascara'
);
select throws_ok(
  format($$ update public.sites set celulares_sms = array['999999999'] where id = %s $$,
    (select valor from ids_teste where chave = 'site')),
  '23514', null,
  'Celulares SMS recusa numero sem DDD'
);
select lives_ok(
  format($$ update public.sites set celulares_sms = array['11999999999', '1133334444'] where id = %s $$,
    (select valor from ids_teste where chave = 'site')),
  'Celulares SMS aceita celular e fixo com DDD'
);

-- 4) O gestor grava pela sessao (grant coluna a coluna + policy de UPDATE)
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001291", "role": "authenticated"}';

select lives_ok(
  format($$ update public.sites
             set emails_ocorrencias = array['ocorrencias@teste.local'],
                 emails_fieldlab = array['fieldlab@teste.local'],
                 celulares_sms = array['11988887777']
           where id = %s $$,
    (select valor from ids_teste where chave = 'site')),
  'o gestor grava os tres contatos pela sessao'
);

reset role;

select is(
  (select emails_ocorrencias || emails_fieldlab || celulares_sms
     from public.sites where id = (select valor from ids_teste where chave = 'site')),
  array['ocorrencias@teste.local', 'fieldlab@teste.local', '11988887777'],
  'os tres contatos ficaram gravados'
);

select * from finish();
rollback;
