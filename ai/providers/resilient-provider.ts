import type { AICompletionRequest, AICompletionResponse, AIStreamEvent, AIUsage } from "../types";
import type { AIProvider } from "./ai-provider";
import { AIProviderError, ProviderTimeout, ProviderUnavailable } from "./provider-errors";

export interface ProviderReliabilityOptions {
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

interface ReliabilityMetadata { attempts: number; latencyMs: number; fallbackUsed: boolean; providerErrors: Array<{ provider: string; code: string }> }

/** Adds bounded retries, timeout handling, and optional provider failover without changing the provider contract. */
export class ResilientAIProvider implements AIProvider {
  readonly id: string;
  readonly model;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;

  constructor(private readonly primary: AIProvider, private readonly fallback?: AIProvider, options: ProviderReliabilityOptions = {}) {
    this.id = primary.id;
    this.model = primary.model;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 1;
    this.retryDelayMs = options.retryDelayMs ?? 150;
  }

  async sendMessage(request: AICompletionRequest): Promise<AICompletionResponse> {
    const { value, metadata } = await this.execute((provider, signal) => provider.sendMessage({ ...request, signal }));
    return addReliability(value, metadata);
  }

  async *streamMessage(request: AICompletionRequest): AsyncIterable<AIStreamEvent> {
    const { value: events, metadata } = await this.execute(async (provider, signal) => {
      const buffered: AIStreamEvent[] = [];
      for await (const event of provider.streamMessage({ ...request, signal })) buffered.push(event);
      if (!buffered.some(event => event.type === "complete")) throw new ProviderUnavailable(provider.id, "The provider stream ended without a completion event.");
      return buffered;
    });
    for (const event of events) yield event.type === "complete" ? { ...event, response: addReliability(event.response, metadata) } : event;
  }

  async getUsage(): Promise<AIUsage> {
    const primary = await this.primary.getUsage();
    const fallback = this.fallback ? await this.fallback.getUsage() : { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    return { inputTokens: primary.inputTokens + fallback.inputTokens, outputTokens: primary.outputTokens + fallback.outputTokens, totalTokens: primary.totalTokens + fallback.totalTokens };
  }

  private async execute<T>(operation: (provider: AIProvider, signal: AbortSignal) => Promise<T>): Promise<{ value: T; metadata: ReliabilityMetadata }> {
    const startedAt = Date.now(), errors: ReliabilityMetadata["providerErrors"] = [];
    const providers = this.fallback && this.fallback.id !== this.primary.id ? [this.primary, this.fallback] : [this.primary];
    let attempts = 0, lastError: unknown;
    for (const provider of providers) {
      for (let retry = 0; retry <= this.maxRetries; retry++) {
        attempts++;
        const controller = new AbortController();
        try {
          const value = await withTimeout(operation(provider, controller.signal), this.timeoutMs, provider.id, controller);
          return { value, metadata: { attempts, latencyMs: Date.now() - startedAt, fallbackUsed: provider !== this.primary, providerErrors: errors } };
        } catch (error) {
          const providerError = normalizeProviderError(provider.id, error);
          lastError = providerError;
          errors.push({ provider: provider.id, code: providerError.code });
          if (!providerError.retryable || retry === this.maxRetries) break;
          await delay(this.retryDelayMs * (retry + 1));
        }
      }
    }
    if (lastError instanceof AIProviderError) lastError.attempts = attempts;
    throw lastError ?? new ProviderUnavailable(this.primary.id);
  }
}

const normalizeProviderError = (provider: string, error: unknown) => error instanceof AIProviderError ? error : new ProviderUnavailable(provider, error);
const addReliability = (response: AICompletionResponse, reliability: ReliabilityMetadata): AICompletionResponse => ({ ...response, metadata: { ...response.metadata, reliability } });
const delay = (milliseconds: number) => milliseconds > 0 ? new Promise<void>(resolve => setTimeout(resolve, milliseconds)) : Promise.resolve();
const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, provider: string, controller: AbortController): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new ProviderTimeout(provider)); }, timeoutMs); })]); }
  finally { if (timer) clearTimeout(timer); }
};
