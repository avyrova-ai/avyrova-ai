import { OpenAIProvider } from "./openai-provider";

/** Groq exposes an OpenAI-compatible chat-completions API. */
export class GroqProvider extends OpenAIProvider {
  readonly id = "groq";

  constructor(apiKey: string, model = "llama-3.3-70b-versatile", fetcher: typeof fetch = fetch) {
    super(apiKey, model, fetcher, "https://api.groq.com/openai/v1/chat/completions", "groq");
  }
}
