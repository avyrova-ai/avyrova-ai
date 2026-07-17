import { z } from "zod";

export type ToolAction = "create" | "update" | "read" | "handoff";
export type ToolPermission = "lead:create" | "lead:update" | "customer:update" | "appointment:read" | "appointment:create" | "note:create" | "conversation:handoff" | "knowledge:read";
export type ToolApprovalRequirement = "never" | "confirmation";

export interface ToolExecutionContext {
  organizationId: string;
  conversationId: string;
  customerId: string;
  actor: "ava";
  grantedPermissions: ToolPermission[];
  approved: boolean;
}

export interface AvaTool<TInput extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  inputSchema: TInput;
  allowedActions: ToolAction[];
  requiredPermissions: ToolPermission[];
  approvalRequirement: ToolApprovalRequirement;
  execute(input: z.infer<TInput>, context: ToolExecutionContext): Promise<ToolExecutionResult>;
}

export interface ToolCall {
  name: string;
  input: unknown;
}

export interface ToolExecutionResult {
  toolName: string;
  status: "completed" | "pending_confirmation" | "rejected" | "failed";
  message: string;
  actionId?: string;
  recordId?: string;
  data?: Record<string, unknown>;
}

export interface ToolAuditEntry {
  id: string;
  toolName: string;
  organizationId: string;
  conversationId: string;
  status: ToolExecutionResult["status"];
  input: unknown;
  result: Pick<ToolExecutionResult, "message" | "recordId">;
  createdAt: string;
}

export type ToolAuditSink = (entry: ToolAuditEntry) => Promise<void>;

export interface AvaToolDecision {
  call: ToolCall;
  reason: string;
  customerConfirmed?: boolean;
}
