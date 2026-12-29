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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      blockout_dates: {
        Row: {
          created_at: string
          end_date: string
          id: string
          profile_id: string
          reason: string | null
          start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          profile_id: string
          reason?: string | null
          start_date: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          profile_id?: string
          reason?: string | null
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "blockout_dates_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          assigned_role: Database["public"]["Enums"]["ministry_role"]
          created_at: string
          created_by: string
          email: string | null
          expires_at: string
          id: string
          led_team_ids: string[]
          notes: string | null
          token: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_role?: Database["public"]["Enums"]["ministry_role"]
          created_at?: string
          created_by: string
          email?: string | null
          expires_at: string
          id?: string
          led_team_ids?: string[]
          notes?: string | null
          token: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          assigned_role?: Database["public"]["Enums"]["ministry_role"]
          created_at?: string
          created_by?: string
          email?: string | null
          expires_at?: string
          id?: string
          led_team_ids?: string[]
          notes?: string | null
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_positions: {
        Row: {
          created_at: string
          is_primary: boolean
          position_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_primary?: boolean
          position_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          is_primary?: boolean
          position_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_positions_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_positions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link_url: string | null
          metadata: NonNullable<Json>
          profile_id: string
          read_at: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          link_url?: string | null
          metadata?: NonNullable<Json>
          profile_id: string
          read_at?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link_url?: string | null
          metadata?: NonNullable<Json>
          profile_id?: string
          read_at?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      positions: {
        Row: {
          category: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          team_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "positions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          avatar_url: string | null
          created_at: string
          email: string
          email_alerts: boolean
          full_name: string
          id: string
          phone: string | null
          preferred_theme: string
          push_alerts: boolean
          role: Database["public"]["Enums"]["ministry_role"]
          status: Database["public"]["Enums"]["account_status"]
          suspension_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          created_at?: string
          email: string
          email_alerts?: boolean
          full_name: string
          id: string
          phone?: string | null
          preferred_theme?: string
          push_alerts?: boolean
          role?: Database["public"]["Enums"]["ministry_role"]
          status?: Database["public"]["Enums"]["account_status"]
          suspension_reason?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          created_at?: string
          email?: string
          email_alerts?: boolean
          full_name?: string
          id?: string
          phone?: string | null
          preferred_theme?: string
          push_alerts?: boolean
          role?: Database["public"]["Enums"]["ministry_role"]
          status?: Database["public"]["Enums"]["account_status"]
          suspension_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          profile_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          profile_id: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          profile_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      run_of_show_items: {
        Row: {
          assignee_label: string | null
          created_at: string
          cue_music: string | null
          cue_presentor: string | null
          cue_tech: string | null
          cue_usher: string | null
          duration_seconds: number
          id: string
          item_type: Database["public"]["Enums"]["run_item_type"]
          service_id: string
          song_id: string | null
          song_key_override: string | null
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_label?: string | null
          created_at?: string
          cue_music?: string | null
          cue_presentor?: string | null
          cue_tech?: string | null
          cue_usher?: string | null
          duration_seconds?: number
          id?: string
          item_type?: Database["public"]["Enums"]["run_item_type"]
          service_id: string
          song_id?: string | null
          song_key_override?: string | null
          sort_order: number
          title: string
          updated_at?: string
        }
        Update: {
          assignee_label?: string | null
          created_at?: string
          cue_music?: string | null
          cue_presentor?: string | null
          cue_tech?: string | null
          cue_usher?: string | null
          duration_seconds?: number
          id?: string
          item_type?: Database["public"]["Enums"]["run_item_type"]
          service_id?: string
          song_id?: string | null
          song_key_override?: string | null
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "run_of_show_items_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_of_show_items_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      service_assignments: {
        Row: {
          assigned_by: string | null
          conflict_override: boolean
          created_at: string
          decline_reason: string | null
          id: string
          notes: string | null
          position_id: string
          profile_id: string
          responded_at: string | null
          service_id: string
          status: Database["public"]["Enums"]["assignment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          conflict_override?: boolean
          created_at?: string
          decline_reason?: string | null
          id?: string
          notes?: string | null
          position_id: string
          profile_id: string
          responded_at?: string | null
          service_id: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          conflict_override?: boolean
          created_at?: string
          decline_reason?: string | null
          id?: string
          notes?: string | null
          position_id?: string
          profile_id?: string
          responded_at?: string | null
          service_id?: string
          status?: Database["public"]["Enums"]["assignment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_assignments_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_assignments_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_assignments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      service_template_items: {
        Row: {
          assignee_label: string | null
          cue_music: string | null
          cue_presentor: string | null
          cue_tech: string | null
          cue_usher: string | null
          duration_seconds: number
          id: string
          item_type: Database["public"]["Enums"]["run_item_type"]
          sort_order: number
          template_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_label?: string | null
          cue_music?: string | null
          cue_presentor?: string | null
          cue_tech?: string | null
          cue_usher?: string | null
          duration_seconds?: number
          id?: string
          item_type?: Database["public"]["Enums"]["run_item_type"]
          sort_order: number
          template_id: string
          title: string
        }
        Update: {
          assignee_label?: string | null
          cue_music?: string | null
          cue_presentor?: string | null
          cue_tech?: string | null
          cue_usher?: string | null
          duration_seconds?: number
          id?: string
          item_type?: Database["public"]["Enums"]["run_item_type"]
          sort_order?: number
          template_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "service_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      service_templates: {
        Row: {
          created_at: string
          created_by: string | null
          default_start: string | null
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          default_start?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          default_start?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string | null
          id: string
          location: string
          published_at: string | null
          rehearsal_at: string | null
          rehearsal_notes: string | null
          service_date: string
          service_type: string
          start_time: string
          status: Database["public"]["Enums"]["service_status"]
          template_id: string | null
          theme_notes: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          location?: string
          published_at?: string | null
          rehearsal_at?: string | null
          rehearsal_notes?: string | null
          service_date: string
          service_type?: string
          start_time: string
          status?: Database["public"]["Enums"]["service_status"]
          template_id?: string | null
          theme_notes?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          location?: string
          published_at?: string | null
          rehearsal_at?: string | null
          rehearsal_notes?: string | null
          service_date?: string
          service_type?: string
          start_time?: string
          status?: Database["public"]["Enums"]["service_status"]
          template_id?: string | null
          theme_notes?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "services_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "service_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      song_media_links: {
        Row: {
          category: Database["public"]["Enums"]["media_category"]
          created_at: string
          created_by: string | null
          id: string
          label: string
          notes: string | null
          provider: Database["public"]["Enums"]["media_provider"]
          song_id: string
          sort_order: number
          url: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["media_category"]
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          notes?: string | null
          provider: Database["public"]["Enums"]["media_provider"]
          song_id: string
          sort_order?: number
          url: string
        }
        Update: {
          category?: Database["public"]["Enums"]["media_category"]
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          notes?: string | null
          provider?: Database["public"]["Enums"]["media_provider"]
          song_id?: string
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "song_media_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "song_media_links_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
        ]
      }
      songs: {
        Row: {
          artist: string | null
          bpm: number | null
          ccli_number: string | null
          chordpro_content: string
          created_at: string
          created_by: string | null
          default_key: string
          id: string
          notes: string | null
          pdf_storage_path: string | null
          tags: string[]
          time_signature: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          artist?: string | null
          bpm?: number | null
          ccli_number?: string | null
          chordpro_content?: string
          created_at?: string
          created_by?: string | null
          default_key?: string
          id?: string
          notes?: string | null
          pdf_storage_path?: string | null
          tags?: string[]
          time_signature?: string
          title: string
          updated_at?: string
        }
        Update: {
          artist?: string | null
          bpm?: number | null
          ccli_number?: string | null
          chordpro_content?: string
          created_at?: string
          created_by?: string | null
          default_key?: string
          id?: string
          notes?: string | null
          pdf_storage_path?: string | null
          tags?: string[]
          time_signature?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "songs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      swap_requests: {
        Row: {
          assignment_id: string
          created_at: string
          id: string
          lead_note: string | null
          lead_reviewed_at: string | null
          lead_reviewer_id: string | null
          peer_note: string | null
          peer_responded_at: string | null
          previous_assignment_status: Database["public"]["Enums"]["assignment_status"]
          reason: string | null
          requester_id: string
          status: Database["public"]["Enums"]["swap_status"]
          target_profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string
          id?: string
          lead_note?: string | null
          lead_reviewed_at?: string | null
          lead_reviewer_id?: string | null
          peer_note?: string | null
          peer_responded_at?: string | null
          previous_assignment_status?: Database["public"]["Enums"]["assignment_status"]
          reason?: string | null
          requester_id: string
          status?: Database["public"]["Enums"]["swap_status"]
          target_profile_id: string
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          created_at?: string
          id?: string
          lead_note?: string | null
          lead_reviewed_at?: string | null
          lead_reviewer_id?: string | null
          peer_note?: string | null
          peer_responded_at?: string | null
          previous_assignment_status?: Database["public"]["Enums"]["assignment_status"]
          reason?: string | null
          requester_id?: string
          status?: Database["public"]["Enums"]["swap_status"]
          target_profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "swap_requests_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "service_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_lead_reviewer_id_fkey"
            columns: ["lead_reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_target_profile_id_fkey"
            columns: ["target_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_leads: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          profile_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          profile_id: string
          team_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          profile_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_leads_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_leads_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_leads_team_id_fkey"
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
          slug: Database["public"]["Enums"]["team_slug"]
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          slug: Database["public"]["Enums"]["team_slug"]
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          slug?: Database["public"]["Enums"]["team_slug"]
          sort_order?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_template_to_service: {
        Args: { p_mode?: string; p_service_id: string; p_template_id: string }
        Returns: number
      }
      current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["ministry_role"]
      }
      duplicate_service_template: {
        Args: { p_name?: string; p_template_id: string }
        Returns: string
      }
      is_active_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_any_team_lead: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_lead_of_team_slug: {
        Args: { target_slug: Database["public"]["Enums"]["team_slug"] }
        Returns: boolean
      }
      is_team_lead_of: { Args: { target_team_id: string }; Returns: boolean }
      reorder_run_of_show_items: {
        Args: { p_ordered_ids: string[]; p_service_id: string }
        Returns: undefined
      }
    }
    Enums: {
      account_status: "pending_approval" | "active" | "suspended"
      assignment_status: "pending" | "confirmed" | "declined" | "swap_requested"
      media_category:
        | "rehearsal_audio"
        | "dance_choreo"
        | "reference_track"
        | "chord_pdf"
        | "other"
      media_provider:
        | "youtube"
        | "spotify"
        | "google_drive"
        | "pdf_upload"
        | "other"
      ministry_role: "ministry_admin" | "team_lead" | "member"
      notification_type:
        | "assignment_created"
        | "assignment_updated"
        | "assignment_declined"
        | "swap_requested"
        | "swap_peer_accepted"
        | "swap_peer_declined"
        | "swap_lead_approved"
        | "swap_lead_rejected"
        | "member_pending_approval"
        | "member_approved"
        | "service_reminder"
      run_item_type: "song" | "segment" | "header"
      service_status: "draft" | "published" | "completed" | "cancelled"
      swap_status:
        | "pending_peer"
        | "pending_lead"
        | "approved"
        | "rejected"
        | "cancelled"
      team_slug: "music" | "production" | "ushering"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      account_status: ["pending_approval", "active", "suspended"],
      assignment_status: ["pending", "confirmed", "declined", "swap_requested"],
      media_category: [
        "rehearsal_audio",
        "dance_choreo",
        "reference_track",
        "chord_pdf",
        "other",
      ],
      media_provider: [
        "youtube",
        "spotify",
        "google_drive",
        "pdf_upload",
        "other",
      ],
      ministry_role: ["ministry_admin", "team_lead", "member"],
      notification_type: [
        "assignment_created",
        "assignment_updated",
        "assignment_declined",
        "swap_requested",
        "swap_peer_accepted",
        "swap_peer_declined",
        "swap_lead_approved",
        "swap_lead_rejected",
        "member_pending_approval",
        "member_approved",
        "service_reminder",
      ],
      run_item_type: ["song", "segment", "header"],
      service_status: ["draft", "published", "completed", "cancelled"],
      swap_status: [
        "pending_peer",
        "pending_lead",
        "approved",
        "rejected",
        "cancelled",
      ],
      team_slug: ["music", "production", "ushering"],
    },
  },
} as const
