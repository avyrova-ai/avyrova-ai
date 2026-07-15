// Regenerate after applying migrations:
// npx supabase gen types typescript --local > types/database.ts
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
type Table<Row, Insert = Partial<Row>, Update = Partial<Insert>> = { Row: Row; Insert: Insert; Update: Update; Relationships: [] };
type Tenant = { id: string; organization_id: string; created_at: string };
type Timestamped = { created_at: string; updated_at: string };

export interface Database {
  public: {
    Tables: {
      profiles: Table<{ id:string;full_name:string;avatar_url:string|null;phone:string|null;created_at:string;updated_at:string }>;
      organizations: Table<{ id:string;name:string;slug:string;industry:string;timezone:string;currency:string;country:string;logo_url:string|null;created_by:string;created_at:string;updated_at:string }>;
      organization_members: Table<{ id:string;organization_id:string;user_id:string;role:Database["public"]["Enums"]["organization_role"];status:Database["public"]["Enums"]["member_status"];joined_at:string }>;
      organization_settings: Table<{ organization_id:string;ai_name:string;ai_enabled:boolean;tone:string;greeting_message:string;response_length:string;business_hours:Json;after_hours_behavior:string;human_handoff_rules:string;emergency_keywords:string[];notification_preferences:Json;updated_at:string }>;
      subscriptions: Table<{ organization_id:string;plan:Database["public"]["Enums"]["subscription_plan"];status:Database["public"]["Enums"]["subscription_status"];billing_cycle_start:string;billing_cycle_end:string;conversation_limit:number;extra_conversation_credits:number;automatic_overage_enabled:boolean;created_at:string;updated_at:string }>;
      usage_cycles: Table<Tenant & { starts_at:string;ends_at:string;included_conversations:number;used_conversations:number;extra_credits_used:number;status:"active"|"closed" }>;
      usage_events: Table<Tenant & { conversation_id:string|null;event_type:string;quantity:number;idempotency_key:string;metadata:Json }>;
      customers: Table<Tenant & Timestamped & { full_name:string;email:string|null;phone:string|null;location:string|null;preferred_channel:string|null;tags:string[];status:string;lifetime_value:number;last_contact_at:string|null }>;
      leads: Table<Tenant & Timestamped & { customer_id:string;service_id:string|null;source:string;status:"new"|"qualified"|"contacted"|"converted"|"lost";estimated_value:number;assigned_to:string|null;notes:string|null }>;
      conversations: Table<Tenant & Timestamped & { customer_id:string;channel:string;status:"open"|"resolved";assigned_to:string|null;ai_handling_enabled:boolean;unread_count:number;last_message_at:string;resolved_at:string|null }>;
      messages: Table<Tenant & { conversation_id:string;sender_type:"customer"|"ai"|"human"|"system";sender_user_id:string|null;body:string;message_type:string;external_message_id:string|null;delivery_status:string;metadata:Json }>;
      appointments: Table<Tenant & Timestamped & { customer_id:string;service_id:string;assigned_to:string|null;starts_at:string;ends_at:string;status:"pending"|"confirmed"|"completed"|"cancelled";location:string|null;notes:string|null }>;
      services: Table<Tenant & Timestamped & { name:string;category:string;description:string;starting_price:number;duration_minutes:number;active:boolean;booking_enabled:boolean }>;
      knowledge_base_entries: Table<Tenant & Timestamped & { category:string;title:string;content:string;active:boolean;sort_order:number }>;
      faqs: Table<Tenant & Timestamped & { question:string;answer:string;active:boolean;sort_order:number }>;
      integrations: Table<Tenant & Timestamped & { provider:string;status:"disconnected"|"connected"|"error";configuration:Json;last_synced_at:string|null }>;
      notifications: Table<Tenant & { user_id:string|null;type:string;title:string;body:string;read_at:string|null;metadata:Json }>;
      internal_notes: Table<Tenant & Timestamped & { customer_id:string|null;conversation_id:string|null;lead_id:string|null;author_id:string;body:string }>;
      team_invitations: Table<Tenant & Timestamped & { email:string;role:Database["public"]["Enums"]["organization_role"];status:string;token_hash:string;invited_by:string;expires_at:string;accepted_at:string|null }>;
      audit_logs: Table<Tenant & { actor_user_id:string|null;action:string;entity_type:string;entity_id:string|null;old_values:Json|null;new_values:Json|null;metadata:Json }>;
    };
    Views: Record<never, never>;
    Functions: {
      create_workspace: { Args:{p_name:string;p_slug:string;p_industry?:string;p_timezone?:string};Returns:string };
      consume_ai_conversation_allowance: { Args:{p_organization_id:string;p_conversation_id:string;p_idempotency_key:string};Returns:Array<{allowed:boolean;used:number;limit:number;remaining:number;percentage:number;warning_level:string}> };
      create_notification: { Args:{p_organization_id:string;p_user_id:string|null;p_type:string;p_title:string;p_body:string;p_metadata?:Json};Returns:string };
      accept_team_invitation: { Args:{p_token:string};Returns:string };
      ai_conversation_session_counted: { Args:{p_organization_id:string;p_conversation_id:string};Returns:boolean };
      write_audit_log: { Args:{p_organization_id:string;p_action:string;p_entity_type:string;p_entity_id?:string|null;p_old_values?:Json|null;p_new_values?:Json|null;p_metadata?:Json};Returns:string };
      get_organization_analytics: { Args:{p_organization_id:string;p_start:string;p_end:string};Returns:Json };
    };
    Enums: {
      organization_role:"owner"|"admin"|"manager"|"agent"|"viewer";
      member_status:"active"|"invited"|"suspended";
      subscription_plan:"starter"|"growth"|"pro"|"enterprise";
      subscription_status:"trialing"|"active"|"past_due"|"cancelled";
    };
    CompositeTypes: Record<never, never>;
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
