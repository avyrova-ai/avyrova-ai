export type AIProviderErrorCode = "provider_unavailable" | "authentication_failed" | "rate_limited" | "timeout";

export class AIProviderError extends Error {
  attempts = 1;
  constructor(
    message: string,
    public readonly code: AIProviderErrorCode,
    public readonly provider: string,
    public readonly retryable: boolean,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AIProviderError";
  }
}

export class ProviderUnavailable extends AIProviderError {
  constructor(provider: string, cause?: unknown) {
    super("The AI provider is temporarily unavailable. Please try again shortly.", "provider_unavailable", provider, true, cause);
    this.name = "ProviderUnavailable";
  }
}

export class AuthenticationFailed extends AIProviderError {
  constructor(provider: string, cause?: unknown) {
    super("The AI provider could not authenticate this request.", "authentication_failed", provider, false, cause);
    this.name = "AuthenticationFailed";
  }
}

export class RateLimited extends AIProviderError {
  constructor(provider: string, cause?: unknown) {
    super("The AI provider is busy. Please try again shortly.", "rate_limited", provider, true, cause);
    this.name = "RateLimited";
  }
}

export class ProviderTimeout extends AIProviderError {
  constructor(provider: string, cause?: unknown) {
    super("The AI provider did not respond in time.", "timeout", provider, true, cause);
    this.name = "ProviderTimeout";
  }
}

export const toProviderError = (provider: string, responseOrCause: Response | unknown): AIProviderError => {
  if (responseOrCause instanceof Response) {
    if (responseOrCause.status === 401 || responseOrCause.status === 403) return new AuthenticationFailed(provider, responseOrCause.status);
    if (responseOrCause.status === 429) return new RateLimited(provider, responseOrCause.status);
  }
  return new ProviderUnavailable(provider, responseOrCause);
};
