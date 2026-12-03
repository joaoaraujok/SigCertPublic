/**
 * Erro seguro voltado ao usuário final, separando mensagens funcionais de exceções internas.
 */
export class AppUserError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AppUserError";
    this.statusCode = statusCode;
  }
}
