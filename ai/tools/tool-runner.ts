import type { ToolRegistry } from "./tool-registry";
import type { ToolAuditEntry, ToolAuditSink, ToolCall, ToolExecutionContext, ToolExecutionResult } from "./tool-types";

export class ToolRunner {
  private readonly auditEntries: ToolAuditEntry[] = [];

  constructor(private readonly registry: ToolRegistry, private readonly auditSink?: ToolAuditSink) {}

  async run(call: ToolCall, context: ToolExecutionContext): Promise<ToolExecutionResult> {
    const tool = this.registry.get(call.name);
    if (!tool) return this.record(call.name, context, { toolName: call.name, status: "rejected", message: "This action is not available." }, call.input);
    const parsed = tool.inputSchema.safeParse(call.input);
    if (!parsed.success) return this.record(tool.name, context, { toolName: tool.name, status: "rejected", message: "The requested action is missing valid details." }, call.input);
    if (!tool.requiredPermissions.every(permission => context.grantedPermissions.includes(permission))) return this.record(tool.name, context, { toolName: tool.name, status: "rejected", message: "Ava does not have permission to perform this action." }, parsed.data);
    if (tool.approvalRequirement === "confirmation" && !context.approved) return this.record(tool.name, context, { toolName: tool.name, status: "pending_confirmation", message: "Please confirm the details before Ava completes this action." }, parsed.data);
    try { return this.record(tool.name, context, await tool.execute(parsed.data, context), parsed.data); }
    catch { return this.record(tool.name, context, { toolName: tool.name, status: "failed", message: "I wasn't able to complete that action. A team member can help with the next step." }, parsed.data); }
  }

  getAuditLog(): readonly ToolAuditEntry[] { return this.auditEntries; }

  private async record(toolName: string, context: ToolExecutionContext, result: ToolExecutionResult, input: unknown = undefined): Promise<ToolExecutionResult> {
    const entry={ id: crypto.randomUUID(), toolName, organizationId: context.organizationId, conversationId: context.conversationId, status: result.status, input, result: { message: result.message, recordId: result.recordId }, createdAt: new Date().toISOString() } satisfies ToolAuditEntry;
    this.auditEntries.push(entry); await this.auditSink?.(entry);
    return result;
  }
}
