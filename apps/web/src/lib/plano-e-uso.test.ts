import { describe, expect, it } from "vitest";
import {
  contaNoLimite,
  formatarGb,
  lerUsoDoPlano,
  nivelDeUso,
  piorNivel,
  porcentagemDaBarra,
  recusaPorLimiteDeUsuarios,
  type UsoDoPlano,
} from "./plano-e-uso";

const GB = 1024 * 1024 * 1024;

const uso = (mudancas: Partial<UsoDoPlano> = {}): UsoDoPlano => ({
  planoId: "profissional",
  planoNome: "Profissional",
  situacao: "ATIVA",
  renovaEm: "2027-01-01",
  usuariosExtras: 0,
  armazenamentoExtraGb: 0,
  usuariosAtivos: 5,
  limiteDeUsuarios: 10,
  vistoriasNoMes: 100,
  limiteDeVistorias: 1200,
  armazenamentoBytes: 2 * GB,
  limiteDeArmazenamentoBytes: 30 * GB,
  ilimitado: false,
  ...mudancas,
});

describe("nivelDeUso", () => {
  it("normal abaixo de 80%, alerta de 80% a 99%, limite em 100% ou mais", () => {
    expect(nivelDeUso(7, 10)).toBe("normal");
    expect(nivelDeUso(8, 10)).toBe("alerta");
    expect(nivelDeUso(9, 10)).toBe("alerta");
    expect(nivelDeUso(10, 10)).toBe("limite");
    expect(nivelDeUso(12, 10)).toBe("limite");
  });

  it("limite zero conta como cheio", () => {
    expect(nivelDeUso(0, 0)).toBe("limite");
  });
});

describe("porcentagemDaBarra", () => {
  it("arredonda e não passa de 100", () => {
    expect(porcentagemDaBarra(1, 3)).toBe(33);
    expect(porcentagemDaBarra(15, 10)).toBe(100);
  });
});

describe("formatarGb", () => {
  it("usa vírgula e poucas casas, sem travessão", () => {
    expect(formatarGb(1.5 * GB)).toBe("1,5 GB");
    expect(formatarGb(100 * GB)).toBe("100 GB");
    expect(formatarGb(0)).toBe("0 GB");
    expect(formatarGb(0.02 * GB)).toBe("0,02 GB");
  });
});

describe("piorNivel", () => {
  it("o pior dos três usos decide", () => {
    expect(piorNivel(uso())).toBe("normal");
    expect(piorNivel(uso({ vistoriasNoMes: 1000 }))).toBe("alerta");
    expect(piorNivel(uso({ vistoriasNoMes: 1000, armazenamentoBytes: 30 * GB }))).toBe("limite");
  });
});

describe("plano Ilimitado", () => {
  it("nunca alerta nem bloqueia, mesmo passando dos números", () => {
    const dono = uso({ ilimitado: true, usuariosAtivos: 99, vistoriasNoMes: 99999, armazenamentoBytes: 999 * GB });
    expect(piorNivel(dono)).toBe("normal");
    expect(recusaPorLimiteDeUsuarios(dono, 10)).toBeNull();
  });
});

describe("contaNoLimite", () => {
  it("conta ativa de quem usa o app conta; CLIENTE e inativa, não", () => {
    expect(contaNoLimite({ cargo: "INSPETOR", ativo: true })).toBe(true);
    expect(contaNoLimite({ cargo: "GESTOR", ativo: true })).toBe(true);
    expect(contaNoLimite({ cargo: "CLIENTE", ativo: true })).toBe(false);
    expect(contaNoLimite({ cargo: "INSPETOR", ativo: false })).toBe(false);
  });
});

describe("recusaPorLimiteDeUsuarios", () => {
  it("cabe: sem recusa", () => {
    expect(recusaPorLimiteDeUsuarios(uso({ usuariosAtivos: 9 }), 1)).toBeNull();
  });

  it("cheio: recusa com o plano e o caminho do upgrade", () => {
    const recusa = recusaPorLimiteDeUsuarios(uso({ usuariosAtivos: 10 }), 1);
    expect(recusa).toContain("Profissional");
    expect(recusa).toContain("não há vaga");
    expect(recusa).toContain("Plano e Uso");
    expect(recusa).not.toMatch(/[—–]/);
  });

  it("importação maior que as vagas: diz quantas cabem", () => {
    expect(recusaPorLimiteDeUsuarios(uso({ usuariosAtivos: 8 }), 3)).toContain("só mais 2 contas");
  });

  it("sem o uso (leitura falhou), não bloqueia", () => {
    expect(recusaPorLimiteDeUsuarios(null, 5)).toBeNull();
  });
});

describe("lerUsoDoPlano", () => {
  it("converte a linha do banco", async () => {
    const lido = await lerUsoDoPlano({
      rpc: async () => ({
        data: [
          {
            plan_id: "empresarial",
            plan_name: "Empresarial",
            status: "ATIVA",
            current_period_end: "2027-01-01",
            extra_users: 2,
            extra_storage_gb: 50,
            active_users: 12,
            users_limit: 27,
            inspections_month: 40,
            inspections_limit: 3500,
            storage_bytes: 1000,
            storage_limit_bytes: 150 * GB,
          },
        ],
        error: null,
      }),
    });
    expect(lido).toMatchObject({ planoNome: "Empresarial", usuariosAtivos: 12, limiteDeUsuarios: 27 });
  });

  it("erro, vazio ou exceção viram null", async () => {
    expect(await lerUsoDoPlano({ rpc: async () => ({ data: null, error: { message: "x" } }) })).toBeNull();
    expect(await lerUsoDoPlano({ rpc: async () => ({ data: [], error: null }) })).toBeNull();
    expect(
      await lerUsoDoPlano({
        rpc: () => {
          throw new Error("sem rede");
        },
      }),
    ).toBeNull();
  });
});
