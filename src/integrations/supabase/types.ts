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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          kind: string
          org_id: string
          summary: string
          updated_at: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          kind: string
          org_id: string
          summary: string
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          kind?: string
          org_id?: string
          summary?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_logs: {
        Row: {
          action: string
          admin_email: string | null
          admin_id: string | null
          created_at: string
          device: string | null
          id: string
          ip_address: string | null
          new_value: Json
          previous_value: Json
          reason: string | null
          target_id: string | null
          target_label: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          admin_email?: string | null
          admin_id?: string | null
          created_at?: string
          device?: string | null
          id?: string
          ip_address?: string | null
          new_value?: Json
          previous_value?: Json
          reason?: string | null
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          admin_email?: string | null
          admin_id?: string | null
          created_at?: string
          device?: string | null
          id?: string
          ip_address?: string | null
          new_value?: Json
          previous_value?: Json
          reason?: string | null
          target_id?: string | null
          target_label?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      agent_runs: {
        Row: {
          agent_key: Database["public"]["Enums"]["agent_key"]
          created_at: string
          created_by: string | null
          id: string
          input: string
          org_id: string
          output: string | null
          reasoning: string | null
          status: Database["public"]["Enums"]["run_status"]
          tokens_used: number
          updated_at: string
        }
        Insert: {
          agent_key: Database["public"]["Enums"]["agent_key"]
          created_at?: string
          created_by?: string | null
          id?: string
          input: string
          org_id: string
          output?: string | null
          reasoning?: string | null
          status?: Database["public"]["Enums"]["run_status"]
          tokens_used?: number
          updated_at?: string
        }
        Update: {
          agent_key?: Database["public"]["Enums"]["agent_key"]
          created_at?: string
          created_by?: string | null
          id?: string
          input?: string
          org_id?: string
          output?: string | null
          reasoning?: string | null
          status?: Database["public"]["Enums"]["run_status"]
          tokens_used?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agents: {
        Row: {
          created_at: string
          description: string | null
          enabled: boolean
          id: string
          key: Database["public"]["Enums"]["agent_key"]
          last_run_at: string | null
          name: string
          objective: string | null
          org_id: string
          schedule: string
          system_prompt: string | null
          temperature: number
          tools: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          key: Database["public"]["Enums"]["agent_key"]
          last_run_at?: string | null
          name: string
          objective?: string | null
          org_id: string
          schedule?: string
          system_prompt?: string | null
          temperature?: number
          tools?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled?: boolean
          id?: string
          key?: Database["public"]["Enums"]["agent_key"]
          last_run_at?: string | null
          name?: string
          objective?: string | null
          org_id?: string
          schedule?: string
          system_prompt?: string | null
          temperature?: number
          tools?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          agent_key: Database["public"]["Enums"]["agent_key"] | null
          created_at: string
          estimated_cost: number
          id: string
          model: string
          org_id: string
          surface: string
          tokens_in: number
          tokens_out: number
          tokens_total: number
          user_id: string | null
        }
        Insert: {
          agent_key?: Database["public"]["Enums"]["agent_key"] | null
          created_at?: string
          estimated_cost?: number
          id?: string
          model: string
          org_id: string
          surface: string
          tokens_in?: number
          tokens_out?: number
          tokens_total?: number
          user_id?: string | null
        }
        Update: {
          agent_key?: Database["public"]["Enums"]["agent_key"] | null
          created_at?: string
          estimated_cost?: number
          id?: string
          model?: string
          org_id?: string
          surface?: string
          tokens_in?: number
          tokens_out?: number
          tokens_total?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_daily: {
        Row: {
          active_users: number
          ai_tokens: number
          churned_customers: number
          created_at: string
          day: string
          id: string
          mrr: number
          new_customers: number
          org_id: string
          revenue: number
          storage_mb: number
          updated_at: string
        }
        Insert: {
          active_users?: number
          ai_tokens?: number
          churned_customers?: number
          created_at?: string
          day?: string
          id?: string
          mrr?: number
          new_customers?: number
          org_id: string
          revenue?: number
          storage_mb?: number
          updated_at?: string
        }
        Update: {
          active_users?: number
          ai_tokens?: number
          churned_customers?: number
          created_at?: string
          day?: string
          id?: string
          mrr?: number
          new_customers?: number
          org_id?: string
          revenue?: number
          storage_mb?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_daily_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          audience_id: string | null
          audience_type: string
          body: string
          created_at: string
          created_by: string | null
          delivered_count: number
          id: string
          kind: string
          scheduled_at: string | null
          sent_at: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          audience_id?: string | null
          audience_type?: string
          body: string
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          id?: string
          kind?: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          audience_id?: string | null
          audience_type?: string
          body?: string
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          id?: string
          kind?: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          key_hash: string
          last_used_at: string | null
          name: string
          org_id: string
          prefix: string
          revoked_at: string | null
          scopes: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash: string
          last_used_at?: string | null
          name: string
          org_id: string
          prefix: string
          revoked_at?: string | null
          scopes?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash?: string
          last_used_at?: string | null
          name?: string
          org_id?: string
          prefix?: string
          revoked_at?: string | null
          scopes?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          metadata: Json
          org_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json
          org_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      auth_attempts: {
        Row: {
          created_at: string
          email: string
          id: string
          ip_address: string | null
          succeeded: boolean
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          ip_address?: string | null
          succeeded?: boolean
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          ip_address?: string | null
          succeeded?: boolean
        }
        Relationships: []
      }
      automation_credentials: {
        Row: {
          created_at: string
          id: string
          name: string
          token: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          token?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          created_at: string
          domain: string | null
          id: string
          industry: string | null
          location: string | null
          name: string
          org_id: string
          size: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          domain?: string | null
          id?: string
          industry?: string | null
          location?: string | null
          name: string
          org_id: string
          size?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          domain?: string | null
          id?: string
          industry?: string | null
          location?: string | null
          name?: string
          org_id?: string
          size?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          agent_key: Database["public"]["Enums"]["agent_key"]
          created_at: string
          created_by: string | null
          id: string
          org_id: string
          title: string
          updated_at: string
        }
        Insert: {
          agent_key?: Database["public"]["Enums"]["agent_key"]
          created_at?: string
          created_by?: string | null
          id?: string
          org_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          agent_key?: Database["public"]["Enums"]["agent_key"]
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          company_id: string | null
          created_at: string
          email: string | null
          health_score: number
          id: string
          mrr: number
          name: string
          org_id: string
          started_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          health_score?: number
          id?: string
          mrr?: number
          name: string
          org_id: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          health_score?: number
          id?: string
          mrr?: number
          name?: string
          org_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          company_id: string | null
          created_at: string
          currency: string
          expected_close: string | null
          id: string
          lead_id: string | null
          name: string
          org_id: string
          owner_id: string | null
          probability: number
          stage: Database["public"]["Enums"]["deal_stage"]
          updated_at: string
          value: number
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          currency?: string
          expected_close?: string | null
          id?: string
          lead_id?: string | null
          name: string
          org_id: string
          owner_id?: string | null
          probability?: number
          stage?: Database["public"]["Enums"]["deal_stage"]
          updated_at?: string
          value?: number
        }
        Update: {
          company_id?: string | null
          created_at?: string
          currency?: string
          expected_close?: string | null
          id?: string
          lead_id?: string | null
          name?: string
          org_id?: string
          owner_id?: string | null
          probability?: number
          stage?: Database["public"]["Enums"]["deal_stage"]
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      decisions: {
        Row: {
          alternative: string | null
          cited_memory_ids: string[]
          confidence: number
          context: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          expected_outcome: string | null
          id: string
          next_action: string | null
          options: string | null
          org_id: string
          question: string
          reasoning: Json
          recommendation: string | null
          risks: Json
          status: string
          updated_at: string
          upside: Json
          verdict: string
        }
        Insert: {
          alternative?: string | null
          cited_memory_ids?: string[]
          confidence?: number
          context?: string | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          expected_outcome?: string | null
          id?: string
          next_action?: string | null
          options?: string | null
          org_id: string
          question: string
          reasoning?: Json
          recommendation?: string | null
          risks?: Json
          status?: string
          updated_at?: string
          upside?: Json
          verdict?: string
        }
        Update: {
          alternative?: string | null
          cited_memory_ids?: string[]
          confidence?: number
          context?: string | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          expected_outcome?: string | null
          id?: string
          next_action?: string | null
          options?: string | null
          org_id?: string
          question?: string
          reasoning?: Json
          recommendation?: string | null
          risks?: Json
          status?: string
          updated_at?: string
          upside?: Json
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "decisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          content: string | null
          created_at: string
          file_path: string | null
          id: string
          mime_type: string | null
          org_id: string
          size_bytes: number | null
          status: string
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          content?: string | null
          created_at?: string
          file_path?: string | null
          id?: string
          mime_type?: string | null
          org_id: string
          size_bytes?: number | null
          status?: string
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          content?: string | null
          created_at?: string
          file_path?: string | null
          id?: string
          mime_type?: string | null
          org_id?: string
          size_bytes?: number | null
          status?: string
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flag_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          enabled: boolean
          flag_key: string
          id: string
          scope_id: string
          scope_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          enabled: boolean
          flag_key: string
          id?: string
          scope_id: string
          scope_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          flag_key?: string
          id?: string
          scope_id?: string
          scope_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_flag_overrides_flag_key_fkey"
            columns: ["flag_key"]
            isOneToOne: false
            referencedRelation: "feature_flags"
            referencedColumns: ["key"]
          },
        ]
      }
      feature_flags: {
        Row: {
          created_at: string
          description: string | null
          enabled_globally: boolean
          id: string
          key: string
          name: string
          rollout_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          enabled_globally?: boolean
          id?: string
          key: string
          name: string
          rollout_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          enabled_globally?: boolean
          id?: string
          key?: string
          name?: string
          rollout_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      integrations: {
        Row: {
          config: Json
          connected_at: string | null
          created_at: string
          id: string
          org_id: string
          provider: string
          status: string
          updated_at: string
        }
        Insert: {
          config?: Json
          connected_at?: string | null
          created_at?: string
          id?: string
          org_id: string
          provider: string
          status?: string
          updated_at?: string
        }
        Update: {
          config?: Json
          connected_at?: string | null
          created_at?: string
          id?: string
          org_id?: string
          provider?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          created_at: string
          currency: string
          customer_id: string | null
          due_on: string | null
          id: string
          issued_on: string | null
          number: string
          org_id: string
          status: Database["public"]["Enums"]["invoice_status"]
          updated_at: string
        }
        Insert: {
          amount?: number
          created_at?: string
          currency?: string
          customer_id?: string | null
          due_on?: string | null
          id?: string
          issued_on?: string | null
          number: string
          org_id: string
          status?: Database["public"]["Enums"]["invoice_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          customer_id?: string | null
          due_on?: string | null
          id?: string
          issued_on?: string | null
          number?: string
          org_id?: string
          status?: Database["public"]["Enums"]["invoice_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          company_id: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          org_id: string
          phone: string | null
          score: number
          source: string | null
          status: string
          title: string | null
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          org_id: string
          phone?: string | null
          score?: number
          source?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          org_id?: string
          phone?: string | null
          score?: number
          source?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          action_items: Json
          attendees: Json
          created_at: string
          duration_minutes: number
          id: string
          org_id: string
          recording_url: string | null
          starts_at: string
          summary: string | null
          title: string
          transcript: string | null
          updated_at: string
        }
        Insert: {
          action_items?: Json
          attendees?: Json
          created_at?: string
          duration_minutes?: number
          id?: string
          org_id: string
          recording_url?: string | null
          starts_at?: string
          summary?: string | null
          title: string
          transcript?: string | null
          updated_at?: string
        }
        Update: {
          action_items?: Json
          attendees?: Json
          created_at?: string
          duration_minutes?: number
          id?: string
          org_id?: string
          recording_url?: string | null
          starts_at?: string
          summary?: string | null
          title?: string
          transcript?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      memories: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          embedding: string | null
          id: string
          importance: number
          metadata: Json
          org_id: string
          source: Database["public"]["Enums"]["memory_source"]
          source_id: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          embedding?: string | null
          id?: string
          importance?: number
          metadata?: Json
          org_id: string
          source?: Database["public"]["Enums"]["memory_source"]
          source_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          embedding?: string | null
          id?: string
          importance?: number
          metadata?: Json
          org_id?: string
          source?: Database["public"]["Enums"]["memory_source"]
          source_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          cited_memory_ids: string[]
          content: string
          conversation_id: string
          created_at: string
          id: string
          org_id: string
          parts: Json | null
          role: string
          tokens_in: number
          tokens_out: number
          updated_at: string
        }
        Insert: {
          cited_memory_ids?: string[]
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          org_id: string
          parts?: Json | null
          role: string
          tokens_in?: number
          tokens_out?: number
          updated_at?: string
        }
        Update: {
          cited_memory_ids?: string[]
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          org_id?: string
          parts?: Json | null
          role?: string
          tokens_in?: number
          tokens_out?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          org_id: string
          read_at: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          org_id: string
          read_at?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          org_id?: string
          read_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          created_at: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          billing_status: string
          created_at: string
          created_by: string
          id: string
          industry: string | null
          logo_url: string | null
          name: string
          plan: string
          slug: string
          updated_at: string
        }
        Insert: {
          billing_status?: string
          created_at?: string
          created_by: string
          id?: string
          industry?: string | null
          logo_url?: string | null
          name: string
          plan?: string
          slug: string
          updated_at?: string
        }
        Update: {
          billing_status?: string
          created_at?: string
          created_by?: string
          id?: string
          industry?: string | null
          logo_url?: string | null
          name?: string
          plan?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          role: Database["public"]["Enums"]["platform_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          role?: Database["public"]["Enums"]["platform_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          role?: Database["public"]["Enums"]["platform_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_plans: {
        Row: {
          archived: boolean
          branding: Json
          created_at: string
          description: string | null
          features: Json
          id: string
          interval: string
          key: string
          limits: Json
          name: string
          price_annual: number
          price_monthly: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          archived?: boolean
          branding?: Json
          created_at?: string
          description?: string | null
          features?: Json
          id?: string
          interval?: string
          key: string
          limits?: Json
          name: string
          price_annual?: number
          price_monthly?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          archived?: boolean
          branding?: Json
          created_at?: string
          description?: string | null
          features?: Json
          id?: string
          interval?: string
          key?: string
          limits?: Json
          name?: string
          price_annual?: number
          price_monthly?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      platform_user_state: {
        Row: {
          account_status: string
          country: string | null
          created_at: string
          credits: number
          deleted_at: string | null
          device: string | null
          last_activity_at: string | null
          last_login_at: string | null
          login_count: number
          login_disabled: boolean
          suspended_at: string | null
          suspended_reason: string | null
          timezone: string | null
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_status?: string
          country?: string | null
          created_at?: string
          credits?: number
          deleted_at?: string | null
          device?: string | null
          last_activity_at?: string | null
          last_login_at?: string | null
          login_count?: number
          login_disabled?: boolean
          suspended_at?: string | null
          suspended_reason?: string | null
          timezone?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_status?: string
          country?: string | null
          created_at?: string
          credits?: number
          deleted_at?: string | null
          device?: string | null
          last_activity_at?: string | null
          last_login_at?: string | null
          login_count?: number
          login_disabled?: boolean
          suspended_at?: string | null
          suspended_reason?: string | null
          timezone?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          job_title: string | null
          timezone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          job_title?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          job_title?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          budget: number | null
          created_at: string
          description: string | null
          due_date: string | null
          health: string
          id: string
          name: string
          org_id: string
          owner_id: string | null
          progress: number
          start_date: string | null
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
        }
        Insert: {
          budget?: number | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          health?: string
          id?: string
          name: string
          org_id: string
          owner_id?: string | null
          progress?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Update: {
          budget?: number | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          health?: string
          id?: string
          name?: string
          org_id?: string
          owner_id?: string | null
          progress?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          amount: number
          created_at: string
          current_period_end: string | null
          external_id: string | null
          id: string
          interval: string
          org_id: string
          plan: string
          seats: number
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          created_at?: string
          current_period_end?: string | null
          external_id?: string | null
          id?: string
          interval?: string
          org_id: string
          plan?: string
          seats?: number
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          current_period_end?: string | null
          external_id?: string | null
          id?: string
          interval?: string
          org_id?: string
          plan?: string
          seats?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_access_grants: {
        Row: {
          admin_id: string
          created_at: string
          expires_at: string
          granted_at: string
          id: string
          org_id: string
          reason: string
          revoked_at: string | null
          ticket_id: string | null
          updated_at: string
        }
        Insert: {
          admin_id: string
          created_at?: string
          expires_at: string
          granted_at?: string
          id?: string
          org_id: string
          reason: string
          revoked_at?: string | null
          ticket_id?: string | null
          updated_at?: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          expires_at?: string
          granted_at?: string
          id?: string
          org_id?: string
          reason?: string
          revoked_at?: string | null
          ticket_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_access_grants_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_access_grants_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_messages: {
        Row: {
          author_id: string | null
          author_kind: string
          body: string
          created_at: string
          id: string
          internal: boolean
          ticket_id: string
        }
        Insert: {
          author_id?: string | null
          author_kind?: string
          body: string
          created_at?: string
          id?: string
          internal?: boolean
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          author_kind?: string
          body?: string
          created_at?: string
          id?: string
          internal?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          body: string
          created_at: string
          first_response_at: string | null
          id: string
          org_id: string | null
          priority: string
          requester_email: string | null
          requester_id: string | null
          resolved_at: string | null
          status: string
          subject: string
          subscription_id: string | null
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          body: string
          created_at?: string
          first_response_at?: string | null
          id?: string
          org_id?: string | null
          priority?: string
          requester_email?: string | null
          requester_id?: string | null
          resolved_at?: string | null
          status?: string
          subject: string
          subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          body?: string
          created_at?: string
          first_response_at?: string | null
          id?: string
          org_id?: string | null
          priority?: string
          requester_email?: string | null
          requester_id?: string | null
          resolved_at?: string | null
          status?: string
          subject?: string
          subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          ai_generated: boolean
          ai_priority_reason: string | null
          ai_priority_score: number | null
          assignee_id: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          effort_hours: number | null
          id: string
          org_id: string
          priority: Database["public"]["Enums"]["task_priority"]
          project_id: string | null
          source: string
          source_id: string | null
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        Insert: {
          ai_generated?: boolean
          ai_priority_reason?: string | null
          ai_priority_score?: number | null
          assignee_id?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          effort_hours?: number | null
          id?: string
          org_id: string
          priority?: Database["public"]["Enums"]["task_priority"]
          project_id?: string | null
          source?: string
          source_id?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          ai_generated?: boolean
          ai_priority_reason?: string | null
          ai_priority_score?: number | null
          assignee_id?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          effort_hours?: number | null
          id?: string
          org_id?: string
          priority?: Database["public"]["Enums"]["task_priority"]
          project_id?: string | null
          source?: string
          source_id?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          id: string
          org_id: string
          team_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          org_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_revenue: {
        Row: {
          ai_tokens: number
          churned_customers: number
          created_at: string
          deals_won: number
          deals_won_value: number
          id: string
          mrr_end: number
          new_customers: number
          org_id: string
          revenue: number
          updated_at: string
          week_end: string
          week_start: string
        }
        Insert: {
          ai_tokens?: number
          churned_customers?: number
          created_at?: string
          deals_won?: number
          deals_won_value?: number
          id?: string
          mrr_end?: number
          new_customers?: number
          org_id: string
          revenue?: number
          updated_at?: string
          week_end: string
          week_start: string
        }
        Update: {
          ai_tokens?: number
          churned_customers?: number
          created_at?: string
          deals_won?: number
          deals_won_value?: number
          id?: string
          mrr_end?: number
          new_customers?: number
          org_id?: string
          revenue?: number
          updated_at?: string
          week_end?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_revenue_org_id_fkey"
            columns: ["org_id"]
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
      bootstrap_workspace: {
        Args: { _company?: string; _full_name?: string }
        Returns: string
      }
      has_org_role: {
        Args: {
          _org: string
          _roles: Database["public"]["Enums"]["org_role"][]
        }
        Returns: boolean
      }
      has_support_access: {
        Args: { _admin: string; _org: string }
        Returns: boolean
      }
      is_org_member: { Args: { _org: string }; Returns: boolean }
      is_platform_admin: { Args: { _user?: string }; Returns: boolean }
      match_memories: {
        Args: { _org: string; match_count?: number; query_embedding: string }
        Returns: {
          content: string
          id: string
          similarity: number
          source: Database["public"]["Enums"]["memory_source"]
          title: string
        }[]
      }
      platform_role_of: {
        Args: { _user?: string }
        Returns: Database["public"]["Enums"]["platform_role"]
      }
      rollup_weekly_revenue: { Args: { _week_start?: string }; Returns: number }
    }
    Enums: {
      agent_key:
        | "ceo"
        | "sales"
        | "marketing"
        | "finance"
        | "support"
        | "hr"
        | "operations"
        | "research"
      deal_stage:
        | "lead"
        | "qualified"
        | "proposal"
        | "negotiation"
        | "won"
        | "lost"
      invoice_status: "draft" | "sent" | "paid" | "overdue" | "void"
      memory_source:
        | "email"
        | "meeting"
        | "document"
        | "note"
        | "voice"
        | "web"
        | "customer"
        | "task"
        | "chat"
      org_role: "owner" | "admin" | "manager" | "member" | "viewer"
      platform_role: "owner" | "admin" | "support" | "analyst"
      project_status:
        | "planning"
        | "active"
        | "on_hold"
        | "completed"
        | "archived"
      run_status: "queued" | "running" | "succeeded" | "failed"
      task_priority: "low" | "medium" | "high" | "urgent"
      task_status:
        | "backlog"
        | "todo"
        | "in_progress"
        | "review"
        | "done"
        | "cancelled"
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
  public: {
    Enums: {
      agent_key: [
        "ceo",
        "sales",
        "marketing",
        "finance",
        "support",
        "hr",
        "operations",
        "research",
      ],
      deal_stage: [
        "lead",
        "qualified",
        "proposal",
        "negotiation",
        "won",
        "lost",
      ],
      invoice_status: ["draft", "sent", "paid", "overdue", "void"],
      memory_source: [
        "email",
        "meeting",
        "document",
        "note",
        "voice",
        "web",
        "customer",
        "task",
        "chat",
      ],
      org_role: ["owner", "admin", "manager", "member", "viewer"],
      platform_role: ["owner", "admin", "support", "analyst"],
      project_status: [
        "planning",
        "active",
        "on_hold",
        "completed",
        "archived",
      ],
      run_status: ["queued", "running", "succeeded", "failed"],
      task_priority: ["low", "medium", "high", "urgent"],
      task_status: [
        "backlog",
        "todo",
        "in_progress",
        "review",
        "done",
        "cancelled",
      ],
    },
  },
} as const
