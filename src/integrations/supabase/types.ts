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
  public: {
    Tables: {
      game_history: {
        Row: {
          finished_at: string
          id: string
          results: Json
          room_code: string
          room_id: string | null
          total_rounds: number
          winner_name: string | null
        }
        Insert: {
          finished_at?: string
          id?: string
          results?: Json
          room_code: string
          room_id?: string | null
          total_rounds?: number
          winner_name?: string | null
        }
        Update: {
          finished_at?: string
          id?: string
          results?: Json
          room_code?: string
          room_id?: string | null
          total_rounds?: number
          winner_name?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          created_at: string
          id: string
          kind: string
          player_client_id: string | null
          player_color: string | null
          player_name: string | null
          room_id: string
          text: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          player_client_id?: string | null
          player_color?: string | null
          player_name?: string | null
          room_id: string
          text: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          player_client_id?: string | null
          player_color?: string | null
          player_name?: string | null
          room_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          client_id: string
          color: string
          id: string
          is_host: boolean
          joined_at: string
          last_seen: string
          name: string
          room_id: string
          score: number
        }
        Insert: {
          client_id: string
          color?: string
          id?: string
          is_host?: boolean
          joined_at?: string
          last_seen?: string
          name: string
          room_id: string
          score?: number
        }
        Update: {
          client_id?: string
          color?: string
          id?: string
          is_host?: boolean
          joined_at?: string
          last_seen?: string
          name?: string
          room_id?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "players_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_secrets: {
        Row: {
          created_at: string
          current_word: string | null
          host_token: string
          room_id: string
          updated_at: string
          word_options: Json | null
        }
        Insert: {
          created_at?: string
          current_word?: string | null
          host_token?: string
          room_id: string
          updated_at?: string
          word_options?: Json | null
        }
        Update: {
          created_at?: string
          current_word?: string | null
          host_token?: string
          room_id?: string
          updated_at?: string
          word_options?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "room_secrets_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: true
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          code: string
          correct_guessers: Json
          created_at: string
          current_drawer_client_id: string | null
          current_round: number
          custom_words: Json
          drawer_order: Json
          host_client_id: string
          id: string
          is_public: boolean
          kick_votes: Json
          revealed_letters: Json
          round_ends_at: string | null
          round_started_at: string | null
          settings: Json
          status: string
          updated_at: string
          word_length: number | null
        }
        Insert: {
          code: string
          correct_guessers?: Json
          created_at?: string
          current_drawer_client_id?: string | null
          current_round?: number
          custom_words?: Json
          drawer_order?: Json
          host_client_id: string
          id?: string
          is_public?: boolean
          kick_votes?: Json
          revealed_letters?: Json
          round_ends_at?: string | null
          round_started_at?: string | null
          settings?: Json
          status?: string
          updated_at?: string
          word_length?: number | null
        }
        Update: {
          code?: string
          correct_guessers?: Json
          created_at?: string
          current_drawer_client_id?: string | null
          current_round?: number
          custom_words?: Json
          drawer_order?: Json
          host_client_id?: string
          id?: string
          is_public?: boolean
          kick_votes?: Json
          revealed_letters?: Json
          round_ends_at?: string | null
          round_started_at?: string | null
          settings?: Json
          status?: string
          updated_at?: string
          word_length?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
