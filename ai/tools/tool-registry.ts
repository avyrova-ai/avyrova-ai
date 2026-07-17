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
  .register({ name: "capture_customer_identity", description: "Save identity details the customer just shared (name, phone, email, location, requested service, preferred time). Include only fields the customer actually stated.", inputSchema: z.object({ customerId: z.string().uuid(), name: z.string().min(2).optional(), email: z.string().email().optional(), phone: z.string().min(5).optional(), location: z.string().min(2).optional(), requestedService: z.string().min(2).optional(), preferredTime: z.string().min(2).optional() }).refine(input => Object.keys(input).length > 1, "Provide at least one identity field."), allowedActions: ["update"], requiredPermissions: ["customer:update"], approvalRequirement: "never", execute: mockExecute("capture_customer_identity") })
  .register({ name: "update_customer", description: "Update a customer's non-sensitive contact details.", inputSchema: z.object({ customerId: z.string().uuid(), fullName: z.string().min(1).optional(), phone: z.string().min(3).optional(), location: z.string().min(2).optional() }).refine(input => Object.keys(input).length > 1, "Provide at least one customer field to update."), allowedActions: ["update"], requiredPermissions: ["customer:update"], approvalRequirement: "confirmation", execute: mockExecute("update_customer") })
  .register({ name: "check_availability", description: "Find real available slots for a service and date preference.", inputSchema: z.object({ customerId: z.string().uuid(), serviceName: z.string().min(2), datePreference: z.string().min(2) }), allowedActions: ["read"], requiredPermissions: ["appointment:read"], approvalRequirement: "never", execute: mockExecute("check_availability") })
  .register({ name: "create_appointment", description: "Book an explicitly selected available slot after confirmation.", inputSchema: z.object({ customerId: z.string().uuid(), serviceName: z.string().min(2), selectedSlot: z.string().datetime() }), allowedActions: ["create"], requiredPermissions: ["appointment:create"], approvalRequirement: "confirmation", execute: mockExecute("create_appointment") })
  .register({ name: "add_internal_note", description: "Add an internal team note for the current customer conversation.", inputSchema: z.object({ customerId: z.string().uuid(), body: z.string().min(2).max(2000) }), allowedActions: ["create"], requiredPermissions: ["note:create"], approvalRequirement: "confirmation", execute: mockExecute("add_internal_note") })
  .register({ name: "request_human_handoff", description: "Request that a human teammate takes over the conversation.", inputSchema: z.object({ customerId: z.string().uuid(), reason: z.string().min(2).max(500) }), allowedActions: ["handoff"], requiredPermissions: ["conversation:handoff"], approvalRequirement: "never", execute: mockExecute("request_human_handoff") })
  .register({ name: "update_lead_status", description: "Move the customer's active lead to a new pipeline stage.", inputSchema: z.object({ customerId: z.string().uuid(), status: z.enum(["contacted", "qualified", "converted", "lost"]), reason: z.string().max(500).optional() }), allowedActions: ["update"], requiredPermissions: ["lead:update"], approvalRequirement: "never", execute: mockExecute("update_lead_status") })
  .register({ name: "search_business_knowledge", description: "Search business knowledge documents for verified details.", inputSchema: z.object({ customerId: z.string().uuid(), query: z.string().min(2).max(300) }), allowedActions: ["read"], requiredPermissions: ["knowledge:read"], approvalRequirement: "never", execute: mockExecute("search_business_knowledge") });
