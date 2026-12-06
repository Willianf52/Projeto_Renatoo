-- ============================================================================
-- pgTAP -- o vigia do sistema (migration 0124)
--
--   1) `alertar` manda push/sino a todos da lista e e-mail so a quem tem
--      por_email; repetir na mesma janela nao repete nada.
--   2) O vigia acusa backup atrasado e e-mail que falhou.
--   3) O workflow registra o backup e o atraso some.
--   4) Nada disso aparece pela API.
-- ============================================================================

begin;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001241', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vigia.dono@teste.local'),
  ('f0000000-0000-0000-0000-000000001242', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vigia.tablet@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', email = 'vigia.dono@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001241';
update public.profiles set ativo = true, cargo = 'OPERADOR', email = 'vigia.tablet@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001242';

delete from manutencao.vigia_destinatarios;
insert into manutencao.vigia_destinatarios (usuario_id, por_email) values
  ('f0000000-0000-0000-0000-000000001241', true),
  ('f0000000-0000-0000-0000-000000001242', false);

-- 1) alertar ------------------------------------------------------------------------
select is(
  manutencao.alertar('teste', 'Alerta de teste', 'Corpo do alerta.'),
  2,
  'push e sino para os dois da lista'
);

select is(
  (select array_agg(destinatario) from public.meta_emails where chave like 'vigia:teste:%'),
  array['vigia.dono@teste.local'],
  'e-mail so para quem tem por_email, com o tipo ALERTA'
);

select is(
  (select tipo from public.meta_emails where chave like 'vigia:teste:%'),
  'ALERTA',
  'o e-mail do vigia e do tipo ALERTA'
);

select is(
  manutencao.alertar('teste', 'Alerta de teste', 'Corpo do alerta.'),
  0,
  'na mesma janela o alerta nao repete'
);

-- 2) O vigia --------------------------------------------------------------------------
-- Backup de dois dias atras e um e-mail que falhou agora.
delete from manutencao.backups_feitos;
insert into manutencao.backups_feitos (feito_em) values (now() - interval '2 days');
insert into public.meta_emails (chave, destinatario, assunto, corpo, status)
values ('teste-0124-falhou', 'alguem@teste.local', 'x', 'x', 'FALHOU');

select manutencao.vigiar();

select is(
  (select count(*)::int from public.notificacoes
    where destinatario_id = 'f0000000-0000-0000-0000-000000001241' and chave like 'vigia:backup:%'),
  1,
  'acusa o backup atrasado'
);

select is(
  (select count(*)::int from public.notificacoes
    where destinatario_id = 'f0000000-0000-0000-0000-000000001241' and chave like 'vigia:emails:%'),
  1,
  'acusa o e-mail que falhou'
);

-- 3) Backup registrado ----------------------------------------------------------------
select manutencao.registrar_backup(12345);

select ok(
  (select max(feito_em) > now() - interval '1 minute' from manutencao.backups_feitos),
  'o workflow registra o backup terminado'
);

-- 4) Fora da API ------------------------------------------------------------------------
select ok(
  not has_function_privilege('authenticated', 'manutencao.vigiar()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'manutencao.alertar(text, text, text, interval)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'manutencao.registrar_backup(bigint)', 'EXECUTE'),
  'vigia, alerta e registro de backup sao so do banco'
);

select ok(
  not has_function_privilege('authenticated', 'public.reservar_emails_de_meta(integer, text[])', 'EXECUTE'),
  'a reserva da fila segue so do service_role'
);

select * from finish();
rollback;
