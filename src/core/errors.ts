/** Erro de validação no formato da regra 3 do ARCHITECTURE: mensagem em português por campo. */
export class ValidationError extends Error {
  readonly code = "validation";
  readonly fields: Record<string, string>;

  constructor(fields: Record<string, string>) {
    super(Object.values(fields).join(" "));
    this.name = "ValidationError";
    this.fields = fields;
  }
}

export function isValidationError(error: unknown): error is ValidationError {
  return error instanceof ValidationError;
}

/** Banco com dados numa versão atrás da do código, aberto por quem não pode migrar (MCP e CLI, ADR 0007). */
export class SchemaBehindError extends Error {
  readonly current: number;
  readonly latest: number;

  constructor(current: number, latest: number) {
    super(
      `O banco está na versão ${current} e este programa precisa da versão ${latest}. ` +
        "Ligue o Portfólio de Carreira (o servidor) uma vez: ele faz uma cópia do banco e depois o atualiza. " +
        "Nada foi alterado.",
    );
    this.name = "SchemaBehindError";
    this.current = current;
    this.latest = latest;
  }
}

/** A cópia de antes de migrar falhou: o banco não foi tocado e o servidor não deve ligar (ADR 0007). */
export class MigrationBackupError extends Error {
  constructor(cause: unknown) {
    super(
      `Não consegui fazer a cópia do banco antes de atualizá-lo, então não atualizei nada: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
      { cause },
    );
    this.name = "MigrationBackupError";
  }
}

/** Pedido que choca com o estado atual (vira 409 na API). Ex.: restaurar a Ação cujo Objetivo está na Lixeira. */
export class ConflictError extends Error {
  readonly code = "conflict";

  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

export function isConflictError(error: unknown): error is ConflictError {
  return error instanceof ConflictError;
}
