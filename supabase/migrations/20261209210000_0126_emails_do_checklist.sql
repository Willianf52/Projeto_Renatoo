-- ============================================================================
-- 0126: "Email" e "Envio Email" do checklist passam a valer (etapa 2)
--
-- A 0125 guardou, por modelo, a lista "Email" e o "Envio Email" do cadastro de
-- referencia. Aqui o aviso de inspecao com o PDF passa a usa-los:
--
--   * site_e_checklist (o de todos os modelos hoje): recebem os "E-mails
--     Checklist" do site E os "Email" do modelo.
--   * so_site: so os do site; os do modelo ficam de fora.
--   * so_checklist: so os do modelo; os do site ficam de fora.
--   * nenhum: o checklist nao manda e-mail a ninguem.
--
-- Superior (0068), gestores (0080) e quem fez a inspecao (0102) seguem como
-- antes nos tres primeiros casos. Checklist sem modelo (chamada antiga, antes
-- da 0061) se comporta como site_e_checklist, sem lista de modelo.
--
-- A trava `manutencao.aviso_de_inspecao.somente_para` vale para TODAS as
-- fontes, inclusive a nova: enquanto estiver restrita, so os e-mails da lista
-- recebem (dono, 09/12/2026: adm01 e gesiel.quintela continuam barrados).
--
-- So a funcao muda; o gatilho que a chama (0068) segue o mesmo.
-- ============================================================================

create or replace function manutencao.email_do_checklist_ao_superior()
returns trigger
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
declare
  v_envio text := 'site_e_checklist';
  v_emails_do_modelo text[] := '{}';
begin
  begin
    if new.modelo_id is not null then
      select m.envio_email, m.emails
        into v_envio, v_emails_do_modelo
        from public.modelos_checklist m
       where m.id = new.modelo_id;
      v_envio := coalesce(v_envio, 'site_e_checklist');
      v_emails_do_modelo := coalesce(v_emails_do_modelo, '{}');
    end if;

    if v_envio = 'nenhum' then
      return null;
    end if;

    insert into public.checklist_emails (checklist_id, destinatario)
    select distinct new.id, d.email
      from (
        -- O superior de quem enviou, com a caixa marcada (0068).
        select lower(btrim(superior.email)) as email
          from public.visitas v
          join public.profiles autor on autor.id = v.funcionario_id
          join public.profiles superior on superior.id = autor.superior_id
         where v.id = new.visita_id
           and autor.email_superior_checklist
           and superior.ativo
           and superior.id <> autor.id
        union
        -- Todos os gestores ativos (0080), pela trava.
        select lower(btrim(g.email))
          from public.profiles g
         cross join manutencao.aviso_de_inspecao c
         where g.ativo
           and g.cargo = 'GESTOR'
           and (c.somente_para is null or lower(btrim(g.email)) = any (c.somente_para))
        union
        -- Os "E-mails Checklist" do site da visita (0082), pela mesma trava,
        -- salvo quando o modelo manda so pelo checklist.
        select lower(btrim(e))
          from public.visitas v
          join public.sites s on s.id = v.site_id
         cross join unnest(s.emails_checklist) as e
         cross join manutencao.aviso_de_inspecao c
         where v.id = new.visita_id
           and v_envio <> 'so_checklist'
           and (c.somente_para is null or lower(btrim(e)) = any (c.somente_para))
        union
        -- O "Email" do modelo (0125/0126), pela mesma trava, salvo quando o
        -- modelo manda so pelo site.
        select lower(btrim(e))
          from unnest(v_emails_do_modelo) as e
         cross join manutencao.aviso_de_inspecao c
         where v_envio <> 'so_site'
           and (c.somente_para is null or lower(btrim(e)) = any (c.somente_para))
        union
        -- Quem fez a inspecao (0102), de qualquer cargo, pela mesma trava.
        select lower(btrim(autor.email))
          from public.visitas v
          join public.profiles autor on autor.id = v.funcionario_id
         cross join manutencao.aviso_de_inspecao c
         where v.id = new.visita_id
           and autor.ativo
           and (c.somente_para is null or lower(btrim(autor.email)) = any (c.somente_para))
      ) as d
     where coalesce(d.email, '') <> '';
  exception when others then
    -- Como na 0065: um problema aqui nunca recusa o envio do checklist.
    raise warning 'email_do_checklist_ao_superior: e-mails nao enfileirados (checklist %): %', new.id, sqlerrm;
  end;
  return null;
end;
$$;

comment on column public.modelos_checklist.emails is
  '"Email" do checklist: recebem o aviso de inspecao com o PDF, conforme envio_email e a trava (0125, 0126).';
