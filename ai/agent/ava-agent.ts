import { buildAvaSystemPrompt } from "../prompts/ava-system";
import { ContextKnowledgeService } from "../knowledge/knowledge-service";
import { KnowledgeRetriever } from "../knowledge/knowledge-retriever";
import { createDefaultToolRegistry } from "../tools/tool-registry";
import { ToolRunner } from "../tools/tool-runner";
import { AvaDecisionEngine, type AvaDecision } from "./ava-decision";
import type { ToolExecutionResult, ToolPermission } from "../tools/tool-types";
import type { MemoryManager } from "../memory/memory-manager";
import type { AICompletionResponse, AIStreamEvent, AvaAgentResponse, AvaContext } from "../types";
import type { AIProvider } from "../providers/ai-provider";
import type { KnowledgeRetrievalResult } from "../knowledge/knowledge-types";

const AVA_PERMISSIONS: ToolPermission[] = ["lead:create", "lead:update", "customer:update", "appointment:read", "appointment:create", "note:create", "conversation:handoff", "knowledge:read"];

interface PreparedTurn {
  knowledge: KnowledgeRetrievalResult;
  decision: AvaDecision;
  tool?: ToolExecutionResult;
  systemPrompt: string;
}

export class AvaAgent {
  private readonly decisionEngine: AvaDecisionEngine;

  constructor(private readonly provider: AIProvider, private readonly memory?: MemoryManager, private readonly knowledgeRetriever: KnowledgeRetriever = new KnowledgeRetriever(new ContextKnowledgeService()), private readonly toolRunner: ToolRunner = new ToolRunner(createDefaultToolRegistry()), decisionEngine?: AvaDecisionEngine) {
    this.decisionEngine = decisionEngine ?? new AvaDecisionEngine(provider);
  }

  /**
   * Shared turn pipeline: retrieve knowledge → model decision (intent + tool selection)
   * → validated tool execution → system prompt for response generation.
   */
  private async prepare(context: AvaContext): Promise<PreparedTurn> {
    const question = [...context.messages].reverse().find(message => message.role === "user")?.content ?? "";
    const knowledge = await this.knowledgeRetriever.retrieve(question, context.business);
    const decision = await this.decisionEngine.decide(context, this.toolRunner.registry);
    let tool: ToolExecutionResult | undefined;
    if (decision.action) {
      // customerId is always injected server-side; the model never controls record identity.
      const input = { ...decision.parameters, customerId: context.customer.id };
      const approved = decision.customerConfirmed && context.pendingToolName === decision.action
        || decision.customerConfirmed && decision.action === "create_appointment" && typeof decision.parameters.selectedSlot === "string" && Boolean(context.pendingBooking?.slots.some(slot => slot.startsAt === decision.parameters.selectedSlot));
      tool = await this.toolRunner.run({ name: decision.action, input }, { organizationId: context.business.organizationId, conversationId: context.conversationId, customerId: context.customer.id, actor: "ava", grantedPermissions: AVA_PERMISSIONS, approved });
    }
    return { knowledge, decision, tool, systemPrompt: buildAvaSystemPrompt(context, knowledge, tool, decision) };
  }

  private finish(context: AvaContext, prepared: PreparedTurn, completion: AICompletionResponse): AvaAgentResponse {
    return { text: completion.message.content, completion, context: { conversationId: context.conversationId, customer: context.customer, business: context.business }, systemPrompt: prepared.systemPrompt, knowledge: prepared.knowledge, tool: prepared.tool, decision: prepared.decision };
  }

  async respond(context: AvaContext): Promise<AvaAgentResponse> {
    const prepared = await this.prepare(context);
    const completion = await this.provider.sendMessage({ messages: [{ role: "system", content: prepared.systemPrompt }, ...context.messages], metadata: { conversationId: context.conversationId, organizationId: context.business.organizationId, customerId: context.customer.id } });
    await this.memory?.append("conversation", context.conversationId, completion.message);
    return this.finish(context, prepared, completion);
  }

  async streamRespond(context: AvaContext, onEvent?: (event: AIStreamEvent) => void): Promise<AvaAgentResponse> {
    const prepared = await this.prepare(context);
    let completion: AICompletionResponse | undefined;
    for await (const event of this.provider.streamMessage({ messages: [{ role: "system", content: prepared.systemPrompt }, ...context.messages], metadata: { conversationId: context.conversationId, organizationId: context.business.organizationId, customerId: context.customer.id } })) { onEvent?.(event); if (event.type === "complete") completion = event.response; }
    if (!completion) throw new Error("Ava did not return a completed streamed response.");
    await this.memory?.append("conversation", context.conversationId, completion.message);
    return this.finish(context, prepared, completion);
  }
}
