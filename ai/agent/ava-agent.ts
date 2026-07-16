import { buildAvaSystemPrompt } from "../prompts/ava-system";
import { ContextKnowledgeService } from "../knowledge/knowledge-service";
import { KnowledgeRetriever } from "../knowledge/knowledge-retriever";
import { createDefaultToolRegistry } from "../tools/tool-registry";
import { ToolRunner } from "../tools/tool-runner";
import { AvaToolPlanner } from "../tools/tool-planner";
import type { MemoryManager } from "../memory/memory-manager";
import type { AICompletionResponse, AIStreamEvent, AvaAgentResponse, AvaContext } from "../types";
import type { AIProvider } from "../providers/ai-provider";

export class AvaAgent {
  constructor(private readonly provider: AIProvider, private readonly memory?: MemoryManager, private readonly knowledgeRetriever: KnowledgeRetriever = new KnowledgeRetriever(new ContextKnowledgeService()), private readonly toolRunner: ToolRunner = new ToolRunner(createDefaultToolRegistry()), private readonly toolPlanner: AvaToolPlanner = new AvaToolPlanner()) {}

  async respond(context: AvaContext): Promise<AvaAgentResponse> {
    const question = [...context.messages].reverse().find(message => message.role === "user")?.content ?? "";
    const knowledge = await this.knowledgeRetriever.retrieve(question, context.business);
    const decision = this.toolPlanner.decide(question, context);
    const tool = decision ? await this.toolRunner.run(decision.call, { organizationId: context.business.organizationId, conversationId: context.conversationId, customerId: context.customer.id, actor: "ava", grantedPermissions: ["lead:create", "customer:update", "appointment:create", "note:create", "conversation:handoff"], approved: false }) : undefined;
    const systemPrompt = buildAvaSystemPrompt(context, knowledge, tool);
    const completion = await this.provider.sendMessage({ messages: [{ role: "system", content: systemPrompt }, ...context.messages], metadata: { conversationId: context.conversationId, organizationId: context.business.organizationId, customerId: context.customer.id } });
    await this.memory?.append("conversation", context.conversationId, completion.message);
    return { text: completion.message.content, completion, context: { conversationId: context.conversationId, customer: context.customer, business: context.business }, systemPrompt, knowledge, tool };
  }

  async streamRespond(context: AvaContext, onEvent?: (event: AIStreamEvent) => void): Promise<AvaAgentResponse> {
    const question = [...context.messages].reverse().find(message => message.role === "user")?.content ?? "";
    const knowledge = await this.knowledgeRetriever.retrieve(question, context.business);
    const decision = this.toolPlanner.decide(question, context);
    const tool = decision ? await this.toolRunner.run(decision.call, { organizationId: context.business.organizationId, conversationId: context.conversationId, customerId: context.customer.id, actor: "ava", grantedPermissions: ["lead:create", "customer:update", "appointment:create", "note:create", "conversation:handoff"], approved: false }) : undefined;
    const systemPrompt = buildAvaSystemPrompt(context, knowledge, tool);
    let completion: AICompletionResponse | undefined;
    for await (const event of this.provider.streamMessage({ messages: [{ role: "system", content: systemPrompt }, ...context.messages], metadata: { conversationId: context.conversationId, organizationId: context.business.organizationId, customerId: context.customer.id } })) { onEvent?.(event); if (event.type === "complete") completion = event.response; }
    if (!completion) throw new Error("Ava did not return a completed streamed response.");
    await this.memory?.append("conversation", context.conversationId, completion.message);
    return { text: completion.message.content, completion, context: { conversationId: context.conversationId, customer: context.customer, business: context.business }, systemPrompt, knowledge, tool };
  }
}
