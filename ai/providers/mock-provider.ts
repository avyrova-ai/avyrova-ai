import type { AICompletionRequest, AICompletionResponse, AIStreamEvent, AIUsage } from "../types";
import type { AIProvider } from "./ai-provider";

const model = { id: "ava-mock-v1", provider: "mock", displayName: "Ava Mock", supportsStreaming: true } as const;

export class MockAIProvider implements AIProvider {
  readonly id = "mock";
  readonly model = model;
  private usage: AIUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  async sendMessage(request: AICompletionRequest): Promise<AICompletionResponse> {
    const latestCustomerMessage = [...request.messages].reverse().find(message => message.role === "user")?.content.trim();
    const content = latestCustomerMessage ? `Ava demo response: I received “${latestCustomerMessage}”.` : "Ava demo response: How can I help today?";
    const inputTokens = estimateTokens(request.messages.map(message => message.content).join(" "));
    const outputTokens = estimateTokens(content);
    const usage = { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
    this.usage = addUsage(this.usage, usage);
    return { id: crypto.randomUUID(), message: { role: "assistant", content }, model, usage, finishReason: "stop", metadata: { provider: this.id, mock: true } };
  }

  async *streamMessage(request: AICompletionRequest): AsyncIterable<AIStreamEvent> {
    const response = await this.sendMessage(request);
    for (const token of response.message.content.split(/(\s+)/).filter(Boolean)) yield { type: "text_delta", delta: token };
    yield { type: "usage", usage: response.usage };
    yield { type: "complete", response };
  }

  async getUsage(): Promise<AIUsage> { return { ...this.usage }; }
}

const estimateTokens = (value: string) => Math.max(1, Math.ceil(value.length / 4));
const addUsage = (current: AIUsage, next: AIUsage): AIUsage => ({ inputTokens: current.inputTokens + next.inputTokens, outputTokens: current.outputTokens + next.outputTokens, totalTokens: current.totalTokens + next.totalTokens });
