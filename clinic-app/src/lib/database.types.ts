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
          clinic_id: string | null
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
        ComputedFields: never
        Insert: {
          clinic_id?: string | null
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
          clinic_id?: string | null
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
            foreignKeyName: "ai_runs_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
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
        ComputedFields: never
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
          due_on: string | null
          id: string
          indication: string | null
          instructions: string | null
          pet_id: string
          provenance: string
          remind: boolean
          route: string | null
          rule: NonNullable<Json>
          source_key: string | null
          stopped_on: string | null
          title: string
          type: string
          verified_at: string | null
          verified_by: string | null
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          dose?: string | null
          due_on?: string | null
          id?: string
          indication?: string | null
          instructions?: string | null
          pet_id: string
          provenance: string
          remind?: boolean
          route?: string | null
          rule?: NonNullable<Json>
          source_key?: string | null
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
          due_on?: string | null
          id?: string
          indication?: string | null
          instructions?: string | null
          pet_id?: string
          provenance?: string
          remind?: boolean
          route?: string | null
          rule?: NonNullable<Json>
          source_key?: string | null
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
      clinic_doctors: {
        Row: {
          active: boolean
          clinic_id: string
          created_at: string
          created_by: string | null
          designation: string | null
          id: string
          name: string
          name_key: string | null
          qualifications: string | null
          registration_no: string | null
          specialization: string | null
          updated_at: string
          urdu_details: string | null
          urdu_name: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          clinic_id: string
          created_at?: string
          created_by?: string | null
          designation?: string | null
          id?: string
          name: string
          name_key?: never
          qualifications?: string | null
          registration_no?: string | null
          specialization?: string | null
          updated_at?: string
          urdu_details?: string | null
          urdu_name?: string | null
        }
        Update: {
          active?: boolean
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          designation?: string | null
          id?: string
          name?: string
          name_key?: never
          qualifications?: string | null
          registration_no?: string | null
          specialization?: string | null
          updated_at?: string
          urdu_details?: string | null
          urdu_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clinic_doctors_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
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
        ComputedFields: never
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
          accepts_new_patients: boolean
          address_line: string | null
          city: string | null
          clinic_code: string | null
          created_at: string
          email: string | null
          hours: string | null
          id: string
          name: string
          phone: string | null
          profile_missing: string[] | null
          registration_no: string | null
          report_urdu: boolean
          tagline: string | null
          timezone: string
          website: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          accepts_new_patients?: boolean
          address_line?: string | null
          city?: string | null
          clinic_code?: string | null
          created_at?: string
          email?: string | null
          hours?: string | null
          id?: string
          name: string
          phone?: string | null
          profile_missing?: never
          registration_no?: string | null
          report_urdu?: boolean
          tagline?: string | null
          timezone?: string
          website?: string | null
          whatsapp?: string | null
        }
        Update: {
          accepts_new_patients?: boolean
          address_line?: string | null
          city?: string | null
          clinic_code?: string | null
          created_at?: string
          email?: string | null
          hours?: string | null
          id?: string
          name?: string
          phone?: string | null
          profile_missing?: never
          registration_no?: string | null
          report_urdu?: boolean
          tagline?: string | null
          timezone?: string
          website?: string | null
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          pet_id: string | null
          read_at: string | null
          title: string
          user_id: string
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          pet_id?: string | null
          read_at?: string | null
          title: string
          user_id: string
          visit_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          pet_id?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_data: {
        Row: {
          key: string
          updated_at: string
          user_id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          user_id?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          user_id?: string
          value?: NonNullable<Json>
        }
        Relationships: []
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
        ComputedFields: never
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
        ComputedFields: never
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
          allergies_reviewed_at: string | null
          birth_date: string | null
          breed: string | null
          clinic_id: string | null
          color_markings: string | null
          conditions: string[]
          created_at: string
          created_by: string
          dob_is_approx: boolean
          id: string
          identity_source: string | null
          last_doctor_name: string | null
          last_visit_on: string | null
          microchip: string | null
          name: string
          neutered: boolean | null
          owner_linked: boolean
          owner_name: string | null
          owner_phone: string | null
          owner_phone_digits: string | null
          owner_whatsapp: string | null
          sex: string | null
          species: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          allergies?: string[]
          allergies_reviewed_at?: string | null
          birth_date?: string | null
          breed?: string | null
          clinic_id?: string | null
          color_markings?: string | null
          conditions?: string[]
          created_at?: string
          created_by?: string
          dob_is_approx?: boolean
          id?: string
          identity_source?: string | null
          last_doctor_name?: string | null
          last_visit_on?: string | null
          microchip?: string | null
          name: string
          neutered?: boolean | null
          owner_linked?: boolean
          owner_name?: string | null
          owner_phone?: string | null
          owner_phone_digits?: never
          owner_whatsapp?: string | null
          sex?: string | null
          species: string
          weight_kg?: number | null
        }
        Update: {
          allergies?: string[]
          allergies_reviewed_at?: string | null
          birth_date?: string | null
          breed?: string | null
          clinic_id?: string | null
          color_markings?: string | null
          conditions?: string[]
          created_at?: string
          created_by?: string
          dob_is_approx?: boolean
          id?: string
          identity_source?: string | null
          last_doctor_name?: string | null
          last_visit_on?: string | null
          microchip?: string | null
          name?: string
          neutered?: boolean | null
          owner_linked?: boolean
          owner_name?: string | null
          owner_phone?: string | null
          owner_phone_digits?: never
          owner_whatsapp?: string | null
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
          address: string | null
          contact_confirmed_at: string | null
          created_at: string
          display_name: string | null
          id: string
          phone: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_confirmed_at?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          phone?: string | null
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          contact_confirmed_at?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          phone?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      scribe_sessions: {
        Row: {
          audio_path: string
          clinic_id: string
          created_at: string
          created_by: string
          doctor_id: string | null
          draft: Json | null
          draft_edited: Json | null
          duration_sec: number | null
          error: string | null
          examined_by_name: string | null
          id: string
          mime_type: string
          pet_id: string | null
          saved_visit_id: string | null
          status: string
          updated_at: string
          visit_date: string
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          audio_path: string
          clinic_id: string
          created_at?: string
          created_by?: string
          doctor_id?: string | null
          draft?: Json | null
          draft_edited?: Json | null
          duration_sec?: number | null
          error?: string | null
          examined_by_name?: string | null
          id?: string
          mime_type?: string
          pet_id?: string | null
          saved_visit_id?: string | null
          status?: string
          updated_at?: string
          visit_date?: string
          visit_id?: string | null
        }
        Update: {
          audio_path?: string
          clinic_id?: string
          created_at?: string
          created_by?: string
          doctor_id?: string | null
          draft?: Json | null
          draft_edited?: Json | null
          duration_sec?: number | null
          error?: string | null
          examined_by_name?: string | null
          id?: string
          mime_type?: string
          pet_id?: string | null
          saved_visit_id?: string | null
          status?: string
          updated_at?: string
          visit_date?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scribe_sessions_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scribe_sessions_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "clinic_doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scribe_sessions_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scribe_sessions_saved_visit_id_fkey"
            columns: ["saved_visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scribe_sessions_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
      test_orders: {
        Row: {
          clinic_id: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string | null
          pet_id: string
          provenance: string
          result_document_id: string | null
          resulted_at: string | null
          status: string
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          pet_id: string
          provenance?: string
          result_document_id?: string | null
          resulted_at?: string | null
          status?: string
          visit_id?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          pet_id?: string
          provenance?: string
          result_document_id?: string | null
          resulted_at?: string | null
          status?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "test_orders_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_orders_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_orders_result_document_id_fkey"
            columns: ["result_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_orders_visit_id_fkey"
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
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
          visit_day: string | null
        }
        ComputedFields: "visit_day"
        Insert: {
          clinic_id: string
          confirmed_for?: string | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          doctor_id?: string | null
          examined_by_name?: string | null
          id?: string
          notes_for_doctor?: string | null
          pet_id: string
          reason?: string | null
          requested_for?: string | null
          scribe_session_id?: string | null
          soap?: Json | null
          status?: string
          suggested_for?: string | null
          summary?: Json | null
          token?: number | null
          token_day?: string | null
          transcript?: Json | null
          verification?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          clinic_id?: string
          confirmed_for?: string | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          doctor_id?: string | null
          examined_by_name?: string | null
          id?: string
          notes_for_doctor?: string | null
          pet_id?: string
          reason?: string | null
          requested_for?: string | null
          scribe_session_id?: string | null
          soap?: Json | null
          status?: string
          suggested_for?: string | null
          summary?: Json | null
          token?: number | null
          token_day?: string | null
          transcript?: Json | null
          verification?: string
          verified_at?: string | null
          verified_by?: string | null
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
            foreignKeyName: "visits_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "clinic_doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_scribe_session_id_fkey"
            columns: ["scribe_session_id"]
            isOneToOne: false
            referencedRelation: "scribe_sessions"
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
        ComputedFields: never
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
      apply_pet_identity: {
        Args: { p_identity: Json; p_pet: string }
        Returns: {
          allergies: string[]
          allergies_reviewed_at: string | null
          birth_date: string | null
          breed: string | null
          clinic_id: string | null
          color_markings: string | null
          conditions: string[]
          created_at: string
          created_by: string
          dob_is_approx: boolean
          id: string
          identity_source: string | null
          last_doctor_name: string | null
          last_visit_on: string | null
          microchip: string | null
          name: string
          neutered: boolean | null
          owner_linked: boolean
          owner_name: string | null
          owner_phone: string | null
          owner_phone_digits: string | null
          owner_whatsapp: string | null
          sex: string | null
          species: string
          weight_kg: number | null
        }
        SetofOptions: {
          from: "*"
          to: "pets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      calendar_feed: { Args: { p_token: string }; Returns: Json }
      check_clinic_profile: {
        Args: {
          p_address: string
          p_city: string
          p_email: string
          p_hours: string
          p_name: string
          p_phone: string
          p_registration: string
          p_website: string
          p_whatsapp: string
        }
        Returns: undefined
      }
      claim_pet_by_token: { Args: { p_token: string }; Returns: string }
      clean_text: { Args: { p: string }; Returns: string }
      clinic_can_see_pet: { Args: { p: string }; Returns: boolean }
      clinic_decline_visit: {
        Args: { p_reason: string; p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clinic_doctor_usage: {
        Args: { p_clinic: string }
        Returns: {
          doctor_id: string
          last_visit: string
          visits: number
        }[]
      }
      clinic_has_pet: {
        Args: { p_clinic: string; p_pet: string }
        Returns: boolean
      }
      clinic_suggest_visit_time: {
        Args: { p_note?: string; p_time: string; p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      copy_owner_contact: {
        Args: { p_pet?: string; p_user: string }
        Returns: undefined
      }
      create_clinic: {
        Args: {
          p_address?: string
          p_city?: string
          p_doctor?: string
          p_email?: string
          p_hours?: string
          p_name: string
          p_phone?: string
          p_registration?: string
          p_timezone?: string
          p_website?: string
          p_whatsapp?: string
        }
        Returns: string
      }
      create_handoff: { Args: { p_visit: string }; Returns: string }
      create_passport: { Args: { p_pet: string }; Returns: string }
      delete_clinic_doctor: {
        Args: { p_clinic: string; p_doctor: string }
        Returns: string
      }
      delete_document: { Args: { p_doc: string }; Returns: string }
      doctor_display_name: { Args: { p_name: string }; Returns: string }
      doctor_name_key: { Args: { p_name: string }; Returns: string }
      email_is_valid: { Args: { p: string }; Returns: boolean }
      ensure_clinic_doctor: {
        Args: { p_clinic: string; p_name: string }
        Returns: {
          active: boolean
          clinic_id: string
          created_at: string
          created_by: string | null
          designation: string | null
          id: string
          name: string
          name_key: string | null
          qualifications: string | null
          registration_no: string | null
          specialization: string | null
          updated_at: string
          urdu_details: string | null
          urdu_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "clinic_doctors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_clinic_admin: { Args: { p_clinic: string }; Returns: boolean }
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
      merge_clinic_doctors: {
        Args: { p_clinic: string; p_from: string; p_into: string }
        Returns: Json
      }
      normalize_website: { Args: { p: string }; Returns: string }
      owner_accept_suggestion: {
        Args: { p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owner_can_book: {
        Args: { p_clinic: string; p_pet: string }
        Returns: boolean
      }
      owner_cancel_visit: {
        Args: { p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owner_remove_pet: { Args: { p_pet: string }; Returns: Json }
      owner_reschedule_visit: {
        Args: { p_requested_for: string; p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pet_has_clinic_records: { Args: { p_pet: string }; Returns: boolean }
      phone_is_valid: { Args: { p: string }; Returns: boolean }
      push_notification: {
        Args: {
          p_body: string
          p_key: string
          p_kind: string
          p_pet: string
          p_title: string
          p_user: string
          p_visit: string
        }
        Returns: undefined
      }
      queue_position: { Args: { p_visit: string }; Returns: number }
      refresh_pet_last_visit: { Args: { p_pet: string }; Returns: undefined }
      require_clinic_admin: {
        Args: { p_clinic: string; p_what: string }
        Returns: undefined
      }
      restore_clinic_doctor: {
        Args: { p_clinic: string; p_doctor: string }
        Returns: {
          active: boolean
          clinic_id: string
          created_at: string
          created_by: string | null
          designation: string | null
          id: string
          name: string
          name_key: string | null
          qualifications: string | null
          registration_no: string | null
          specialization: string | null
          updated_at: string
          urdu_details: string | null
          urdu_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "clinic_doctors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_clinic_doctor: {
        Args: {
          p_clinic: string
          p_designation?: string
          p_doctor: string
          p_name: string
          p_qualifications?: string
          p_registration?: string
          p_specialization?: string
          p_urdu_details?: string
          p_urdu_name?: string
        }
        Returns: {
          active: boolean
          clinic_id: string
          created_at: string
          created_by: string | null
          designation: string | null
          id: string
          name: string
          name_key: string | null
          qualifications: string | null
          registration_no: string | null
          specialization: string | null
          updated_at: string
          urdu_details: string | null
          urdu_name: string | null
        }
        SetofOptions: {
          from: "*"
          to: "clinic_doctors"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_owner_contact: {
        Args: {
          p_address?: string
          p_name: string
          p_phone: string
          p_whatsapp?: string
        }
        Returns: {
          address: string | null
          contact_confirmed_at: string | null
          created_at: string
          display_name: string | null
          id: string
          phone: string | null
          whatsapp: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_scribe_visit: {
        Args: { p: Json }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_visit: {
        Args: { p: Json }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_clinic_accepts_new_patients: {
        Args: { p_clinic: string; p_on: boolean }
        Returns: boolean
      }
      set_visit_doctor: {
        Args: { p_doctor: string; p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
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
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shared_pet_view: { Args: { p_token: string }; Returns: Json }
      update_clinic_profile: {
        Args: {
          p_address: string
          p_city: string
          p_clinic: string
          p_clinic_code?: string
          p_doctor?: string
          p_email: string
          p_hours?: string
          p_name: string
          p_phone: string
          p_registration?: string
          p_tagline?: string
          p_website?: string
          p_whatsapp?: string
        }
        Returns: {
          accepts_new_patients: boolean
          address_line: string | null
          city: string | null
          clinic_code: string | null
          created_at: string
          email: string | null
          hours: string | null
          id: string
          name: string
          phone: string | null
          profile_missing: string[] | null
          registration_no: string | null
          report_urdu: boolean
          tagline: string | null
          timezone: string
          website: string | null
          whatsapp: string | null
        }
        SetofOptions: {
          from: "*"
          to: "clinics"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_clinic_report_settings: {
        Args: { p_clinic: string; p_report_urdu: boolean }
        Returns: {
          accepts_new_patients: boolean
          address_line: string | null
          city: string | null
          clinic_code: string | null
          created_at: string
          email: string | null
          hours: string | null
          id: string
          name: string
          phone: string | null
          profile_missing: string[] | null
          registration_no: string | null
          report_urdu: boolean
          tagline: string | null
          timezone: string
          website: string | null
          whatsapp: string | null
        }
        SetofOptions: {
          from: "*"
          to: "clinics"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_visit_reminder: {
        Args: {
          p_due: string
          p_key: string
          p_pet: string
          p_prov: string
          p_title: string
          p_type: string
          p_visit: string
        }
        Returns: undefined
      }
      verify_visit: {
        Args: { p_visit: string }
        Returns: {
          clinic_id: string
          confirmed_for: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          doctor_id: string | null
          examined_by_name: string | null
          id: string
          notes_for_doctor: string | null
          pet_id: string
          reason: string | null
          requested_for: string | null
          scribe_session_id: string | null
          soap: Json | null
          status: string
          suggested_for: string | null
          summary: Json | null
          token: number | null
          token_day: string | null
          transcript: Json | null
          verification: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "visits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      visit_day: {
        Args: {
          v: Omit<
            Database["public"]["Tables"]["visits"]["Row"],
            Database["public"]["Tables"]["visits"]["ComputedFields"]
          >
        }
        Returns: string
      }
      visit_report_header: { Args: { p_visit: string }; Returns: Json }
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
