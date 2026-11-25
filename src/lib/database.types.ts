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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_runs: {
        Row: {
          created_at: string
          error: string | null
          id: string
          kind: string
          model: string | null
          output: Json | null
          pet_id: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          model?: string | null
          output?: Json | null
          pet_id?: string | null
          status: string
          user_id?: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          model?: string | null
          output?: Json | null
          pet_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_runs_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          changed_at: string
          id: number
          new_row: Json | null
          old_row: Json | null
          row_id: string | null
          table_name: string
        }
        Insert: {
          action: string
          actor?: string | null
          changed_at?: string
          id?: never
          new_row?: Json | null
          old_row?: Json | null
          row_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor?: string | null
          changed_at?: string
          id?: never
          new_row?: Json | null
          old_row?: Json | null
          row_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      care_items: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          dose: string | null
          id: string
          instructions: string | null
          pet_id: string
          provenance: string
          remind: boolean
          rule: Json
          stopped_on: string | null
          title: string
          type: string
          verified_at: string | null
          verified_by: string | null
          visit_id: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          dose?: string | null
          id?: string
          instructions?: string | null
          pet_id: string
          provenance: string
          remind?: boolean
          rule?: Json
          stopped_on?: string | null
          title: string
          type: string
          verified_at?: string | null
          verified_by?: string | null
          visit_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          dose?: string | null
          id?: string
          instructions?: string | null
          pet_id?: string
          provenance?: string
          remind?: boolean
          rule?: Json
          stopped_on?: string | null
          title?: string
          type?: string
          verified_at?: string | null
          verified_by?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "care_items_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "care_items_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_members: {
        Row: {
          clinic_id: string
          is_admin: boolean
          role: string
          user_id: string
        }
        Insert: {
          clinic_id: string
          is_admin?: boolean
          role: string
          user_id: string
        }
        Update: {
          clinic_id?: string
          is_admin?: boolean
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinic_members_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinics: {
        Row: {
          created_at: string
          id: string
          name: string
          phone: string | null
          timezone: string
          whatsapp: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          phone?: string | null
          timezone?: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          phone?: string | null
          timezone?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      documents: {
        Row: {
          created_at: string
          created_by: string | null
          file_name: string
          id: string
          kind: string
          pet_id: string
          storage_path: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          file_name: string
          id?: string
          kind?: string
          pet_id: string
          storage_path: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_name?: string
          id?: string
          kind?: string
          pet_id?: string
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
      dose_logs: {
        Row: {
          care_item_id: string
          id: string
          logged_at: string
          logged_by: string | null
          logged_by_name: string
          scheduled_for: string
          status: string
        }
        Insert: {
          care_item_id: string
          id?: string
          logged_at?: string
          logged_by?: string | null
          logged_by_name: string
          scheduled_for: string
          status: string
        }
        Update: {
          care_item_id?: string
          id?: string
          logged_at?: string
          logged_by?: string | null
          logged_by_name?: string
          scheduled_for?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dose_logs_care_item_id_fkey"
            columns: ["care_item_id"]
            isOneToOne: false
            referencedRelation: "care_items"
            referencedColumns: ["id"]
          },
        ]
      }
      health_entries: {
        Row: {
          created_at: string
          created_by: string | null
          detail: string | null
          document_id: string | null
          due_on: string | null
          id: string
          kind: string
          occurred_on: string
          pet_id: string
          provenance: string
          title: string
          verified_at: string | null
          verified_by: string | null
          visit_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          detail?: string | null
          document_id?: string | null
          due_on?: string | null
          id?: string
          kind: string
          occurred_on: string
          pet_id: string
          provenance: string
          title: string
          verified_at?: string | null
          verified_by?: string | null
          visit_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          detail?: string | null
          document_id?: string | null
          due_on?: string | null
          id?: string
          kind?: string
          occurred_on?: string
          pet_id?: string
          provenance?: string
          title?: string
          verified_at?: string | null
          verified_by?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "health_entries_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_entries_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_entries_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      pet_clinic_access: {
        Row: {
          clinic_id: string
          granted_at: string
          granted_by: string | null
          pet_id: string
          revoked_at: string | null
          source: string
        }
        Insert: {
          clinic_id: string
          granted_at?: string
          granted_by?: string | null
          pet_id: string
          revoked_at?: string | null
          source: string
        }
        Update: {
          clinic_id?: string
          granted_at?: string
          granted_by?: string | null
          pet_id?: string
          revoked_at?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "pet_clinic_access_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pet_clinic_access_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
      pet_members: {
        Row: {
          display_name: string
          pet_id: string
          role: string
          user_id: string
        }
        Insert: {
          display_name: string
          pet_id: string
          role: string
          user_id: string
        }
        Update: {
          display_name?: string
          pet_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pet_members_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
      pets: {
        Row: {
          allergies: string[]
          birth_date: string | null
          breed: string | null
          clinic_id: string | null
          created_at: string
          created_by: string
          id: string
          microchip: string | null
          name: string
          owner_linked: boolean
          owner_name: string | null
          owner_phone: string | null
          owner_phone_digits: string | null
          sex: string | null
          species: string
          weight_kg: number | null
        }
        Insert: {
          allergies?: string[]
          birth_date?: string | null
          breed?: string | null
          clinic_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          microchip?: string | null
          name: string
          owner_linked?: boolean
          owner_name?: string | null
          owner_phone?: string | null
          owner_phone_digits?: string | null
          sex?: string | null
          species: string
          weight_kg?: number | null
        }
        Update: {
          allergies?: string[]
          birth_date?: string | null
          breed?: string | null
          clinic_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          microchip?: string | null
          name?: string
          owner_linked?: boolean
          owner_name?: string | null
          owner_phone?: string | null
          owner_phone_digits?: string | null
          sex?: string | null
          species?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pets_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          phone: string | null
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      share_links: {
        Row: {
          claimable: boolean
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          kind: string
          pet_id: string
          token: string
          visit_id: string | null
        }
        Insert: {
          claimable?: boolean
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          kind?: string
          pet_id: string
          token?: string
          visit_id?: string | null
        }
        Update: {
          claimable?: boolean
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          kind?: string
          pet_id?: string
          token?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "share_links_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "share_links_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visits: {
        Row: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          status: string
          summary: Json | null
          token: number | null
          token_day: string | null
        }
        Insert: {
          clinic_id: string
          confirmed_for?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes_for_doctor?: string | null
          pet_id: string
          reason?: string | null
          requested_for?: string | null
          status?: string
          summary?: Json | null
          token?: number | null
          token_day?: string | null
        }
        Update: {
          clinic_id?: string
          confirmed_for?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes_for_doctor?: string | null
          pet_id?: string
          reason?: string | null
          requested_for?: string | null
          status?: string
          summary?: Json | null
          token?: number | null
          token_day?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visits_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
      weights: {
        Row: {
          date: string
          id: string
          kg: number
          pet_id: string
        }
        Insert: {
          date: string
          id?: string
          kg: number
          pet_id: string
        }
        Update: {
          date?: string
          id?: string
          kg?: number
          pet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "weights_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_pet_to_clinic: {
        Args: { p_clinic: string; p_token: string }
        Returns: string
      }
      calendar_feed: { Args: { p_token: string }; Returns: Json }
      claim_pet_by_token: { Args: { p_token: string }; Returns: string }
      clinic_can_see_pet: { Args: { p: string }; Returns: boolean }
      create_handoff: { Args: { p_visit: string }; Returns: string }
      is_clinic_member: { Args: { c: string }; Returns: boolean }
      is_pet_member: { Args: { p: string }; Returns: boolean }
      is_pet_owner: { Args: { p: string }; Returns: boolean }
      is_vet_for_pet: { Args: { p: string }; Returns: boolean }
      log_dose: {
        Args: { p_care_item: string; p_scheduled: string; p_status: string }
        Returns: {
          care_item_id: string
          id: string
          logged_at: string
          logged_by: string | null
          logged_by_name: string
          scheduled_for: string
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "dose_logs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      queue_position: { Args: { p_visit: string }; Returns: number }
      save_visit: {
        Args: { p: Json }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          status: string
          summary: Json | null
          token: number | null
          token_day: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_visit_status: {
        Args: { p_confirmed_for?: string; p_status: string; p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          status: string
          summary: Json | null
          token: number | null
          token_day: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shared_pet_view: { Args: { p_token: string }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
