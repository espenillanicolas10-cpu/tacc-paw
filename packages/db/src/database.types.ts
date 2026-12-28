export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Enums: {
      ministry_role: 'ministry_admin' | 'team_lead' | 'member';
      account_status: 'pending_approval' | 'active' | 'suspended';
      team_slug: 'music' | 'production' | 'ushering';
      service_status: 'draft' | 'published' | 'completed' | 'cancelled';
      assignment_status: 'pending' | 'confirmed' | 'declined' | 'swap_requested';
      swap_status:
        | 'pending_peer'
        | 'pending_lead'
        | 'approved'
        | 'rejected'
        | 'cancelled';
      run_item_type: 'song' | 'segment' | 'header';
      media_provider:
        | 'youtube'
        | 'spotify'
        | 'google_drive'
        | 'pdf_upload'
        | 'other';
      media_category:
        | 'rehearsal_audio'
        | 'dance_choreo'
        | 'reference_track'
        | 'chord_pdf'
        | 'other';
      notification_type:
        | 'assignment_created'
        | 'assignment_updated'
        | 'assignment_declined'
        | 'swap_requested'
        | 'swap_peer_accepted'
        | 'swap_peer_declined'
        | 'swap_lead_approved'
        | 'swap_lead_rejected'
        | 'member_pending_approval'
        | 'member_approved'
        | 'service_reminder';
    };
    Tables: {
      profiles: TableDef<{
        id: string;
        email: string;
        full_name: string;
        phone: string | null;
        avatar_url: string | null;
        role: Database['public']['Enums']['ministry_role'];
        status: Database['public']['Enums']['account_status'];
        preferred_theme: 'dark' | 'light';
        email_alerts: boolean;
        push_alerts: boolean;
        approved_by: string | null;
        approved_at: string | null;
        created_at: string;
        updated_at: string;
      }>;
      invites: TableDef<{
        id: string;
        token: string;
        email: string | null;
        assigned_role: Database['public']['Enums']['ministry_role'];
        led_team_ids: string[];
        notes: string | null;
        created_by: string;
        expires_at: string;
        used_by: string | null;
        used_at: string | null;
        created_at: string;
      }>;
      teams: TableDef<{
        id: string;
        slug: Database['public']['Enums']['team_slug'];
        name: string;
        description: string | null;
        sort_order: number;
        created_at: string;
      }>;
      team_leads: TableDef<{
        team_id: string;
        profile_id: string;
        assigned_by: string | null;
        assigned_at: string;
      }>;
      positions: TableDef<{
        id: string;
        team_id: string;
        category: string;
        name: string;
        sort_order: number;
        is_active: boolean;
        created_at: string;
        updated_at: string;
      }>;
      member_positions: TableDef<{
        profile_id: string;
        position_id: string;
        is_primary: boolean;
        created_at: string;
      }>;
      service_templates: TableDef<{
        id: string;
        name: string;
        description: string | null;
        default_start: string | null;
        created_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      service_template_items: TableDef<{
        id: string;
        template_id: string;
        sort_order: number;
        item_type: Database['public']['Enums']['run_item_type'];
        title: string;
        duration_seconds: number;
        assignee_label: string | null;
        cue_music: string | null;
        cue_tech: string | null;
        cue_presentor: string | null;
        cue_usher: string | null;
      }>;
      services: TableDef<{
        id: string;
        title: string;
        service_type: string;
        service_date: string;
        start_time: string;
        end_time: string | null;
        location: string;
        rehearsal_at: string | null;
        rehearsal_notes: string | null;
        theme_notes: string | null;
        status: Database['public']['Enums']['service_status'];
        template_id: string | null;
        created_by: string | null;
        published_at: string | null;
        created_at: string;
        updated_at: string;
      }>;
      service_assignments: TableDef<{
        id: string;
        service_id: string;
        position_id: string;
        profile_id: string;
        status: Database['public']['Enums']['assignment_status'];
        notes: string | null;
        decline_reason: string | null;
        conflict_override: boolean;
        assigned_by: string | null;
        responded_at: string | null;
        created_at: string;
        updated_at: string;
      }>;
      blockout_dates: TableDef<{
        id: string;
        profile_id: string;
        start_date: string;
        end_date: string;
        reason: string | null;
        created_at: string;
      }>;
      swap_requests: TableDef<{
        id: string;
        assignment_id: string;
        requester_id: string;
        target_profile_id: string;
        status: Database['public']['Enums']['swap_status'];
        reason: string | null;
        peer_note: string | null;
        peer_responded_at: string | null;
        lead_reviewer_id: string | null;
        lead_note: string | null;
        lead_reviewed_at: string | null;
        created_at: string;
        updated_at: string;
      }>;
      songs: TableDef<{
        id: string;
        title: string;
        artist: string | null;
        default_key: string;
        bpm: number | null;
        time_signature: string;
        ccli_number: string | null;
        tags: string[];
        chordpro_content: string;
        pdf_storage_path: string | null;
        notes: string | null;
        created_by: string | null;
        created_at: string;
        updated_at: string;
      }>;
      song_media_links: TableDef<{
        id: string;
        song_id: string;
        provider: Database['public']['Enums']['media_provider'];
        category: Database['public']['Enums']['media_category'];
        label: string;
        url: string;
        notes: string | null;
        sort_order: number;
        created_by: string | null;
        created_at: string;
      }>;
      run_of_show_items: TableDef<{
        id: string;
        service_id: string;
        sort_order: number;
        item_type: Database['public']['Enums']['run_item_type'];
        title: string;
        duration_seconds: number;
        song_id: string | null;
        song_key_override: string | null;
        assignee_label: string | null;
        cue_music: string | null;
        cue_tech: string | null;
        cue_presentor: string | null;
        cue_usher: string | null;
        created_at: string;
        updated_at: string;
      }>;
      notifications: TableDef<{
        id: string;
        profile_id: string;
        type: Database['public']['Enums']['notification_type'];
        title: string;
        body: string;
        link_url: string | null;
        metadata: Json;
        read_at: string | null;
        created_at: string;
      }>;
      push_subscriptions: TableDef<{
        id: string;
        profile_id: string;
        endpoint: string;
        p256dh: string;
        auth: string;
        user_agent: string | null;
        created_at: string;
        last_used_at: string | null;
      }>;
    };
    Views: Record<string, never>;
    Functions: {
      is_active_member: { Args: Record<string, never>; Returns: boolean };
      current_user_role: {
        Args: Record<string, never>;
        Returns: Database['public']['Enums']['ministry_role'];
      };
      is_team_lead_of: {
        Args: { target_team_id: string };
        Returns: boolean;
      };
      is_lead_of_team_slug: {
        Args: { target_slug: Database['public']['Enums']['team_slug'] };
        Returns: boolean;
      };
    };
  };
}
