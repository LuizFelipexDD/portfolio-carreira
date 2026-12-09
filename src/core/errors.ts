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
