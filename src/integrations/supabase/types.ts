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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      payroll_access: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      payroll_admin_identity: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      payroll_audit_events: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          changes: NonNullable<Json>
          created_at: string
          id: number
          month: string | null
          reason: string
          register_version: number
          snapshot: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          id?: never
          month?: string | null
          reason?: string
          register_version: number
          snapshot?: Json | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          id?: never
          month?: string | null
          reason?: string
          register_version?: number
          snapshot?: Json | null
        }
        Relationships: []
      }
      payroll_employees: {
        Row: {
          active: boolean
          data: NonNullable<Json>
          employee_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          data: NonNullable<Json>
          employee_number: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          data?: NonNullable<Json>
          employee_number?: string
          updated_at?: string
        }
        Relationships: []
      }
      payroll_months: {
        Row: {
          data: NonNullable<Json>
          month: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          month: string
          updated_at?: string
        }
        Update: {
          data?: NonNullable<Json>
          month?: string
          updated_at?: string
        }
        Relationships: []
      }
      payroll_period_controls: {
        Row: {
          changed_at: string
          changed_by: string | null
          month: string
          reason: string
          revision: number
          snapshot: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          month: string
          reason: string
          revision?: number
          snapshot?: Json | null
          status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          month?: string
          reason?: string
          revision?: number
          snapshot?: Json | null
          status?: string
        }
        Relationships: []
      }
      payroll_store: {
        Row: {
          id: number
          state: NonNullable<Json>
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          id: number
          state: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          id?: number
          state?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_payroll_audit_change: { Args: { p_event_id: number }; Returns: Json }
      get_payroll_close_snapshot: {
        Args: { p_event_id: number }
        Returns: Json
      }
      get_payroll_governance: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      has_payroll_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      payroll_changes: {
        Args: { p_after: Json; p_before: Json }
        Returns: Json
      }
      payroll_number: {
        Args: { p_currency?: boolean; p_value: string }
        Returns: number
      }
      payroll_reference: { Args: { p_value: Json }; Returns: boolean }
      payroll_valid_day: { Args: { p_value: string }; Returns: boolean }
      save_payroll_register: {
        Args: { p_expected_version: number; p_state: Json }
        Returns: number
      }
      set_payroll_period_status: {
        Args: {
          p_close: boolean
          p_expected_version: number
          p_month: string
          p_reason: string
        }
        Returns: Json
      }
      validate_payroll_center_reconciliation: {
        Args: { p_month: Json }
        Returns: undefined
      }
      validate_payroll_cost_policies: {
        Args: { p_close_month?: string; p_state: Json }
        Returns: undefined
      }
      validate_payroll_cost_policy_value: {
        Args: { point: Json }
        Returns: undefined
      }
      validate_payroll_employment: {
        Args: { p_close_month?: string; p_state: Json }
        Returns: undefined
      }
      validate_payroll_insurance: {
        Args: { p_state: Json }
        Returns: undefined
      }
      validate_payroll_insurance_employee: {
        Args: { e: Json }
        Returns: undefined
      }
      validate_payroll_register: {
        Args: { p_close_month?: string; p_state: Json }
        Returns: undefined
      }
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
