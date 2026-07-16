import type { AICompletionRequest, AICompletionResponse, AIMessage, AIStreamEvent, AIUsage } from "../types";
import type { AIProvider } from "./ai-provider";
import { AIProviderError, toProviderError } from "./provider-errors";

const endpoint = "https://api.openai.com/v1/chat/completions";
const modelInfo = (id: string, provider = "openai") => ({ id, provider, displayName: `${provider === "groq" ? "Groq" : "OpenAI"} ${id}`, supportsStreaming: true });

export class OpenAIProvider implements AIProvider {
  readonly id: string = "openai";
  readonly model;
  private usage: AIUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  constructor(private readonly apiKey: string, model = "gpt-4o-mini", private readonly fetcher: typeof fetch = fetch, private readonly completionEndpoint = endpoint, provider = "openai") {
    this.model = modelInfo(model, provider);
  }

  async sendMessage(request: AICompletionRequest): Promise<AICompletionResponse> {
    const response = await this.request(request);
    const payload = await parseJson(response, this.id);
    const completion = toCompletion(this.model, payload, this.id);
    this.usage = addUsage(this.usage, completion.usage);
    return completion;
  }

  async *streamMessage(request: AICompletionRequest): AsyncIterable<AIStreamEvent> {
    const response = await this.request(request, true);
    if (!response.body) throw toProviderError(this.id, new Error("The provider did not return a response stream."));
    let content = "";
    let usage: AIUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    for await (const payload of readSse(response.body)) {
      if (payload === "[DONE]") break;
      const chunk = JSON.parse(payload) as Record<string, unknown>;
      const delta = ((chunk.choices as Array<{ delta?: { content?: string } }> | undefined)?.[0]?.delta?.content) ?? "";
      if (delta) { content += delta; yield { type: "text_delta", delta }; }
      usage = toUsage(chunk.usage) ?? usage;
    }
    if (!usage.totalTokens) usage = estimateUsage(request.messages, content);
    this.usage = addUsage(this.usage, usage);
    const completion: AICompletionResponse = { id: crypto.randomUUID(), message: { role: "assistant", content }, model: this.model, usage, finishReason: "stop", metadata: { provider: this.id, streamed: true } };
    yield { type: "usage", usage };
    yield { type: "complete", response: completion };
  }

  async getUsage(): Promise<AIUsage> { return { ...this.usage }; }

  private async request(request: AICompletionRequest, stream = false): Promise<Response> {
    try {
      const response = await this.fetcher(this.completionEndpoint, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` }, body: JSON.stringify({ model: request.model ?? this.model.id, messages: request.messages.map(toProviderMessage), temperature: request.temperature, stream, ...(stream ? { stream_options: { include_usage: true } } : {}) }), signal: request.signal });
      if (!response.ok) throw toProviderError(this.id, response);
      return response;
    } catch (error) { throw error instanceof AIProviderError ? error : toProviderError(this.id, error); }
  }
}

const toProviderMessage = (message: AIMessage) => ({ role: message.role, content: message.content, ...(message.name ? { name: message.name } : {}) });
const toUsage = (usage: unknown): AIUsage | undefined => { if (!usage || typeof usage !== "object") return undefined; const value = usage as Record<string, unknown>; const inputTokens = Number(value.prompt_tokens ?? 0), outputTokens = Number(value.completion_tokens ?? 0), totalTokens = Number(value.total_tokens ?? inputTokens + outputTokens); return { inputTokens, outputTokens, totalTokens }; };
const toCompletion = (model: ReturnType<typeof modelInfo>, payload: Record<string, unknown>, provider: string): AICompletionResponse => ({ id: String(payload.id ?? crypto.randomUUID()), message: { role: "assistant", content: String((payload.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content ?? "") }, model, usage: toUsage(payload.usage) ?? { inputTokens: 0, outputTokens: 0, totalTokens: 0 }, finishReason: "stop", metadata: { provider, model: String(payload.model ?? model.id) } });
const parseJson = async (response: Response, provider: string) => { try { return await response.json() as Record<string, unknown>; } catch (error) { throw toProviderError(provider, error); } };
const addUsage = (a: AIUsage, b: AIUsage): AIUsage => ({ inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, totalTokens: a.totalTokens + b.totalTokens });
const estimateUsage = (messages: AIMessage[], content: string): AIUsage => { const inputTokens = Math.max(1, Math.ceil(messages.map(message => message.content).join(" ").length / 4)), outputTokens = Math.max(1, Math.ceil(content.length / 4)); return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }; };
async function* readSse(stream: ReadableStream<Uint8Array>): AsyncIterable<string> { const reader = stream.getReader(), decoder = new TextDecoder(); let buffer = ""; try { while (true) { const { value, done } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true }); const events = buffer.split("\n\n"); buffer = events.pop() ?? ""; for (const event of events) { const data = event.split("\n").find(line => line.startsWith("data:"))?.slice(5).trim(); if (data) yield data; } } } finally { reader.releaseLock(); } }
