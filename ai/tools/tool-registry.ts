import { z } from "zod";
import type { AvaTool, ToolExecutionResult } from "./tool-types";

export class ToolRegistry {
  private readonly tools = new Map<string, AvaTool>();

  register(tool: AvaTool): this {
    if (this.tools.has(tool.name)) throw new Error(`A tool named ${tool.name} is already registered.`);
    this.tools.set(tool.name, tool);
    return this;
  }

  get(name: string): AvaTool | undefined { return this.tools.get(name); }
  list(): AvaTool[] { return [...this.tools.values()]; }
}

const mockExecute = (toolName: string) => async (): Promise<ToolExecutionResult> => ({ toolName, status: "completed", actionId: crypto.randomUUID(), message: `${toolName} was recorded in the Phase 7D mock action log.` });

export const createDefaultToolRegistry = () => new ToolRegistry()
  .register({ name: "create_lead", description: "Create a lead from a qualified customer request.", inputSchema: z.object({ customerId: z.string().uuid(), source: z.string().min(1), notes: z.string().max(1000).optional() }), allowedActions: ["create"], requiredPermissions: ["lead:create"], approvalRequirement: "never", execute: mockExecute("create_lead") })
  .register({ name: "update_customer", description: "Update a customer's non-sensitive contact details.", inputSchema: z.object({ customerId: z.string().uuid(), fullName: z.string().min(1).optional(), phone: z.string().min(3).optional(), location: z.string().min(2).optional() }).refine(input => Object.keys(input).length > 1, "Provide at least one customer field to update."), allowedActions: ["update"], requiredPermissions: ["customer:update"], approvalRequirement: "confirmation", execute: mockExecute("update_customer") })
  .register({ name: "create_appointment", description: "Request an appointment for a customer after they confirm the details.", inputSchema: z.object({ customerId: z.string().uuid(), service: z.string().min(2), requestedTime: z.string().min(2).optional() }), allowedActions: ["create"], requiredPermissions: ["appointment:create"], approvalRequirement: "confirmation", execute: mockExecute("create_appointment") })
  .register({ name: "add_internal_note", description: "Add an internal team note for the current customer conversation.", inputSchema: z.object({ customerId: z.string().uuid(), body: z.string().min(2).max(2000) }), allowedActions: ["create"], requiredPermissions: ["note:create"], approvalRequirement: "confirmation", execute: mockExecute("add_internal_note") })
  .register({ name: "request_human_handoff", description: "Request that a human teammate takes over the conversation.", inputSchema: z.object({ customerId: z.string().uuid(), reason: z.string().min(2).max(500) }), allowedActions: ["handoff"], requiredPermissions: ["conversation:handoff"], approvalRequirement: "never", execute: mockExecute("request_human_handoff") });
