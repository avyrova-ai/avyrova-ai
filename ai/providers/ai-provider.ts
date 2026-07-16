import type { AICompletionRequest, AICompletionResponse, AIModelInfo, AIStreamEvent, AIUsage } from "../types";

/** Provider boundary. Implementations must keep credentials and network calls server-side. */
export interface AIProvider {
  readonly id: string;
  readonly model: AIModelInfo;
  sendMessage(request: AICompletionRequest): Promise<AICompletionResponse>;
  streamMessage(request: AICompletionRequest): AsyncIterable<AIStreamEvent>;
  getUsage(): Promise<AIUsage>;
}
