/**
 * Opcoes do "Criar Checklist", com os mesmos textos e na mesma ordem do
 * formulario do sistema antigo (lido em 09/12/2026). O valor e o codigo
 * gravado no banco (checks da migration 0125).
 *
 * Fica fora do formulario para a action validar contra a mesma lista que a
 * tela mostra -- um POST montado a mao com valor fora dela e recusado aqui, e
 * de novo pelo check do banco.
 */

export type OpcaoFixa = { value: string; label: string };

export const ORDENACOES: OpcaoFixa[] = [
  { value: "1", label: "Randômica" },
  { value: "2", label: "Na ordem" },
];

export const ENVIOS_DE_EMAIL: OpcaoFixa[] = [
  { value: "site_e_checklist", label: "Envio de e-mail por site e pelo checklist" },
  { value: "so_site", label: "Envio de e-mail apenas por site" },
  { value: "so_checklist", label: "Envio de e-mail apenas pelo checklist" },
  { value: "nenhum", label: "Não enviar e-mails" },
];

export const ASSINATURAS: OpcaoFixa[] = [
  { value: "2", label: "2 assinaturas" },
  { value: "1", label: "1 assinatura" },
];

export const MODULOS: OpcaoFixa[] = [
  { value: "checklab", label: "Checklab" },
  { value: "firelab", label: "Firelab" },
  { value: "fieldlab", label: "FieldLab" },
  { value: "livro_ata", label: "Livro Ata" },
  { value: "inspecaolab", label: "InspeçãoLab" },
  { value: "gestao_de_leitos", label: "Gestão de Leitos" },
  { value: "sac", label: "SAC" },
];

export const TIPOS_DE_PREENCHIMENTO: OpcaoFixa[] = [
  { value: "ambos", label: "Ambos" },
  { value: "avulso", label: "Avulso" },
  { value: "agenda", label: "Agenda" },
];

export const TIPOS_DE_CALCULO: OpcaoFixa[] = [
  { value: "somatorio", label: "Somatório" },
  { value: "media_aritmetica", label: "Média Aritmética" },
  { value: "media_ponderada", label: "Média Ponderada" },
  { value: "media_harmonica", label: "Média Harmônica" },
  { value: "desvio_padrao", label: "Desvio Padrão" },
  { value: "notas_0_a_100", label: "Notas de 0 à 100" },
  { value: "percentual_de_preenchimento", label: "% de Preenchimento" },
];

export const VISUALIZACOES_NO_APP: OpcaoFixa[] = [
  { value: "horizontal", label: "Horizontal" },
  { value: "vertical", label: "Vertical" },
];

export const LAYOUTS_DO_PDF: OpcaoFixa[] = [
  { value: "normal", label: "Layout Normal" },
  { value: "compacto", label: "Layout Compacto" },
];

export const RESPOSTAS_NO_PDF: OpcaoFixa[] = [
  { value: "vertical", label: "Vertical" },
  { value: "horizontal", label: "Horizontal" },
  { value: "selecionadas", label: "Apenas Selecionadas" },
];

export const IMAGENS_NO_PDF: OpcaoFixa[] = [
  { value: "pequenas", label: "Pequenas" },
  { value: "grandes", label: "Grandes" },
];

/** O valor se estiver na lista; senao o primeiro, que e o padrao do antigo. */
export function valorDaLista(lista: OpcaoFixa[], valor: string, padrao: string): string {
  return lista.some((opcao) => opcao.value === valor) ? valor : padrao;
}

export function rotuloDe(lista: OpcaoFixa[], valor: string): string {
  return lista.find((opcao) => opcao.value === valor)?.label ?? "";
}
