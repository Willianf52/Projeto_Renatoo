export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      acoes: {
        Row: {
          ativo: boolean
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      agenda_sites: {
        Row: {
          agenda_id: number
          site_id: number
        }
        Insert: {
          agenda_id: number
          site_id: number
        }
        Update: {
          agenda_id?: number
          site_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "agenda_sites_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      agendas: {
        Row: {
          ativo: boolean
          criado_em: string
          data_final: string
          data_inicial: string
          grupo_usuario_id: number | null
          id: number
          modelo_id: number
          nome: string
          recorrencia: string
          responsavel_id: string | null
          tolerancia_dias: number
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          data_final: string
          data_inicial: string
          grupo_usuario_id?: number | null
          id?: never
          modelo_id: number
          nome: string
          recorrencia: string
          responsavel_id?: string | null
          tolerancia_dias?: number
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          data_final?: string
          data_inicial?: string
          grupo_usuario_id?: number | null
          id?: never
          modelo_id?: number
          nome?: string
          recorrencia?: string
          responsavel_id?: string | null
          tolerancia_dias?: number
        }
        Relationships: [
          {
            foreignKeyName: "agendas_grupo_usuario_id_fkey"
            columns: ["grupo_usuario_id"]
            isOneToOne: false
            referencedRelation: "grupos_usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendas_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_checklist"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      areas: {
        Row: {
          ativo: boolean
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      atalhos_fixados: {
        Row: {
          criado_em: string
          perfil_id: string
          posicao: number
          rota: string
        }
        Insert: {
          criado_em?: string
          perfil_id?: string
          posicao: number
          rota: string
        }
        Update: {
          criado_em?: string
          perfil_id?: string
          posicao?: number
          rota?: string
        }
        Relationships: [
          {
            foreignKeyName: "atalhos_fixados_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      auditoria: {
        Row: {
          ator_id: string | null
          criado_em: string
          dados_antigos: Json | null
          dados_novos: Json | null
          id: number
          operacao: string
          registro_id: string
          tabela: string
        }
        Insert: {
          ator_id?: string | null
          criado_em?: string
          dados_antigos?: Json | null
          dados_novos?: Json | null
          id?: never
          operacao: string
          registro_id: string
          tabela: string
        }
        Update: {
          ator_id?: string | null
          criado_em?: string
          dados_antigos?: Json | null
          dados_novos?: Json | null
          id?: never
          operacao?: string
          registro_id?: string
          tabela?: string
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_ator_id_fkey"
            columns: ["ator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_assinaturas: {
        Row: {
          checklist_id: number
          criado_em: string
          id: number
          nome: string | null
          ordem: number
          storage_path: string
        }
        Insert: {
          checklist_id: number
          criado_em?: string
          id?: never
          nome?: string | null
          ordem: number
          storage_path: string
        }
        Update: {
          checklist_id?: number
          criado_em?: string
          id?: never
          nome?: string | null
          ordem?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_assinaturas_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "checklists_visita"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_emails: {
        Row: {
          checklist_id: number
          criado_em: string
          destinatario: string
          enviado_em: string | null
          erro: string | null
          id: number
          id_externo: string | null
          reservado_em: string | null
          status: string
          tentativas: number
        }
        Insert: {
          checklist_id: number
          criado_em?: string
          destinatario: string
          enviado_em?: string | null
          erro?: string | null
          id?: never
          id_externo?: string | null
          reservado_em?: string | null
          status?: string
          tentativas?: number
        }
        Update: {
          checklist_id?: number
          criado_em?: string
          destinatario?: string
          enviado_em?: string | null
          erro?: string | null
          id?: never
          id_externo?: string | null
          reservado_em?: string | null
          status?: string
          tentativas?: number
        }
        Relationships: [
          {
            foreignKeyName: "checklist_emails_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "checklists_visita"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_fotos: {
        Row: {
          checklist_id: number
          criado_em: string
          id: number
          pergunta_id: number | null
          storage_path: string
        }
        Insert: {
          checklist_id: number
          criado_em?: string
          id?: never
          pergunta_id?: number | null
          storage_path: string
        }
        Update: {
          checklist_id?: number
          criado_em?: string
          id?: never
          pergunta_id?: number | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_fotos_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "checklists_visita"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_fotos_pergunta_id_fkey"
            columns: ["pergunta_id"]
            isOneToOne: false
            referencedRelation: "perguntas_checklist"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_respostas: {
        Row: {
          checklist_id: number
          observacao: string | null
          pergunta_id: number
          resposta: string
        }
        Insert: {
          checklist_id: number
          observacao?: string | null
          pergunta_id: number
          resposta: string
        }
        Update: {
          checklist_id?: number
          observacao?: string | null
          pergunta_id?: number
          resposta?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_respostas_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "checklists_visita"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_respostas_pergunta_id_fkey"
            columns: ["pergunta_id"]
            isOneToOne: false
            referencedRelation: "perguntas_checklist"
            referencedColumns: ["id"]
          },
        ]
      }
      checklists_visita: {
        Row: {
          ano: number
          aprovacao: string | null
          aprovacao_em: string | null
          aprovacao_motivo: string | null
          aprovacao_por: string | null
          assinatura_path: string
          criado_em: string
          enviado_por: string | null
          id: number
          modelo_id: number | null
          motivo: string | null
          numero: number
          tipo: string
          visita_id: number
        }
        Insert: {
          ano: number
          aprovacao?: string | null
          aprovacao_em?: string | null
          aprovacao_motivo?: string | null
          aprovacao_por?: string | null
          assinatura_path: string
          criado_em?: string
          enviado_por?: string | null
          id?: never
          modelo_id?: number | null
          motivo?: string | null
          numero: number
          tipo: string
          visita_id: number
        }
        Update: {
          ano?: number
          aprovacao?: string | null
          aprovacao_em?: string | null
          aprovacao_motivo?: string | null
          aprovacao_por?: string | null
          assinatura_path?: string
          criado_em?: string
          enviado_por?: string | null
          id?: never
          modelo_id?: number | null
          motivo?: string | null
          numero?: number
          tipo?: string
          visita_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "checklists_visita_aprovacao_por_fkey"
            columns: ["aprovacao_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklists_visita_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklists_visita_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_checklist"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklists_visita_visita_id_fkey"
            columns: ["visita_id"]
            isOneToOne: false
            referencedRelation: "visitas"
            referencedColumns: ["id"]
          },
        ]
      }
      cliente: {
        Row: {
          ativo: boolean
          cnpj: string | null
          criado_em: string
          legenda_nas_imagens: boolean
          logotipo_path: string | null
          min_caracteres_acoes: number
          min_caracteres_descricao: number
          nome_fantasia: string
          nome_fantasia_no_remetente: boolean
          ramo_atividade: string | null
          razao_social: string | null
          titulo_pdf: string | null
          unica: boolean
        }
        Insert: {
          ativo?: boolean
          cnpj?: string | null
          criado_em?: string
          legenda_nas_imagens?: boolean
          logotipo_path?: string | null
          min_caracteres_acoes?: number
          min_caracteres_descricao?: number
          nome_fantasia: string
          nome_fantasia_no_remetente?: boolean
          ramo_atividade?: string | null
          razao_social?: string | null
          titulo_pdf?: string | null
          unica?: boolean
        }
        Update: {
          ativo?: boolean
          cnpj?: string | null
          criado_em?: string
          legenda_nas_imagens?: boolean
          logotipo_path?: string | null
          min_caracteres_acoes?: number
          min_caracteres_descricao?: number
          nome_fantasia?: string
          nome_fantasia_no_remetente?: boolean
          ramo_atividade?: string | null
          razao_social?: string | null
          titulo_pdf?: string | null
          unica?: boolean
        }
        Relationships: []
      }
      clientes_atendidos: {
        Row: {
          criado_em: string
          grupo_site_id: number
          id: number
          usuario_id: string
        }
        Insert: {
          criado_em?: string
          grupo_site_id: number
          id?: never
          usuario_id: string
        }
        Update: {
          criado_em?: string
          grupo_site_id?: number
          id?: never
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_atendidos_grupo_site_id_fkey"
            columns: ["grupo_site_id"]
            isOneToOne: false
            referencedRelation: "grupos_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clientes_atendidos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coletores_dados: {
        Row: {
          ativo: boolean
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      dados_pessoais_dos_usuarios: {
        Row: {
          atualizado_em: string
          celular: string | null
          cpf: string | null
          profile_id: string
          re: string | null
          telefone: string | null
        }
        Insert: {
          atualizado_em?: string
          celular?: string | null
          cpf?: string | null
          profile_id: string
          re?: string | null
          telefone?: string | null
        }
        Update: {
          atualizado_em?: string
          celular?: string | null
          cpf?: string | null
          profile_id?: string
          re?: string | null
          telefone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dados_pessoais_dos_usuarios_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dispositivos_push: {
        Row: {
          atualizado_em: string
          plataforma: string
          token: string
          usuario_id: string
        }
        Insert: {
          atualizado_em?: string
          plataforma?: string
          token: string
          usuario_id: string
        }
        Update: {
          atualizado_em?: string
          plataforma?: string
          token?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispositivos_push_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      evento_permissoes: {
        Row: {
          canal: string
          evento_id: number
          grupo_site_id: number | null
          grupo_usuario_id: number | null
          id: number
        }
        Insert: {
          canal: string
          evento_id: number
          grupo_site_id?: number | null
          grupo_usuario_id?: number | null
          id?: never
        }
        Update: {
          canal?: string
          evento_id?: number
          grupo_site_id?: number | null
          grupo_usuario_id?: number | null
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "evento_permissoes_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evento_permissoes_grupo_site_id_fkey"
            columns: ["grupo_site_id"]
            isOneToOne: false
            referencedRelation: "grupos_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evento_permissoes_grupo_usuario_id_fkey"
            columns: ["grupo_usuario_id"]
            isOneToOne: false
            referencedRelation: "grupos_usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos: {
        Row: {
          alarme: boolean
          ativo: boolean
          bloqueio_repeticao_minutos: number | null
          criado_em: string
          descricao: string | null
          emails_copia: string[]
          enviar_superior_imediato: boolean
          finalizacao_automatica: boolean
          finalizacao_pela_ocorrencia_inicio: boolean
          grupo_responsavel_id: number | null
          id: number
          nome: string
          nps: string | null
          prorrogacao_minutos: number | null
          responsavel_atendimento_id: string | null
          setor_responsavel_id: number | null
          status_final: string | null
          superior_id: number | null
          tempo_atendimento_minutos: number | null
          tempo_finalizacao_minutos: number | null
          tipo_classificacao_id: number | null
          usuario_final_id: string | null
        }
        Insert: {
          alarme?: boolean
          ativo?: boolean
          bloqueio_repeticao_minutos?: number | null
          criado_em?: string
          descricao?: string | null
          emails_copia?: string[]
          enviar_superior_imediato?: boolean
          finalizacao_automatica?: boolean
          finalizacao_pela_ocorrencia_inicio?: boolean
          grupo_responsavel_id?: number | null
          id?: never
          nome: string
          nps?: string | null
          prorrogacao_minutos?: number | null
          responsavel_atendimento_id?: string | null
          setor_responsavel_id?: number | null
          status_final?: string | null
          superior_id?: number | null
          tempo_atendimento_minutos?: number | null
          tempo_finalizacao_minutos?: number | null
          tipo_classificacao_id?: number | null
          usuario_final_id?: string | null
        }
        Update: {
          alarme?: boolean
          ativo?: boolean
          bloqueio_repeticao_minutos?: number | null
          criado_em?: string
          descricao?: string | null
          emails_copia?: string[]
          enviar_superior_imediato?: boolean
          finalizacao_automatica?: boolean
          finalizacao_pela_ocorrencia_inicio?: boolean
          grupo_responsavel_id?: number | null
          id?: never
          nome?: string
          nps?: string | null
          prorrogacao_minutos?: number | null
          responsavel_atendimento_id?: string | null
          setor_responsavel_id?: number | null
          status_final?: string | null
          superior_id?: number | null
          tempo_atendimento_minutos?: number | null
          tempo_finalizacao_minutos?: number | null
          tipo_classificacao_id?: number | null
          usuario_final_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eventos_grupo_responsavel_id_fkey"
            columns: ["grupo_responsavel_id"]
            isOneToOne: false
            referencedRelation: "grupos_usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_responsavel_atendimento_id_fkey"
            columns: ["responsavel_atendimento_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_setor_responsavel_id_fkey"
            columns: ["setor_responsavel_id"]
            isOneToOne: false
            referencedRelation: "setores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_superior_id_fkey"
            columns: ["superior_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_tipo_classificacao_id_fkey"
            columns: ["tipo_classificacao_id"]
            isOneToOne: false
            referencedRelation: "tipos_de_classificacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_usuario_final_id_fkey"
            columns: ["usuario_final_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_de_uso: {
        Row: {
          cargo: string | null
          criado_em: string
          detalhes: Json
          evento: string
          id: number
          perfil_id: string | null
        }
        Insert: {
          cargo?: string | null
          criado_em?: string
          detalhes?: Json
          evento: string
          id?: never
          perfil_id?: string | null
        }
        Update: {
          cargo?: string | null
          criado_em?: string
          detalhes?: Json
          evento?: string
          id?: never
          perfil_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eventos_de_uso_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_notificacoes: {
        Row: {
          emails: string[]
          evento_id: number
        }
        Insert: {
          emails?: string[]
          evento_id: number
        }
        Update: {
          emails?: string[]
          evento_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "eventos_notificacoes_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: true
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_sites: {
        Row: {
          evento_id: number
          site_id: number
        }
        Insert: {
          evento_id: number
          site_id: number
        }
        Update: {
          evento_id?: number
          site_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "eventos_sites_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      fotos_de_usuario: {
        Row: {
          atualizada_em: string
          usuario_id: string
        }
        Insert: {
          atualizada_em?: string
          usuario_id: string
        }
        Update: {
          atualizada_em?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fotos_de_usuario_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grupos_perguntas: {
        Row: {
          ativo: boolean
          cor: string | null
          criado_em: string
          id: number
          nome: string
          ordem: number
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome: string
          ordem?: number
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome?: string
          ordem?: number
        }
        Relationships: []
      }
      grupos_sites: {
        Row: {
          ativo: boolean
          criado_em: string
          descricao: string | null
          grupo_pai_id: number | null
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          descricao?: string | null
          grupo_pai_id?: number | null
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          descricao?: string | null
          grupo_pai_id?: number | null
          id?: never
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "grupos_sites_grupo_pai_id_fkey"
            columns: ["grupo_pai_id"]
            isOneToOne: false
            referencedRelation: "grupos_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      grupos_sites_clientes: {
        Row: {
          criado_em: string
          grupo_site_id: number
          profile_id: string
        }
        Insert: {
          criado_em?: string
          grupo_site_id: number
          profile_id: string
        }
        Update: {
          criado_em?: string
          grupo_site_id?: number
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "grupos_sites_clientes_grupo_site_id_fkey"
            columns: ["grupo_site_id"]
            isOneToOne: false
            referencedRelation: "grupos_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_sites_clientes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grupos_usuarios: {
        Row: {
          criado_em: string
          descricao: string | null
          id: number
          nome: string
        }
        Insert: {
          criado_em?: string
          descricao?: string | null
          id?: never
          nome: string
        }
        Update: {
          criado_em?: string
          descricao?: string | null
          id?: never
          nome?: string
        }
        Relationships: []
      }
      grupos_usuarios_membros: {
        Row: {
          grupo_id: number
          profile_id: string
        }
        Insert: {
          grupo_id: number
          profile_id: string
        }
        Update: {
          grupo_id?: number
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "grupos_usuarios_membros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos_usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_usuarios_membros_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      importacoes: {
        Row: {
          criado_em: string
          detalhe: Json | null
          http_status: number
          id: number
          id_requisicao: string
          leituras_novas: number
          linhas_recebidas: number
          mensagem: string | null
          origem: string
          status: string
          visitas_gravadas: number
        }
        Insert: {
          criado_em?: string
          detalhe?: Json | null
          http_status: number
          id?: never
          id_requisicao: string
          leituras_novas?: number
          linhas_recebidas?: number
          mensagem?: string | null
          origem: string
          status: string
          visitas_gravadas?: number
        }
        Update: {
          criado_em?: string
          detalhe?: Json | null
          http_status?: number
          id?: never
          id_requisicao?: string
          leituras_novas?: number
          linhas_recebidas?: number
          mensagem?: string | null
          origem?: string
          status?: string
          visitas_gravadas?: number
        }
        Relationships: []
      }
      leituras: {
        Row: {
          acao_id: number | null
          area_id: number | null
          criado_em: string
          data_hora: string
          data_integracao: string | null
          evento_id: number | null
          id: number
          latitude: number | null
          longitude: number | null
          observacao: string | null
          precisao_metros: number | null
          qr_code_id: number | null
          qualificador_id: number | null
          tem_localizacao: boolean
          visita_id: number
        }
        Insert: {
          acao_id?: number | null
          area_id?: number | null
          criado_em?: string
          data_hora: string
          data_integracao?: string | null
          evento_id?: number | null
          id?: never
          latitude?: number | null
          longitude?: number | null
          observacao?: string | null
          precisao_metros?: number | null
          qr_code_id?: number | null
          qualificador_id?: number | null
          tem_localizacao?: boolean
          visita_id: number
        }
        Update: {
          acao_id?: number | null
          area_id?: number | null
          criado_em?: string
          data_hora?: string
          data_integracao?: string | null
          evento_id?: number | null
          id?: never
          latitude?: number | null
          longitude?: number | null
          observacao?: string | null
          precisao_metros?: number | null
          qr_code_id?: number | null
          qualificador_id?: number | null
          tem_localizacao?: boolean
          visita_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "leituras_acao_id_fkey"
            columns: ["acao_id"]
            isOneToOne: false
            referencedRelation: "acoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leituras_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leituras_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leituras_qr_code_id_fkey"
            columns: ["qr_code_id"]
            isOneToOne: false
            referencedRelation: "qr_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leituras_qualificador_id_fkey"
            columns: ["qualificador_id"]
            isOneToOne: false
            referencedRelation: "qualificadores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leituras_visita_id_fkey"
            columns: ["visita_id"]
            isOneToOne: false
            referencedRelation: "visitas"
            referencedColumns: ["id"]
          },
        ]
      }
      limites_de_taxa: {
        Row: {
          chave: string
          contagem: number
          expira_em: string
        }
        Insert: {
          chave: string
          contagem: number
          expira_em: string
        }
        Update: {
          chave?: string
          contagem?: number
          expira_em?: string
        }
        Relationships: []
      }
      maquina_manutencoes: {
        Row: {
          criado_em: string
          data: string
          descricao: string
          id: number
          maquina_id: number
          registrado_por: string
          tipo: string
        }
        Insert: {
          criado_em?: string
          data?: string
          descricao?: string
          id?: never
          maquina_id: number
          registrado_por?: string
          tipo: string
        }
        Update: {
          criado_em?: string
          data?: string
          descricao?: string
          id?: never
          maquina_id?: number
          registrado_por?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "maquina_manutencoes_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maquina_manutencoes_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      maquinas: {
        Row: {
          ativo: boolean
          criado_em: string
          descricao: string
          id: number
          modelo: string
          patrimonio: string
          site_id: number
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          descricao?: string
          id?: never
          modelo: string
          patrimonio?: string
          site_id: number
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          descricao?: string
          id?: never
          modelo?: string
          patrimonio?: string
          site_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "maquinas_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_emails: {
        Row: {
          assunto: string
          chave: string
          corpo: string
          criado_em: string
          destinatario: string
          enviado_em: string | null
          erro: string | null
          id: number
          id_externo: string | null
          reservado_em: string | null
          status: string
          tentativas: number
          tipo: string
        }
        Insert: {
          assunto: string
          chave: string
          corpo: string
          criado_em?: string
          destinatario: string
          enviado_em?: string | null
          erro?: string | null
          id?: never
          id_externo?: string | null
          reservado_em?: string | null
          status?: string
          tentativas?: number
          tipo?: string
        }
        Update: {
          assunto?: string
          chave?: string
          corpo?: string
          criado_em?: string
          destinatario?: string
          enviado_em?: string | null
          erro?: string | null
          id?: never
          id_externo?: string | null
          reservado_em?: string | null
          status?: string
          tentativas?: number
          tipo?: string
        }
        Relationships: []
      }
      metas_de_visita: {
        Row: {
          ativo: boolean
          criado_em: string
          encerrada_em: string | null
          id: number
          inicia_em: string
          periodo: string
          quantidade: number
          site_id: number
          usuario_id: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          encerrada_em?: string | null
          id?: never
          inicia_em?: string
          periodo?: string
          quantidade: number
          site_id: number
          usuario_id: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          encerrada_em?: string | null
          id?: never
          inicia_em?: string
          periodo?: string
          quantidade?: number
          site_id?: number
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "metas_de_visita_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metas_de_visita_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      metas_visitas: {
        Row: {
          competencia: string
          criado_em: string
          id: number
          quantidade_esperada: number
          site_id: number
        }
        Insert: {
          competencia: string
          criado_em?: string
          id?: never
          quantidade_esperada: number
          site_id: number
        }
        Update: {
          competencia?: string
          criado_em?: string
          id?: never
          quantidade_esperada?: number
          site_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "metas_visitas_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      modelos_checklist: {
        Row: {
          ativo: boolean
          criado_em: string
          descricao: string | null
          emails: string[]
          envio_email: string
          exibir_assinatura_no_pdf: boolean
          exige_aprovacao: boolean
          foto_obrigatoria: boolean
          id: number
          layout_pdf: string
          layout_pdf_imagens: string
          layout_pdf_respostas: string
          min_caracteres_observacao: number | null
          modulo: string
          nome: string
          ordem_aleatoria: boolean
          ordem_respostas_aleatoria: boolean
          padrao: boolean
          quantidade_de_assinaturas: number
          tipo_calculo: string
          tipo_preenchimento: string
          visualizacao_app: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          descricao?: string | null
          emails?: string[]
          envio_email?: string
          exibir_assinatura_no_pdf?: boolean
          exige_aprovacao?: boolean
          foto_obrigatoria?: boolean
          id?: never
          layout_pdf?: string
          layout_pdf_imagens?: string
          layout_pdf_respostas?: string
          min_caracteres_observacao?: number | null
          modulo?: string
          nome: string
          ordem_aleatoria?: boolean
          ordem_respostas_aleatoria?: boolean
          padrao?: boolean
          quantidade_de_assinaturas?: number
          tipo_calculo?: string
          tipo_preenchimento?: string
          visualizacao_app?: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          descricao?: string | null
          emails?: string[]
          envio_email?: string
          exibir_assinatura_no_pdf?: boolean
          exige_aprovacao?: boolean
          foto_obrigatoria?: boolean
          id?: never
          layout_pdf?: string
          layout_pdf_imagens?: string
          layout_pdf_respostas?: string
          min_caracteres_observacao?: number | null
          modulo?: string
          nome?: string
          ordem_aleatoria?: boolean
          ordem_respostas_aleatoria?: boolean
          padrao?: boolean
          quantidade_de_assinaturas?: number
          tipo_calculo?: string
          tipo_preenchimento?: string
          visualizacao_app?: string
        }
        Relationships: []
      }
      modelos_checklist_grupos: {
        Row: {
          criado_em: string
          grupo_site_id: number
          modelo_id: number
        }
        Insert: {
          criado_em?: string
          grupo_site_id: number
          modelo_id: number
        }
        Update: {
          criado_em?: string
          grupo_site_id?: number
          modelo_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "modelos_checklist_grupos_grupo_site_id_fkey"
            columns: ["grupo_site_id"]
            isOneToOne: false
            referencedRelation: "grupos_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "modelos_checklist_grupos_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_checklist"
            referencedColumns: ["id"]
          },
        ]
      }
      modelos_checklist_grupos_usuarios: {
        Row: {
          grupo_usuario_id: number
          modelo_id: number
        }
        Insert: {
          grupo_usuario_id: number
          modelo_id: number
        }
        Update: {
          grupo_usuario_id?: number
          modelo_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "modelos_checklist_grupos_usuarios_grupo_usuario_id_fkey"
            columns: ["grupo_usuario_id"]
            isOneToOne: false
            referencedRelation: "grupos_usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "modelos_checklist_grupos_usuarios_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_checklist"
            referencedColumns: ["id"]
          },
        ]
      }
      modelos_checklist_usuarios: {
        Row: {
          modelo_id: number
          perfil_id: string
        }
        Insert: {
          modelo_id: number
          perfil_id: string
        }
        Update: {
          modelo_id?: number
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "modelos_checklist_usuarios_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_checklist"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "modelos_checklist_usuarios_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      motivos_visita: {
        Row: {
          ativo: boolean
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      notificacoes: {
        Row: {
          chave: string | null
          criada_em: string
          destinatario_id: string
          id: number
          lida_em: string | null
          link: string | null
          texto: string
          tipo: string
          titulo: string
        }
        Insert: {
          chave?: string | null
          criada_em?: string
          destinatario_id: string
          id?: never
          lida_em?: string | null
          link?: string | null
          texto?: string
          tipo: string
          titulo: string
        }
        Update: {
          chave?: string | null
          criada_em?: string
          destinatario_id?: string
          id?: never
          lida_em?: string | null
          link?: string | null
          texto?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_destinatario_id_fkey"
            columns: ["destinatario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_andamentos: {
        Row: {
          apoio: string[]
          autor_id: string | null
          avisar: string[]
          classificacao_id: number | null
          criado_em: string
          emails_externos: string[]
          grupo_usuario_id: number | null
          id: number
          ocorrencia_id: number
          responsavel_id: string | null
          status_novo: string | null
          texto: string
          tipo: string
          tipo_analise_id: number
        }
        Insert: {
          apoio?: string[]
          autor_id?: string | null
          avisar?: string[]
          classificacao_id?: number | null
          criado_em?: string
          emails_externos?: string[]
          grupo_usuario_id?: number | null
          id?: never
          ocorrencia_id: number
          responsavel_id?: string | null
          status_novo?: string | null
          texto: string
          tipo: string
          tipo_analise_id: number
        }
        Update: {
          apoio?: string[]
          autor_id?: string | null
          avisar?: string[]
          classificacao_id?: number | null
          criado_em?: string
          emails_externos?: string[]
          grupo_usuario_id?: number | null
          id?: never
          ocorrencia_id?: number
          responsavel_id?: string | null
          status_novo?: string | null
          texto?: string
          tipo?: string
          tipo_analise_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencia_andamentos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_andamentos_classificacao_id_fkey"
            columns: ["classificacao_id"]
            isOneToOne: false
            referencedRelation: "tipos_de_classificacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_andamentos_grupo_usuario_id_fkey"
            columns: ["grupo_usuario_id"]
            isOneToOne: false
            referencedRelation: "grupos_usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_andamentos_ocorrencia_id_fkey"
            columns: ["ocorrencia_id"]
            isOneToOne: false
            referencedRelation: "ocorrencias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_andamentos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_andamentos_tipo_analise_id_fkey"
            columns: ["tipo_analise_id"]
            isOneToOne: false
            referencedRelation: "tipos_de_analise"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_arquivos: {
        Row: {
          andamento_id: number | null
          criado_em: string
          id: number
          nome_original: string
          ocorrencia_id: number
          storage_path: string
        }
        Insert: {
          andamento_id?: number | null
          criado_em?: string
          id?: never
          nome_original: string
          ocorrencia_id: number
          storage_path: string
        }
        Update: {
          andamento_id?: number | null
          criado_em?: string
          id?: never
          nome_original?: string
          ocorrencia_id?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencia_arquivos_andamento_id_fkey"
            columns: ["andamento_id"]
            isOneToOne: false
            referencedRelation: "ocorrencia_andamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_arquivos_ocorrencia_id_fkey"
            columns: ["ocorrencia_id"]
            isOneToOne: false
            referencedRelation: "ocorrencias"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_emails: {
        Row: {
          andamento_id: number | null
          criado_em: string
          destinatario: string
          enviado_em: string | null
          enviado_por: string | null
          erro: string | null
          id: number
          id_externo: string | null
          motivo: string
          ocorrencia_id: number
          reservado_em: string | null
          status: string
          tentativas: number
        }
        Insert: {
          andamento_id?: number | null
          criado_em?: string
          destinatario: string
          enviado_em?: string | null
          enviado_por?: string | null
          erro?: string | null
          id?: never
          id_externo?: string | null
          motivo: string
          ocorrencia_id: number
          reservado_em?: string | null
          status?: string
          tentativas?: number
        }
        Update: {
          andamento_id?: number | null
          criado_em?: string
          destinatario?: string
          enviado_em?: string | null
          enviado_por?: string | null
          erro?: string | null
          id?: never
          id_externo?: string | null
          motivo?: string
          ocorrencia_id?: number
          reservado_em?: string | null
          status?: string
          tentativas?: number
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencia_emails_andamento_id_fkey"
            columns: ["andamento_id"]
            isOneToOne: false
            referencedRelation: "ocorrencia_andamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_emails_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencia_emails_ocorrencia_id_fkey"
            columns: ["ocorrencia_id"]
            isOneToOne: false
            referencedRelation: "ocorrencias"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencias: {
        Row: {
          aberta_por: string | null
          ano: number
          checklist_id: number | null
          classificacao_id: number | null
          criado_em: string
          evento_id: number
          finalizada_em: string | null
          id: number
          local_descricao: string | null
          numero: number
          observacao: string | null
          origem: string
          pergunta_id: number | null
          pergunta_texto: string | null
          resposta: string | null
          site_id: number
          status: string
          subevento_id: number | null
          visita_id: number | null
        }
        Insert: {
          aberta_por?: string | null
          ano: number
          checklist_id?: number | null
          classificacao_id?: number | null
          criado_em?: string
          evento_id: number
          finalizada_em?: string | null
          id?: never
          local_descricao?: string | null
          numero: number
          observacao?: string | null
          origem?: string
          pergunta_id?: number | null
          pergunta_texto?: string | null
          resposta?: string | null
          site_id: number
          status?: string
          subevento_id?: number | null
          visita_id?: number | null
        }
        Update: {
          aberta_por?: string | null
          ano?: number
          checklist_id?: number | null
          classificacao_id?: number | null
          criado_em?: string
          evento_id?: number
          finalizada_em?: string | null
          id?: never
          local_descricao?: string | null
          numero?: number
          observacao?: string | null
          origem?: string
          pergunta_id?: number | null
          pergunta_texto?: string | null
          resposta?: string | null
          site_id?: number
          status?: string
          subevento_id?: number | null
          visita_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencias_aberta_por_fkey"
            columns: ["aberta_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencias_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "checklists_visita"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencias_classificacao_id_fkey"
            columns: ["classificacao_id"]
            isOneToOne: false
            referencedRelation: "tipos_de_classificacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencias_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencias_pergunta_id_fkey"
            columns: ["pergunta_id"]
            isOneToOne: false
            referencedRelation: "perguntas_checklist"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencias_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencias_subevento_id_fkey"
            columns: ["subevento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ocorrencias_visita_id_fkey"
            columns: ["visita_id"]
            isOneToOne: false
            referencedRelation: "visitas"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_subscriptions: {
        Row: {
          current_period_end: string
          current_period_start: string
          extra_storage_gb: number
          extra_users: number
          organization_id: boolean
          plan_id: string
          status: string
          updated_at: string
        }
        Insert: {
          current_period_end: string
          current_period_start: string
          extra_storage_gb?: number
          extra_users?: number
          organization_id?: boolean
          plan_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          current_period_end?: string
          current_period_start?: string
          extra_storage_gb?: number
          extra_users?: number
          organization_id?: boolean
          plan_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "cliente"
            referencedColumns: ["unica"]
          },
          {
            foreignKeyName: "organization_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      perguntas_checklist: {
        Row: {
          ativo: boolean
          criado_em: string
          evento_id: number | null
          grupo_pergunta_id: number | null
          id: number
          modelo_id: number
          obrigatoria: boolean
          ordem: number
          pergunta_base_id: number | null
          peso: number
          resposta_gatilho: string | null
          texto: string
          tipo_resposta: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          evento_id?: number | null
          grupo_pergunta_id?: number | null
          id?: never
          modelo_id: number
          obrigatoria?: boolean
          ordem: number
          pergunta_base_id?: number | null
          peso?: number
          resposta_gatilho?: string | null
          texto: string
          tipo_resposta?: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          evento_id?: number | null
          grupo_pergunta_id?: number | null
          id?: never
          modelo_id?: number
          obrigatoria?: boolean
          ordem?: number
          pergunta_base_id?: number | null
          peso?: number
          resposta_gatilho?: string | null
          texto?: string
          tipo_resposta?: string
        }
        Relationships: [
          {
            foreignKeyName: "perguntas_checklist_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perguntas_checklist_grupo_pergunta_id_fkey"
            columns: ["grupo_pergunta_id"]
            isOneToOne: false
            referencedRelation: "grupos_perguntas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perguntas_checklist_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "modelos_checklist"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perguntas_checklist_pergunta_base_id_fkey"
            columns: ["pergunta_base_id"]
            isOneToOne: false
            referencedRelation: "perguntas_checklist"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_addons: {
        Row: {
          extra_user_price_cents: number
          storage_pack_gb: number
          storage_pack_price_cents: number
          unica: boolean
        }
        Insert: {
          extra_user_price_cents?: number
          storage_pack_gb?: number
          storage_pack_price_cents?: number
          unica?: boolean
        }
        Update: {
          extra_user_price_cents?: number
          storage_pack_gb?: number
          storage_pack_price_cents?: number
          unica?: boolean
        }
        Relationships: []
      }
      plans: {
        Row: {
          active: boolean
          id: string
          max_inspections_month: number
          max_inspectors: number
          monthly_price_cents: number
          name: string
          retention_months: number
          sort_order: number
          storage_gb: number
          unlimited: boolean
        }
        Insert: {
          active?: boolean
          id: string
          max_inspections_month: number
          max_inspectors: number
          monthly_price_cents?: number
          name: string
          retention_months?: number
          sort_order?: number
          storage_gb: number
          unlimited?: boolean
        }
        Update: {
          active?: boolean
          id?: string
          max_inspections_month?: number
          max_inspectors?: number
          monthly_price_cents?: number
          name?: string
          retention_months?: number
          sort_order?: number
          storage_gb?: number
          unlimited?: boolean
        }
        Relationships: []
      }
      profiles: {
        Row: {
          alerta_panico_id: number | null
          ativo: boolean
          cargo: string
          created_at: string
          email: string
          email_superior_checklist: boolean
          email_superior_evento: boolean
          email_superior_ocorrencia: boolean
          funcao: string | null
          id: string
          lingua: string
          login: string | null
          nome_completo: string | null
          numero: number
          pais: string
          setor_id: number | null
          superior_id: string | null
          tipo: string
        }
        Insert: {
          alerta_panico_id?: number | null
          ativo?: boolean
          cargo?: string
          created_at?: string
          email: string
          email_superior_checklist?: boolean
          email_superior_evento?: boolean
          email_superior_ocorrencia?: boolean
          funcao?: string | null
          id: string
          lingua?: string
          login?: string | null
          nome_completo?: string | null
          numero?: number
          pais?: string
          setor_id?: number | null
          superior_id?: string | null
          tipo?: string
        }
        Update: {
          alerta_panico_id?: number | null
          ativo?: boolean
          cargo?: string
          created_at?: string
          email?: string
          email_superior_checklist?: boolean
          email_superior_evento?: boolean
          email_superior_ocorrencia?: boolean
          funcao?: string | null
          id?: string
          lingua?: string
          login?: string | null
          nome_completo?: string | null
          numero?: number
          pais?: string
          setor_id?: number | null
          superior_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_alerta_panico_id_fkey"
            columns: ["alerta_panico_id"]
            isOneToOne: false
            referencedRelation: "tipos_alerta_panico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_setor_id_fkey"
            columns: ["setor_id"]
            isOneToOne: false
            referencedRelation: "setores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_superior_id_fkey"
            columns: ["superior_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_codes: {
        Row: {
          ativo: boolean
          codigo: string
          criado_em: string
          finalidade: string | null
          id: number
          site_id: number
        }
        Insert: {
          ativo?: boolean
          codigo: string
          criado_em?: string
          finalidade?: string | null
          id?: never
          site_id: number
        }
        Update: {
          ativo?: boolean
          codigo?: string
          criado_em?: string
          finalidade?: string | null
          id?: never
          site_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "qr_codes_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      qualificadores: {
        Row: {
          ativo: boolean
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      setores: {
        Row: {
          ativo: boolean
          cor: string | null
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      site_anexos: {
        Row: {
          criado_em: string
          criado_por: string | null
          id: number
          nome_original: string
          site_id: number
          storage_path: string
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          id?: never
          nome_original: string
          site_id: number
          storage_path: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          id?: never
          nome_original?: string
          site_id?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_anexos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_anexos_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      site_itens: {
        Row: {
          criado_em: string
          id: number
          nome: string
          observacao: string
          quantidade: number
          site_id: number
          tipo: string
        }
        Insert: {
          criado_em?: string
          id?: never
          nome: string
          observacao?: string
          quantidade?: number
          site_id: number
          tipo: string
        }
        Update: {
          criado_em?: string
          id?: never
          nome?: string
          observacao?: string
          quantidade?: number
          site_id?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_itens_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          ativo: boolean
          bairro: string | null
          celulares_sms: string[]
          cep: string | null
          cidade: string | null
          cod_cliente: string | null
          cod_posto: string | null
          complemento: string | null
          criado_em: string
          criado_por: string | null
          data_desinstalacao: string | null
          data_instalacao: string | null
          dias_instalacao: number | null
          emails_checklist: string[]
          emails_eventos: string[]
          emails_fieldlab: string[]
          emails_ocorrencias: string[]
          endereco: string | null
          filial: string | null
          gerar_qrcode_automatico: boolean
          gerar_registro_coletas: boolean
          grupo_site_id: number
          id: number
          info_adicional_1: string | null
          info_adicional_2: string | null
          latitude: number | null
          longitude: number | null
          nome: string
          notificar_eventos: string[]
          numero: string | null
          observacao: string | null
          pais: string
          raio_metros: number | null
          recebe_visita: boolean
          regional: string | null
          responsavel_id: string | null
          responsavel_perda_id: string | null
          responsavel_prevencao_id: string | null
          sigla: string | null
          site_superior_id: number | null
          tipo_curva_id: number | null
          tipo_intervencao: string | null
          tipo_servico_id: number | null
          uf: string | null
        }
        Insert: {
          ativo?: boolean
          bairro?: string | null
          celulares_sms?: string[]
          cep?: string | null
          cidade?: string | null
          cod_cliente?: string | null
          cod_posto?: string | null
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          data_desinstalacao?: string | null
          data_instalacao?: string | null
          dias_instalacao?: number | null
          emails_checklist?: string[]
          emails_eventos?: string[]
          emails_fieldlab?: string[]
          emails_ocorrencias?: string[]
          endereco?: string | null
          filial?: string | null
          gerar_qrcode_automatico?: boolean
          gerar_registro_coletas?: boolean
          grupo_site_id: number
          id?: never
          info_adicional_1?: string | null
          info_adicional_2?: string | null
          latitude?: number | null
          longitude?: number | null
          nome: string
          notificar_eventos?: string[]
          numero?: string | null
          observacao?: string | null
          pais?: string
          raio_metros?: number | null
          recebe_visita?: boolean
          regional?: string | null
          responsavel_id?: string | null
          responsavel_perda_id?: string | null
          responsavel_prevencao_id?: string | null
          sigla?: string | null
          site_superior_id?: number | null
          tipo_curva_id?: number | null
          tipo_intervencao?: string | null
          tipo_servico_id?: number | null
          uf?: string | null
        }
        Update: {
          ativo?: boolean
          bairro?: string | null
          celulares_sms?: string[]
          cep?: string | null
          cidade?: string | null
          cod_cliente?: string | null
          cod_posto?: string | null
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          data_desinstalacao?: string | null
          data_instalacao?: string | null
          dias_instalacao?: number | null
          emails_checklist?: string[]
          emails_eventos?: string[]
          emails_fieldlab?: string[]
          emails_ocorrencias?: string[]
          endereco?: string | null
          filial?: string | null
          gerar_qrcode_automatico?: boolean
          gerar_registro_coletas?: boolean
          grupo_site_id?: number
          id?: never
          info_adicional_1?: string | null
          info_adicional_2?: string | null
          latitude?: number | null
          longitude?: number | null
          nome?: string
          notificar_eventos?: string[]
          numero?: string | null
          observacao?: string | null
          pais?: string
          raio_metros?: number | null
          recebe_visita?: boolean
          regional?: string | null
          responsavel_id?: string | null
          responsavel_perda_id?: string | null
          responsavel_prevencao_id?: string | null
          sigla?: string | null
          site_superior_id?: number | null
          tipo_curva_id?: number | null
          tipo_intervencao?: string | null
          tipo_servico_id?: number | null
          uf?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sites_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_grupo_site_id_fkey"
            columns: ["grupo_site_id"]
            isOneToOne: false
            referencedRelation: "grupos_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_responsavel_perda_id_fkey"
            columns: ["responsavel_perda_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_responsavel_prevencao_id_fkey"
            columns: ["responsavel_prevencao_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_site_superior_id_fkey"
            columns: ["site_superior_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_tipo_curva_id_fkey"
            columns: ["tipo_curva_id"]
            isOneToOne: false
            referencedRelation: "tipos_curva"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_tipo_servico_id_fkey"
            columns: ["tipo_servico_id"]
            isOneToOne: false
            referencedRelation: "tipos_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      sites_grupos_extras: {
        Row: {
          criado_em: string
          grupo_site_id: number
          id: number
          site_id: number
        }
        Insert: {
          criado_em?: string
          grupo_site_id: number
          id?: never
          site_id: number
        }
        Update: {
          criado_em?: string
          grupo_site_id?: number
          id?: never
          site_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "sites_grupos_extras_grupo_site_id_fkey"
            columns: ["grupo_site_id"]
            isOneToOne: false
            referencedRelation: "grupos_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_grupos_extras_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      tipos_alerta_panico: {
        Row: {
          ativo: boolean
          cor: string | null
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      tipos_curva: {
        Row: {
          ativo: boolean
          cor: string | null
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      tipos_de_analise: {
        Row: {
          ativo: boolean
          cor: string | null
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      tipos_de_classificacao: {
        Row: {
          ativo: boolean
          cor: string | null
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          cor?: string | null
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      tipos_servico: {
        Row: {
          ativo: boolean
          criado_em: string
          id: number
          nome: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: never
          nome?: string
        }
        Relationships: []
      }
      veiculo_km: {
        Row: {
          id: number
          km: number
          registrado_em: string
          registrado_por: string
          veiculo_id: number
        }
        Insert: {
          id?: never
          km: number
          registrado_em?: string
          registrado_por?: string
          veiculo_id: number
        }
        Update: {
          id?: never
          km?: number
          registrado_em?: string
          registrado_por?: string
          veiculo_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "veiculo_km_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "veiculo_km_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      veiculo_manutencoes: {
        Row: {
          criado_em: string
          data: string
          descricao: string
          id: number
          km: number | null
          registrado_por: string
          tipo: string
          veiculo_id: number
        }
        Insert: {
          criado_em?: string
          data?: string
          descricao?: string
          id?: never
          km?: number | null
          registrado_por?: string
          tipo: string
          veiculo_id: number
        }
        Update: {
          criado_em?: string
          data?: string
          descricao?: string
          id?: never
          km?: number | null
          registrado_por?: string
          tipo?: string
          veiculo_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "veiculo_manutencoes_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "veiculo_manutencoes_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      veiculos: {
        Row: {
          ativo: boolean
          cor: string
          criado_em: string
          empresa: string
          id: number
          km_atual: number
          km_ultima_revisao: number | null
          modelo: string
          placa: string
          usuario_id: string | null
        }
        Insert: {
          ativo?: boolean
          cor?: string
          criado_em?: string
          empresa?: string
          id?: never
          km_atual?: number
          km_ultima_revisao?: number | null
          modelo: string
          placa: string
          usuario_id?: string | null
        }
        Update: {
          ativo?: boolean
          cor?: string
          criado_em?: string
          empresa?: string
          id?: never
          km_atual?: number
          km_ultima_revisao?: number | null
          modelo?: string
          placa?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "veiculos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      visitas: {
        Row: {
          coletor_dados_id: number | null
          criado_em: string
          data_integracao: string | null
          finalizada_em: string | null
          funcionario_id: string | null
          id: number
          motivo_visita_id: number | null
          numero_coleta: string
          site_id: number
        }
        Insert: {
          coletor_dados_id?: number | null
          criado_em?: string
          data_integracao?: string | null
          finalizada_em?: string | null
          funcionario_id?: string | null
          id?: never
          motivo_visita_id?: number | null
          numero_coleta: string
          site_id: number
        }
        Update: {
          coletor_dados_id?: number | null
          criado_em?: string
          data_integracao?: string | null
          finalizada_em?: string | null
          funcionario_id?: string | null
          id?: never
          motivo_visita_id?: number | null
          numero_coleta?: string
          site_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "visitas_coletor_dados_id_fkey"
            columns: ["coletor_dados_id"]
            isOneToOne: false
            referencedRelation: "coletores_dados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visitas_funcionario_id_fkey"
            columns: ["funcionario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visitas_motivo_visita_id_fkey"
            columns: ["motivo_visita_id"]
            isOneToOne: false
            referencedRelation: "motivos_visita"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visitas_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      abandonar_visita: { Args: { p_visita_id: number }; Returns: undefined }
      agendamentos_do_periodo: {
        Args: { p_fim: string; p_inicio: string }
        Returns: {
          agenda: string
          agenda_id: number
          checklist_id: number
          data_planejada: string
          grupo_usuario_id: number
          modelo: string
          modelo_id: number
          prazo: string
          realizado_em: string
          responsavel_id: string
          site_id: number
          status: string
        }[]
      }
      alterar_eventos_em_massa: {
        Args: {
          p_eventos: number[]
          p_grupo_responsavel_id: number
          p_sites: number[]
          p_substituir: boolean
        }
        Returns: number
      }
      cadastrar_coletas_manuais: {
        Args: {
          p_acao_id?: number
          p_area_id?: number
          p_coletor_dados_id?: number
          p_data_hora: string
          p_evento_id?: number
          p_funcionario_id: string
          p_qualificador_id?: number
          p_quantidade: number
          p_site_id: number
        }
        Returns: number
      }
      consumir_limite_de_taxa: {
        Args: { p_chave: string; p_janela_ms: number; p_limite: number }
        Returns: number
      }
      decidir_aprovacao_do_checklist: {
        Args: { p_checklist_id: number; p_decisao: string; p_motivo?: string }
        Returns: undefined
      }
      duplicar_modelo: {
        Args: { p_modelo_id: number; p_nome: string }
        Returns: number
      }
      encerrar_meta_de_visita: { Args: { p_id: number }; Returns: string }
      enviar_ocorrencia_por_email: {
        Args: { p_destinatarios: string[]; p_ocorrencia_id: number }
        Returns: number
      }
      excluir_evento: { Args: { p_evento_id: number }; Returns: undefined }
      get_organization_usage: {
        Args: never
        Returns: {
          active_users: number
          current_period_end: string
          extra_storage_gb: number
          extra_users: number
          inspections_limit: number
          inspections_month: number
          plan_id: string
          plan_name: string
          status: string
          storage_bytes: number
          storage_limit_bytes: number
          unlimited: boolean
          users_limit: number
        }[]
      }
      historico_de_checklist: {
        Args: { p_deslocamento?: number; p_filtros: Json; p_limite?: number }
        Returns: Json
      }
      lista_de_emails_valida: { Args: { p_emails: string[] }; Returns: boolean }
      mover_pergunta: {
        Args: { p_para_cima: boolean; p_pergunta_id: number }
        Returns: undefined
      }
      nome_do_funcionario: {
        Args: { v: Database["public"]["Tables"]["visitas"]["Row"] }
        Returns: string
      }
      nota_pelo_tipo_de_calculo: {
        Args: {
          p_conformes: number
          p_conformes_peso: number
          p_medidas: number
          p_medidas_peso: number
          p_respondidas: number
          p_tipo: string
          p_total: number
        }
        Returns: number
      }
      ocorrencias_de_evento: {
        Args: {
          p_filtros?: Json
          p_fim: string
          p_inicio: string
          p_por_data_insercao?: boolean
        }
        Returns: {
          evento_id: number
          evento_nome: string
          grupo_site_nome: string
          quando: string
          site_id: number
          site_nome: string
        }[]
      }
      periodo_da_meta: {
        Args: { p_dia: string; p_inicia_em?: string; p_periodo: string }
        Returns: {
          fim: string
          inicio: string
        }[]
      }
      pode_administrar_cadastros: { Args: never; Returns: boolean }
      pode_administrar_grupos_usuarios: { Args: never; Returns: boolean }
      pode_administrar_usuarios: { Args: never; Returns: boolean }
      pode_ver_toda_operacao: { Args: never; Returns: boolean }
      pode_ver_uso_do_portal: { Args: never; Returns: boolean }
      progresso_das_metas: {
        Args: { p_dia?: string }
        Returns: {
          feitas: number
          fim: string
          inicio: string
          meta_id: number
          periodo: string
          quantidade: number
          site_id: number
          usuario_id: string
        }[]
      }
      registrar_andamento_da_ocorrencia: {
        Args: {
          p_apoio?: string[]
          p_arquivos?: Json
          p_avisar?: string[]
          p_classificacao_id?: number
          p_emails_externos?: string[]
          p_grupo_usuario_id?: number
          p_ocorrencia_id: number
          p_responsavel_id?: string
          p_texto: string
          p_tipo: string
          p_tipo_analise_id: number
        }
        Returns: number
      }
      registrar_checklist: {
        Args: {
          p_assinatura_path: string
          p_assinaturas?: Json
          p_fotos: string[]
          p_fotos_de_pergunta?: Json
          p_modelo_id?: number
          p_motivo: string
          p_respostas?: Json
          p_tipo: string
          p_visita_id: number
        }
        Returns: number
      }
      registrar_dispositivo_push: {
        Args: { p_plataforma?: string; p_token: string }
        Returns: undefined
      }
      registrar_ocorrencia_manual: {
        Args: {
          p_classificacao_id?: number
          p_evento_id: number
          p_local?: string
          p_observacao?: string
          p_site_id: number
          p_subevento_id?: number
        }
        Returns: number
      }
      relatorio_cumprimento_de_metas: {
        Args: { p_fim: string; p_inicio: string }
        Returns: {
          cumpriu: boolean
          feitas: number
          inicio: string
          lugar: string
          meta_id: number
          periodo: string
          pessoa: string
          quantidade: number
          site_id: number
          ultimo_dia: string
          usuario_id: string
        }[]
      }
      relatorio_horas_por_usuario: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          funcionario_id: string
          total_ms: number
          visitas: number
        }[]
      }
      relatorio_inspecoes_inicio_fim: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          duracao_ms: number
          evento: string
          inicio: string
          regional: string
          site: string
          termino: string
          usuario: string
          visita_id: number
        }[]
      }
      relatorio_mapa_de_eventos: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          dia: number
          evento_id: number
          evento_nome: string
          quantidade: number
        }[]
      }
      relatorio_mapa_de_eventos_por_site: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          dia: string
          quantidade: number
          site_id: number
        }[]
      }
      relatorio_mapa_de_locais: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          dia: string
          quantidade: number
          site_id: number
        }[]
      }
      relatorio_ranking_de_inspecoes: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          funcionario_id: string
          nome: string
          quantidade: number
        }[]
      }
      relatorio_registro_de_eventos: {
        Args: {
          p_filtros?: Json
          p_fim: string
          p_inicio: string
          p_por_data_insercao?: boolean
        }
        Returns: {
          evento_id: number
          evento_nome: string
          grupo_site_nome: string
          quantidade: number
          site_id: number
          site_nome: string
        }[]
      }
      relatorio_registro_de_rondas: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          dia: number
          duracoes_ms: number[]
          site_id: number
          site_nome: string
        }[]
      }
      relatorio_telas_do_portal: {
        Args: { p_cargo?: string; p_fim: string; p_inicio: string }
        Returns: {
          aberturas: number
          pessoas: number
          rota: string
        }[]
      }
      relatorio_uso_do_app: {
        Args: { p_cargo?: string; p_fim: string; p_inicio: string }
        Returns: {
          aberturas: number
          cargo: string
          dias_com_acesso: number
          nome: string
          perfil_id: string
          sistema: string
          ultimo_acesso: string
          versao: string
          visitas: number
        }[]
      }
      relatorio_uso_do_portal: {
        Args: { p_cargo?: string; p_fim: string; p_inicio: string }
        Returns: {
          cargo: string
          dias_com_acesso: number
          logins: number
          nome: string
          perfil_id: string
          telas: number
          ultimo_acesso: string
        }[]
      }
      relatorio_visitas_de_supervisao: {
        Args: { p_fim: string; p_inicio: string; p_site: number }
        Returns: {
          data_hora: string
          funcionario: string
          latitude: number
          local: string
          longitude: number
          motivo_visita: string
          observacao: string
          tem_localizacao: boolean
          visita_id: number
        }[]
      }
      reservar_emails_de_checklist: {
        Args: { p_limite?: number; p_somente?: string[] }
        Returns: {
          checklist_id: number
          destinatario: string
          id: number
        }[]
      }
      reservar_emails_de_meta: {
        Args: { p_limite?: number; p_somente?: string[] }
        Returns: {
          assunto: string
          corpo: string
          destinatario: string
          id: number
          tipo: string
        }[]
      }
      reservar_emails_de_ocorrencia: {
        Args: { p_limite?: number; p_somente?: string[] }
        Returns: {
          andamento_id: number
          destinatario: string
          id: number
          motivo: string
          ocorrencia_id: number
        }[]
      }
      salvar_agenda: {
        Args: {
          p_ativo: boolean
          p_data_final: string
          p_data_inicial: string
          p_grupo_usuario_id: number
          p_id: number
          p_modelo_id: number
          p_nome: string
          p_recorrencia: string
          p_responsavel_id: string
          p_sites: number[]
          p_tolerancia_dias: number
        }
        Returns: number
      }
      salvar_atalhos_fixados: { Args: { p_atalhos: Json }; Returns: undefined }
      salvar_clientes_atendidos: {
        Args: { p_grupos: number[]; p_usuario_id: string }
        Returns: undefined
      }
      salvar_evento: {
        Args: {
          p_ativo: boolean
          p_bloqueio_repeticao_minutos: number
          p_descricao: string
          p_emails?: string[]
          p_extras?: Json
          p_id: number
          p_nome: string
          p_sites?: number[]
          p_superior_id: number
          p_tempo_atendimento_minutos: number
        }
        Returns: number
      }
      salvar_meta_de_visita: {
        Args: {
          p_inicia_em: string
          p_periodo: string
          p_quantidade: number
          p_site_id: number
          p_usuario_id: string
        }
        Returns: string
      }
      sincronizar_grupos_do_modelo: {
        Args: { p_grupos: number[]; p_modelo_id: number }
        Returns: undefined
      }
      sincronizar_membros_grupo_usuarios: {
        Args: { p_grupo_id: number; p_membros: string[] }
        Returns: undefined
      }
      sincronizar_responsaveis_do_modelo: {
        Args: {
          p_grupos_usuarios: number[]
          p_modelo_id: number
          p_usuarios: string[]
        }
        Returns: undefined
      }
      uso_das_minhas_telas: {
        Args: { p_ate: string; p_desde: string }
        Returns: {
          rota: string
          vezes: number
        }[]
      }
      usuarios_visiveis: {
        Args: never
        Returns: {
          ativo: boolean
          cargo: string
          id: string
          nome_completo: string
        }[]
      }
      visitas_do_periodo: {
        Args: { p_filtros?: Json; p_fim: string; p_inicio: string }
        Returns: {
          evento_id: number
          funcionario_id: string
          inicio: string
          motivo_visita_id: number
          observacao: string
          primeira_leitura: string
          site_id: number
          tem_localizacao: boolean
          termino: string
          visita_id: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

