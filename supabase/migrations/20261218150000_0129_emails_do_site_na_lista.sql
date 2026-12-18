-- ============================================================================
-- 0129 -- Os 5 contatos do site, como na linha de e-mails da lista do antigo
--
-- Na lista de Site/Planta do sistema de referencia, um botao abre uma linha
-- com cinco campos: E-mails Ocorrencias, E-mails Checklists, E-mails Eventos,
-- E-mails FieldLab e Celulares SMS. Dois ja existem aqui e continuam fazendo
-- o que fazem:
--   - "E-mails Eventos"    = `emails_eventos` (0065: avisa abertura e
--                            finalizacao de ocorrencia);
--   - "E-mails Checklists" = `emails_checklist` (0082: aviso de inspecao).
-- Os outros tres nao tinham onde morar. Ficam guardados, para consulta, como
-- os campos de intervencao da 0082: este sistema nao manda SMS nem tem o
-- FieldLab, e nenhum aviso le estas colunas. No antigo os tres estao vazios
-- em todos os sites ativos (conferido em 18/12/2026).
--
-- Tudo aditivo: colunas novas com default vazio, nada muda nas linhas que
-- existem. Sem policy nova: a escrita passa pelas policies de UPDATE do site
-- que ja existem (0012/0032); so faltava o grant coluna a coluna (0038).
-- ============================================================================

alter table public.sites
  add column if not exists emails_ocorrencias text[] not null default '{}',
  add column if not exists emails_fieldlab text[] not null default '{}',
  add column if not exists celulares_sms text[] not null default '{}';

alter table public.sites drop constraint if exists sites_emails_ocorrencias_validos;
alter table public.sites
  add constraint sites_emails_ocorrencias_validos
  check (cardinality(emails_ocorrencias) <= 20 and public.lista_de_emails_valida(emails_ocorrencias));

alter table public.sites drop constraint if exists sites_emails_fieldlab_validos;
alter table public.sites
  add constraint sites_emails_fieldlab_validos
  check (cardinality(emails_fieldlab) <= 20 and public.lista_de_emails_valida(emails_fieldlab));

-- Celular com DDD, so digitos, como o exemplo do antigo ("11999999999"):
-- 10 (fixo) ou 11 (celular) digitos.
alter table public.sites drop constraint if exists sites_celulares_sms_validos;
alter table public.sites
  add constraint sites_celulares_sms_validos
  check (
    cardinality(celulares_sms) <= 20
    and array_to_string(celulares_sms, ',') ~ '^([0-9]{10,11}(,[0-9]{10,11})*)?$'
  );

comment on column public.sites.emails_ocorrencias is
  'E-mails Ocorrencias da linha de e-mails da lista ("E-mails Ocorrências" do antigo). So guardado: nenhum aviso le. Ver 0129.';
comment on column public.sites.emails_fieldlab is
  'E-mails FieldLab da linha de e-mails da lista. So guardado: este sistema nao tem o FieldLab. Ver 0129.';
comment on column public.sites.celulares_sms is
  'Celulares SMS (DDD + numero, so digitos) da linha de e-mails da lista. So guardado: este sistema nao manda SMS. Ver 0129.';

-- Os cadastros escrevem coluna a coluna (0038): sem estes grants, salvar a
-- linha de e-mails falharia com "permission denied".
grant insert (emails_ocorrencias, emails_fieldlab, celulares_sms) on public.sites to authenticated;
grant update (emails_ocorrencias, emails_fieldlab, celulares_sms) on public.sites to authenticated;
