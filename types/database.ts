export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          assigned_to: string | null
          booked_by: string
          created_at: string
          customer_id: string
          ends_at: string
          id: string
          location: string | null
          notes: string | null
          organization_id: string
          service_id: string
          source: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          booked_by?: string
          created_at?: string
          customer_id: string
          ends_at: string
          id?: string
          location?: string | null
          notes?: string | null
          organization_id: string
          service_id: string
          source?: string
          starts_at: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          booked_by?: string
          created_at?: string
          customer_id?: string
          ends_at?: string
          id?: string
          location?: string | null
          notes?: string | null
          organization_id?: string
          service_id?: string
          source?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_customer_tenant_fkey"
            columns: ["customer_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "appointments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_tenant_fkey"
            columns: ["service_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json
          new_values: Json | null
          old_values: Json | null
          organization_id: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json
          new_values?: Json | null
          old_values?: Json | null
          organization_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json
          new_values?: Json | null
          old_values?: Json | null
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          action_selected: string | null
          attempt_count: number
          conversation_id: string | null
          created_at: string
          error_code: string | null
          estimated_cost: number
          fallback_used: boolean
          id: string
          input_tokens: number
          intent: string | null
          latency_ms: number
          message_id: string | null
          model: string
          organization_id: string
          output_tokens: number
          provider: string
          status: string
          tool_called: string | null
          total_tokens: number
        }
        Insert: {
          action_selected?: string | null
          attempt_count?: number
          conversation_id?: string | null
          created_at?: string
          error_code?: string | null
          estimated_cost?: number
          fallback_used?: boolean
          id?: string
          input_tokens?: number
          intent?: string | null
          latency_ms?: number
          message_id?: string | null
          model: string
          organization_id: string
          output_tokens?: number
          provider: string
          status?: string
          tool_called?: string | null
          total_tokens?: number
        }
        Update: {
          action_selected?: string | null
          attempt_count?: number
          conversation_id?: string | null
          created_at?: string
          error_code?: string | null
          estimated_cost?: number
          fallback_used?: boolean
          id?: string
          input_tokens?: number
          intent?: string | null
          latency_ms?: number
          message_id?: string | null
          model?: string
          organization_id?: string
          output_tokens?: number
          provider?: string
          status?: string
          tool_called?: string | null
          total_tokens?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_conversation_tenant_fkey"
            columns: ["conversation_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "ai_usage_message_tenant_fkey"
            columns: ["message_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "ai_usage_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_request_rate_limits: {
        Row: {
          key_hash: string
          organization_id: string
          request_count: number
          scope: string
          window_started_at: string
        }
        Insert: {
          key_hash: string
          organization_id: string
          request_count?: number
          scope: string
          window_started_at?: string
        }
        Update: {
          key_hash?: string
          organization_id?: string
          request_count?: number
          scope?: string
          window_started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_request_rate_limits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      blocked_times: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          organization_id: string
          reason: string
          starts_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          organization_id: string
          reason?: string
          starts_at: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          organization_id?: string
          reason?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocked_times_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      business_availability: {
        Row: {
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          organization_id: string
          start_time: string
        }
        Insert: {
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          organization_id: string
          start_time: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          organization_id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_availability_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          ai_handling_enabled: boolean
          assigned_to: string | null
          channel: string
          created_at: string
          customer_id: string
          id: string
          last_message_at: string
          organization_id: string
          priority: string
          resolved_at: string | null
          status: Database["public"]["Enums"]["conversation_status"]
          unread_count: number
          updated_at: string
        }
        Insert: {
          ai_handling_enabled?: boolean
          assigned_to?: string | null
          channel: string
          created_at?: string
          customer_id: string
          id?: string
          last_message_at?: string
          organization_id: string
          priority?: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          unread_count?: number
          updated_at?: string
        }
        Update: {
          ai_handling_enabled?: boolean
          assigned_to?: string | null
          channel?: string
          created_at?: string
          customer_id?: string
          id?: string
          last_message_at?: string
          organization_id?: string
          priority?: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          unread_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_customer_tenant_fkey"
            columns: ["customer_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "conversations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          identified_at: string | null
          last_contact_at: string | null
          lifetime_value: number
          location: string | null
          normalized_email: string | null
          normalized_phone: string | null
          organization_id: string
          phone: string | null
          public_id: string
          preferred_channel: string | null
          status: string
          tags: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          identified_at?: string | null
          last_contact_at?: string | null
          lifetime_value?: number
          location?: string | null
          normalized_email?: string | null
          normalized_phone?: string | null
          organization_id: string
          phone?: string | null
          public_id?: string
          preferred_channel?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          identified_at?: string | null
          last_contact_at?: string | null
          lifetime_value?: number
          location?: string | null
          normalized_email?: string | null
          normalized_phone?: string | null
          organization_id?: string
          phone?: string | null
          public_id?: string
          preferred_channel?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_memories: {
        Row: {
          content: string
          conversation_id: string | null
          created_at: string
          customer_id: string
          id: string
          kind: string
          organization_id: string
          source: string
          updated_at: string
        }
        Insert: {
          content: string
          conversation_id?: string | null
          created_at?: string
          customer_id: string
          id?: string
          kind: string
          organization_id: string
          source?: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          kind?: string
          organization_id?: string
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_memories_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memories_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_templates: {
        Row: { components: Json; created_at: string; description: string; id: string; language_code: string; name: string; organization_id: string; purpose: string; status: string; updated_at: string }
        Insert: { components?: Json; created_at?: string; description?: string; id?: string; language_code: string; name: string; organization_id: string; purpose?: string; status?: string; updated_at?: string }
        Update: { components?: Json; created_at?: string; description?: string; id?: string; language_code?: string; name?: string; organization_id?: string; purpose?: string; status?: string; updated_at?: string }
        Relationships: [{ foreignKeyName: "whatsapp_templates_organization_id_fkey"; columns: ["organization_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] }]
      }
      business_faqs: {
        Row: { active: boolean; answer: string; category: string; created_at: string; id: string; organization_id: string; question: string; updated_at: string }
        Insert: { active?: boolean; answer: string; category?: string; created_at?: string; id?: string; organization_id: string; question: string; updated_at?: string }
        Update: { active?: boolean; answer?: string; category?: string; created_at?: string; id?: string; organization_id?: string; question?: string; updated_at?: string }
        Relationships: [{ foreignKeyName: "business_faqs_organization_id_fkey"; columns: ["organization_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] }]
      }
      business_policies: {
        Row: { active: boolean; category: string; content: string; created_at: string; id: string; organization_id: string; title: string; updated_at: string }
        Insert: { active?: boolean; category?: string; content: string; created_at?: string; id?: string; organization_id: string; title: string; updated_at?: string }
        Update: { active?: boolean; category?: string; content?: string; created_at?: string; id?: string; organization_id?: string; title?: string; updated_at?: string }
        Relationships: [{ foreignKeyName: "business_policies_organization_id_fkey"; columns: ["organization_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] }]
      }
      faqs: {
        Row: {
          active: boolean
          answer: string
          created_at: string
          id: string
          organization_id: string
          question: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          answer: string
          created_at?: string
          id?: string
          organization_id: string
          question: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          answer?: string
          created_at?: string
          id?: string
          organization_id?: string
          question?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "faqs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          configuration: Json
          created_at: string
          id: string
          last_synced_at: string | null
          organization_id: string
          provider: string
          status: Database["public"]["Enums"]["integration_status"]
          updated_at: string
        }
        Insert: {
          configuration?: Json
          created_at?: string
          id?: string
          last_synced_at?: string | null
          organization_id: string
          provider: string
          status?: Database["public"]["Enums"]["integration_status"]
          updated_at?: string
        }
        Update: {
          configuration?: Json
          created_at?: string
          id?: string
          last_synced_at?: string | null
          organization_id?: string
          provider?: string
          status?: Database["public"]["Enums"]["integration_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_notes: {
        Row: {
          author_id: string
          body: string
          conversation_id: string | null
          created_at: string
          customer_id: string | null
          id: string
          lead_id: string | null
          organization_id: string
          updated_at: string
        }
        Insert: {
          author_id: string
          body: string
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          lead_id?: string | null
          organization_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          id?: string
          lead_id?: string | null
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "internal_notes_conversation_tenant_fkey"
            columns: ["conversation_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "internal_notes_customer_tenant_fkey"
            columns: ["customer_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "internal_notes_lead_tenant_fkey"
            columns: ["lead_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "internal_notes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_base_entries: {
        Row: {
          active: boolean
          category: string
          content: string
          created_at: string
          id: string
          organization_id: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          category: string
          content: string
          created_at?: string
          id?: string
          organization_id: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          content?: string
          created_at?: string
          id?: string
          organization_id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_base_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          document_id: string
          id: string
          metadata: Json
          organization_id: string
        }
        Insert: {
          chunk_index: number
          content: string
          created_at?: string
          document_id: string
          id?: string
          metadata?: Json
          organization_id: string
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          document_id?: string
          id?: string
          metadata?: Json
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "knowledge_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_chunks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_documents: {
        Row: {
          active: boolean
          category: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          organization_id: string
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          category?: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_to: string | null
          created_at: string
          customer_id: string
          estimated_value: number
          id: string
          notes: string | null
          organization_id: string
          qualification: Json
          qualified_at: string | null
          score: number
          service_id: string | null
          source: string
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          customer_id: string
          estimated_value?: number
          id?: string
          notes?: string | null
          organization_id: string
          qualification?: Json
          qualified_at?: string | null
          score?: number
          service_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          customer_id?: string
          estimated_value?: number
          id?: string
          notes?: string | null
          organization_id?: string
          qualification?: Json
          qualified_at?: string | null
          score?: number
          service_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_customer_tenant_fkey"
            columns: ["customer_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_service_tenant_fkey"
            columns: ["service_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id", "organization_id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          delivery_status: string
          external_message_id: string | null
          id: string
          message_type: string
          metadata: Json
          organization_id: string
          sender_type: Database["public"]["Enums"]["sender_type"]
          sender_user_id: string | null
        }
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          delivery_status?: string
          external_message_id?: string | null
          id?: string
          message_type?: string
          metadata?: Json
          organization_id: string
          sender_type: Database["public"]["Enums"]["sender_type"]
          sender_user_id?: string | null
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          delivery_status?: string
          external_message_id?: string | null
          id?: string
          message_type?: string
          metadata?: Json
          organization_id?: string
          sender_type?: Database["public"]["Enums"]["sender_type"]
          sender_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_tenant_fkey"
            columns: ["conversation_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "messages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          metadata: Json
          organization_id: string
          read_at: string | null
          title: string
          type: string
          user_id: string | null
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          metadata?: Json
          organization_id: string
          read_at?: string | null
          title: string
          type: string
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          metadata?: Json
          organization_id?: string
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_status: {
        Row: {
          completed_at: string | null
          completed_steps: string[]
          created_at: string
          current_step: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          completed_steps?: string[]
          created_at?: string
          current_step?: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          completed_steps?: string[]
          created_at?: string
          current_step?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_status_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          id: string
          joined_at: string
          organization_id: string
          role: Database["public"]["Enums"]["organization_role"]
          status: Database["public"]["Enums"]["member_status"]
          user_id: string
        }
        Insert: {
          id?: string
          joined_at?: string
          organization_id: string
          role?: Database["public"]["Enums"]["organization_role"]
          status?: Database["public"]["Enums"]["member_status"]
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["organization_role"]
          status?: Database["public"]["Enums"]["member_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_settings: {
        Row: {
          after_hours_behavior: string
          ai_enabled: boolean
          ai_name: string
          business_hours: Json
          emergency_keywords: string[]
          greeting_message: string
          human_handoff_rules: string
          notification_preferences: Json
          organization_id: string
          response_length: string
          tone: string
          updated_at: string
        }
        Insert: {
          after_hours_behavior?: string
          ai_enabled?: boolean
          ai_name?: string
          business_hours?: Json
          emergency_keywords?: string[]
          greeting_message?: string
          human_handoff_rules?: string
          notification_preferences?: Json
          organization_id: string
          response_length?: string
          tone?: string
          updated_at?: string
        }
        Update: {
          after_hours_behavior?: string
          ai_enabled?: boolean
          ai_name?: string
          business_hours?: Json
          emergency_keywords?: string[]
          greeting_message?: string
          human_handoff_rules?: string
          notification_preferences?: Json
          organization_id?: string
          response_length?: string
          tone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          country: string
          country_code: string
          created_at: string
          created_by: string
          currency: string
          currency_code: string
          id: string
          industry: string
          industry_custom_name: string | null
          locale: string
          description: string
          location: string
          phone: string | null
          public_id: string
          website: string | null
          logo_url: string | null
          name: string
          slug: string
          timezone: string
          updated_at: string
        }
        Insert: {
          country?: string
          country_code?: string
          created_at?: string
          created_by: string
          currency?: string
          currency_code?: string
          id?: string
          industry?: string
          industry_custom_name?: string | null
          locale?: string
          description?: string
          location?: string
          phone?: string | null
          public_id?: string
          website?: string | null
          logo_url?: string | null
          name: string
          slug: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          country?: string
          country_code?: string
          created_at?: string
          created_by?: string
          currency?: string
          currency_code?: string
          id?: string
          industry?: string
          industry_custom_name?: string | null
          locale?: string
          description?: string
          location?: string
          phone?: string | null
          public_id?: string
          website?: string | null
          logo_url?: string | null
          name?: string
          slug?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          display_name: string | null
          id: string
          phone: string | null
          locale: string | null
          time_format: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          display_name?: string | null
          id: string
          phone?: string | null
          locale?: string | null
          time_format?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          display_name?: string | null
          id?: string
          phone?: string | null
          locale?: string | null
          time_format?: string
          updated_at?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          active: boolean
          booking_enabled: boolean
          category: string
          created_at: string
          description: string
          duration_minutes: number
          id: string
          name: string
          organization_id: string
          pricing_type: string
          custom_price_label: string | null
          starting_price: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          booking_enabled?: boolean
          category: string
          created_at?: string
          description?: string
          duration_minutes?: number
          id?: string
          name: string
          organization_id: string
          pricing_type?: string
          custom_price_label?: string | null
          starting_price?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          booking_enabled?: boolean
          category?: string
          created_at?: string
          description?: string
          duration_minutes?: number
          id?: string
          name?: string
          organization_id?: string
          pricing_type?: string
          custom_price_label?: string | null
          starting_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          automatic_overage_enabled: boolean
          billing_cycle_end: string
          billing_cycle_start: string
          conversation_limit: number
          created_at: string
          extra_conversation_credits: number
          organization_id: string
          plan: Database["public"]["Enums"]["subscription_plan"]
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        Insert: {
          automatic_overage_enabled?: boolean
          billing_cycle_end?: string
          billing_cycle_start?: string
          conversation_limit?: number
          created_at?: string
          extra_conversation_credits?: number
          organization_id: string
          plan?: Database["public"]["Enums"]["subscription_plan"]
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          automatic_overage_enabled?: boolean
          billing_cycle_end?: string
          billing_cycle_start?: string
          conversation_limit?: number
          created_at?: string
          extra_conversation_credits?: number
          organization_id?: string
          plan?: Database["public"]["Enums"]["subscription_plan"]
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          organization_id: string
          role: Database["public"]["Enums"]["organization_role"]
          status: string
          token_hash: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          organization_id: string
          role?: Database["public"]["Enums"]["organization_role"]
          status?: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["organization_role"]
          status?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_cycles: {
        Row: {
          created_at: string
          ends_at: string
          extra_credits_used: number
          id: string
          included_conversations: number
          organization_id: string
          starts_at: string
          status: Database["public"]["Enums"]["cycle_status"]
          used_conversations: number
        }
        Insert: {
          created_at?: string
          ends_at: string
          extra_credits_used?: number
          id?: string
          included_conversations: number
          organization_id: string
          starts_at: string
          status?: Database["public"]["Enums"]["cycle_status"]
          used_conversations?: number
        }
        Update: {
          created_at?: string
          ends_at?: string
          extra_credits_used?: number
          id?: string
          included_conversations?: number
          organization_id?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["cycle_status"]
          used_conversations?: number
        }
        Relationships: [
          {
            foreignKeyName: "usage_cycles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_events: {
        Row: {
          conversation_id: string | null
          created_at: string
          event_type: string
          id: string
          idempotency_key: string
          metadata: Json
          organization_id: string
          quantity: number
        }
        Insert: {
          conversation_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          idempotency_key: string
          metadata?: Json
          organization_id: string
          quantity?: number
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          idempotency_key?: string
          metadata?: Json
          organization_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_conversation_tenant_fkey"
            columns: ["conversation_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "usage_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_team_invitation: { Args: { p_token: string }; Returns: string }
      book_ava_appointment: {
        Args: {
          p_conversation_id: string
          p_customer_id: string
          p_organization_id: string
          p_service_id: string
          p_starts_at: string
        }
        Returns: {
          appointment_id: string
          ends_at: string
          lead_id: string | null
        }[]
      }
      ai_conversation_session_counted: {
        Args: { p_conversation_id: string; p_organization_id: string }
        Returns: boolean
      }
      consume_ai_conversation_allowance: {
        Args: {
          p_conversation_id: string
          p_idempotency_key: string
          p_organization_id: string
        }
        Returns: {
          allowed: boolean
          limit: number
          percentage: number
          remaining: number
          used: number
          warning_level: string
        }[]
      }
      consume_ai_request_rate_limit: {
        Args: {
          p_key_hash: string
          p_limit: number
          p_organization_id: string
          p_scope: string
          p_window_seconds: number
        }
        Returns: {
          allowed: boolean
          remaining: number
          retry_after_seconds: number
        }[]
      }
      create_notification: {
        Args: {
          p_body: string
          p_metadata?: Json
          p_organization_id: string
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: string
      }
      create_workspace: {
        Args: {
          p_industry?: string
          p_name: string
          p_slug: string
          p_timezone?: string
        }
        Returns: string
      }
      create_workspace_localized: {
        Args: {
          p_country_code: string
          p_currency_code: string
          p_industry: string
          p_industry_custom_name?: string
          p_locale: string
          p_name: string
          p_slug: string
          p_timezone: string
        }
        Returns: string
      }
      get_organization_analytics: {
        Args: { p_end: string; p_organization_id: string; p_start: string }
        Returns: Json
      }
      get_revenue_analytics: {
        Args: { p_end: string; p_organization_id: string; p_start: string }
        Returns: Json
      }
      get_conversation_quality: {
        Args: { p_end: string; p_organization_id: string; p_start: string }
        Returns: Json
      }
      get_system_health: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      get_system_health_dashboard: {
        Args: {
          p_organization_id: string
          p_quality_end: string
          p_quality_start: string
          p_usage_end: string
          p_usage_start: string
        }
        Returns: Json
      }
      get_usage_summary: {
        Args: { p_end: string; p_organization_id: string; p_start: string }
        Returns: Json
      }
      replace_business_availability: {
        Args: { p_organization_id: string; p_windows: Json }
        Returns: undefined
      }
      get_whatsapp_health: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      write_audit_log: {
        Args: {
          p_action: string
          p_entity_id?: string
          p_entity_type: string
          p_metadata?: Json
          p_new_values?: Json
          p_old_values?: Json
          p_organization_id: string
        }
        Returns: string
      }
    }
    Enums: {
      appointment_status: "pending" | "confirmed" | "completed" | "cancelled"
      conversation_status: "open" | "resolved"
      cycle_status: "active" | "closed"
      integration_status: "disconnected" | "connected" | "error"
      lead_status: "new" | "qualified" | "booked" | "contacted" | "converted" | "lost"
      member_status: "active" | "invited" | "suspended"
      organization_role: "owner" | "admin" | "manager" | "agent" | "viewer"
      sender_type: "customer" | "ai" | "human" | "system"
      subscription_plan: "starter" | "growth" | "pro" | "enterprise"
      subscription_status: "trialing" | "active" | "past_due" | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      appointment_status: ["pending", "confirmed", "completed", "cancelled"],
      conversation_status: ["open", "resolved"],
      cycle_status: ["active", "closed"],
      integration_status: ["disconnected", "connected", "error"],
      lead_status: ["new", "qualified", "booked", "contacted", "converted", "lost"],
      member_status: ["active", "invited", "suspended"],
      organization_role: ["owner", "admin", "manager", "agent", "viewer"],
      sender_type: ["customer", "ai", "human", "system"],
      subscription_plan: ["starter", "growth", "pro", "enterprise"],
      subscription_status: ["trialing", "active", "past_due", "cancelled"],
    },
  },
} as const
