type AuthLikeError = {
  message?: string;
  code?: string;
  status?: number;
} | null | undefined;

/**
 * Traduz erros do Supabase Auth para mensagens compreensíveis em português,
 * sem expor detalhes internos.
 */
export function mapAuthError(error: AuthLikeError): string {
  const code = error?.code ?? "";
  const message = (error?.message ?? "").toLowerCase();

  if (code === "over_request_rate_limit" || error?.status === 429) {
    return "Demasiados pedidos. Aguarda alguns minutos e tenta novamente.";
  }
  if (code === "over_email_send_rate_limit" || message.includes("email rate limit")) {
    return "Foram enviados demasiados emails. Aguarda alguns minutos antes de pedir outro.";
  }
  if (code === "user_banned" || message.includes("banned")) {
    return "Esta conta está suspensa. Se achas que é um engano, contacta o suporte da AULORA.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "O teu email ainda não foi confirmado.";
  }
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Email ou palavra-passe incorretos.";
  }
  if (code === "weak_password" || message.includes("password should")) {
    return "A palavra-passe é demasiado fraca. Escolhe outra mais segura.";
  }
  if (code === "same_password" || message.includes("different from the old password")) {
    return "A nova palavra-passe tem de ser diferente da anterior.";
  }
  if (code === "otp_expired" || message.includes("expired")) {
    return "O código ou link expirou. Pede um novo.";
  }
  if (code === "otp_disabled" || message.includes("token has expired or is invalid")) {
    return "O código é inválido ou expirou. Pede um novo.";
  }
  if (code === "user_already_exists" || message.includes("already registered")) {
    return "Não foi possível criar a conta com estes dados. Se já tens conta, entra ou recupera a palavra-passe.";
  }
  if (code === "signup_disabled") {
    return "O registo de novas contas está temporariamente indisponível.";
  }
  if (code === "reauthentication_needed" || code === "reauth_nonce_missing") {
    return "Por segurança, termina a sessão e volta a entrar antes de alterar a palavra-passe.";
  }
  if (code === "session_not_found" || code === "refresh_token_not_found") {
    return "A tua sessão terminou. Entra novamente.";
  }
  if (message.includes("fetch") || message.includes("network")) {
    return "Sem ligação ao servidor. Verifica a tua internet e tenta novamente.";
  }

  return "Ocorreu um erro inesperado. Tenta novamente.";
}

/** Mensagens para o parâmetro ?error= devolvido pelo callback. */
export const CALLBACK_ERRORS: Record<string, string> = {
  auth_callback_failed:
    "Não foi possível validar o link. Pode ter expirado ou já ter sido usado.",
  invalid_link: "O link de autenticação é inválido ou está incompleto.",
  link_expired: "O link expirou. Pede um novo.",
};
