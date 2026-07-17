import type { Database } from "@/types/database";

export type AvaConversationState = "idle" | "thinking" | "typing" | "waiting_confirmation" | "handoff";
export type ConversationRow = Database["public"]["Tables"]["conversations"]["Row"];
export type CustomerRow = Database["public"]["Tables"]["customers"]["Row"];
export type MessageRow = Database["public"]["Tables"]["messages"]["Row"];

export interface ConversationContextInput { organizationId: string; conversationId: string; customerId: string; }
export interface ConversationContext extends ConversationContextInput {
  conversation: ConversationRow;
  customer: CustomerRow;
  messages: MessageRow[];
  settings: Database["public"]["Tables"]["organization_settings"]["Row"];
  knowledge: Array<{ title: string; content: string }>;
  lead?: Database["public"]["Tables"]["leads"]["Row"];
  service?: Pick<Database["public"]["Tables"]["services"]["Row"], "id" | "name">;
  timezone: string;
  business: { name:string; industry:string; description:string; location:string; phone:string|null; website:string|null };
  appointments: Database["public"]["Tables"]["appointments"]["Row"][];
  memories: Array<{ kind: string; content: string }>;
}
