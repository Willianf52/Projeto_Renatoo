-- ============================================================================
-- 0134: veiculo sem a ultima revisao informada nao gera aviso
--
-- `km_ultima_revisao` nascia 0 (0104). Num carro usado cadastrado sem esse
-- dado, o primeiro km do painel (80.000, por exemplo) contava como 80.000 km
-- sem revisao: a tela dizia "vencida" e gestores, supervisores e operadores
-- recebiam um aviso falso, um por carro.
--
-- Agora vazio (NULL) e "ninguem informou", e 0 continua sendo "carro novo".
-- `manutencao.avisar_revisao_do_veiculo()` (0104) nao muda: com NULL a conta
-- `km_atual - km_ultima_revisao` da NULL e o aviso nao sai. Informar o km da
-- revisao, no cadastro ou registrando uma manutencao do tipo Revisao, faz a
-- conta valer na hora (`greatest` ignora NULL).
-- ============================================================================

alter table public.veiculos alter column km_ultima_revisao drop not null;
alter table public.veiculos alter column km_ultima_revisao drop default;

comment on column public.veiculos.km_ultima_revisao is
  'Km da ultima revisao. NULL: ninguem informou, e o aviso dos 9.000 km nao sai. 0: carro novo.';

-- Os que estao em 0 sem nenhuma revisao registrada: o 0 era o padrao da
-- coluna, nao uma informacao.
update public.veiculos v
   set km_ultima_revisao = null
 where v.km_ultima_revisao = 0
   and not exists (
     select 1 from public.veiculo_manutencoes m
      where m.veiculo_id = v.id and m.tipo = 'REVISAO'
   );
