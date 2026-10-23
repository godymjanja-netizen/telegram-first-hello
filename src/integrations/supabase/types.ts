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
      admin_settings: {
        Row: {
          admin_chat_id: string
          broadcast_channel_id: string | null
          browse_label: string
          btc_address: string
          channel_link: string | null
          free_trial_requests: number
          id: boolean
          ltc_address: string | null
          required_channel_id: string | null
          sync_secret: string | null
          updated_at: string
          usdt_address: string | null
          usdt_network: string | null
          website_link: string | null
          welcome_message: string
        }
        Insert: {
          admin_chat_id?: string
          broadcast_channel_id?: string | null
          browse_label?: string
          btc_address?: string
          channel_link?: string | null
          free_trial_requests?: number
          id?: boolean
          ltc_address?: string | null
          required_channel_id?: string | null
          sync_secret?: string | null
          updated_at?: string
          usdt_address?: string | null
          usdt_network?: string | null
          website_link?: string | null
          welcome_message?: string
        }
        Update: {
          admin_chat_id?: string
          broadcast_channel_id?: string | null
          browse_label?: string
          btc_address?: string
          channel_link?: string | null
          free_trial_requests?: number
          id?: boolean
          ltc_address?: string | null
          required_channel_id?: string | null
          sync_secret?: string | null
          updated_at?: string
          usdt_address?: string | null
          usdt_network?: string | null
          website_link?: string | null
          welcome_message?: string
        }
        Relationships: []
      }
      api_endpoints: {
        Row: {
          command_name: string
          cost_per_request: number
          created_at: string
          description: string
          enabled: boolean
          id: string
          method: string
          name: string
          param_names: string
          path: string
          provider_id: string
          requires_membership: boolean
        }
        Insert: {
          command_name: string
          cost_per_request?: number
          created_at?: string
          description?: string
          enabled?: boolean
          id?: string
          method?: string
          name: string
          param_names?: string
          path: string
          provider_id: string
          requires_membership?: boolean
        }
        Update: {
          command_name?: string
          cost_per_request?: number
          created_at?: string
          description?: string
          enabled?: boolean
          id?: string
          method?: string
          name?: string
          param_names?: string
          path?: string
          provider_id?: string
          requires_membership?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "api_endpoints_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "api_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      api_providers: {
        Row: {
          auth_header_name: string | null
          auth_query_param: string | null
          auth_type: string
          base_url: string
          created_at: string
          enabled: boolean
          id: string
          name: string
          secret_value: string | null
        }
        Insert: {
          auth_header_name?: string | null
          auth_query_param?: string | null
          auth_type?: string
          base_url: string
          created_at?: string
          enabled?: boolean
          id?: string
          name: string
          secret_value?: string | null
        }
        Update: {
          auth_header_name?: string | null
          auth_query_param?: string | null
          auth_type?: string
          base_url?: string
          created_at?: string
          enabled?: boolean
          id?: string
          name?: string
          secret_value?: string | null
        }
        Relationships: []
      }
      api_request_logs: {
        Row: {
          charged_usd: number
          cost_usd: number
          created_at: string
          dedupe_day: string
          dedupe_key: string
          duration_ms: number | null
          endpoint_id: string
          error: string | null
          id: string
          ok: boolean
          params: Json
          response_excerpt: string | null
          status_code: number | null
          used_trial: boolean
          user_id: string
        }
        Insert: {
          charged_usd?: number
          cost_usd?: number
          created_at?: string
          dedupe_day?: string
          dedupe_key: string
          duration_ms?: number | null
          endpoint_id: string
          error?: string | null
          id?: string
          ok?: boolean
          params?: Json
          response_excerpt?: string | null
          status_code?: number | null
          used_trial?: boolean
          user_id: string
        }
        Update: {
          charged_usd?: number
          cost_usd?: number
          created_at?: string
          dedupe_day?: string
          dedupe_key?: string
          duration_ms?: number | null
          endpoint_id?: string
          error?: string | null
          id?: string
          ok?: boolean
          params?: Json
          response_excerpt?: string | null
          status_code?: number | null
          used_trial?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_request_logs_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "api_endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_request_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      available_bins: {
        Row: {
          active: boolean
          bank: string | null
          bin: string
          brand: string | null
          card_type: string | null
          country: string | null
          created_at: string
          id: string
          level: string | null
          notes: string | null
          price_usd: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          bank?: string | null
          bin: string
          brand?: string | null
          card_type?: string | null
          country?: string | null
          created_at?: string
          id?: string
          level?: string | null
          notes?: string | null
          price_usd?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          bank?: string | null
          bin?: string
          brand?: string | null
          card_type?: string | null
          country?: string | null
          created_at?: string
          id?: string
          level?: string | null
          notes?: string | null
          price_usd?: number
          updated_at?: string
        }
        Relationships: []
      }
      bot_users: {
        Row: {
          balance_usd: number
          blocked: boolean
          created_at: string
          first_name: string | null
          id: string
          last_bin: string | null
          pending_coin: string | null
          pending_endpoint_id: string | null
          state: Database["public"]["Enums"]["bot_user_state"]
          telegram_id: number
          updated_at: string
          username: string | null
        }
        Insert: {
          balance_usd?: number
          blocked?: boolean
          created_at?: string
          first_name?: string | null
          id?: string
          last_bin?: string | null
          pending_coin?: string | null
          pending_endpoint_id?: string | null
          state?: Database["public"]["Enums"]["bot_user_state"]
          telegram_id: number
          updated_at?: string
          username?: string | null
        }
        Update: {
          balance_usd?: number
          blocked?: boolean
          created_at?: string
          first_name?: string | null
          id?: string
          last_bin?: string | null
          pending_coin?: string | null
          pending_endpoint_id?: string | null
          state?: Database["public"]["Enums"]["bot_user_state"]
          telegram_id?: number
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          created_at: string
          id: string
          product_id: string
          quantity: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          quantity?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          active: boolean
          created_at: string
          external_id: string | null
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          created_at?: string
          external_id?: string | null
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          external_id?: string | null
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          admin_reply: string | null
          created_at: string
          forwarded: boolean
          id: string
          message: string
          replied_at: string | null
          user_id: string
        }
        Insert: {
          admin_reply?: string | null
          created_at?: string
          forwarded?: boolean
          id?: string
          message: string
          replied_at?: string | null
          user_id: string
        }
        Update: {
          admin_reply?: string | null
          created_at?: string
          forwarded?: boolean
          id?: string
          message?: string
          replied_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      deposits: {
        Row: {
          amount_btc: number | null
          amount_usd: number | null
          approved_at: string | null
          coin: string
          created_at: string
          id: string
          note: string | null
          status: Database["public"]["Enums"]["deposit_status"]
          tx_hash: string
          user_id: string
        }
        Insert: {
          amount_btc?: number | null
          amount_usd?: number | null
          approved_at?: string | null
          coin?: string
          created_at?: string
          id?: string
          note?: string | null
          status?: Database["public"]["Enums"]["deposit_status"]
          tx_hash: string
          user_id: string
        }
        Update: {
          amount_btc?: number | null
          amount_usd?: number | null
          approved_at?: string | null
          coin?: string
          created_at?: string
          id?: string
          note?: string | null
          status?: Database["public"]["Enums"]["deposit_status"]
          tx_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      endpoint_usage: {
        Row: {
          endpoint_id: string
          last_used_at: string | null
          requests: number
          total_cost: number
          trials_used: number
          user_id: string
        }
        Insert: {
          endpoint_id: string
          last_used_at?: string | null
          requests?: number
          total_cost?: number
          trials_used?: number
          user_id: string
        }
        Update: {
          endpoint_id?: string
          last_used_at?: string | null
          requests?: number
          total_cost?: number
          trials_used?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "endpoint_usage_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "api_endpoints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "endpoint_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_card_codes: {
        Row: {
          code: string
          created_at: string
          delivered_at: string | null
          id: string
          order_id: string | null
          product_id: string
          status: Database["public"]["Enums"]["stock_status"]
        }
        Insert: {
          code: string
          created_at?: string
          delivered_at?: string | null
          id?: string
          order_id?: string | null
          product_id: string
          status?: Database["public"]["Enums"]["stock_status"]
        }
        Update: {
          code?: string
          created_at?: string
          delivered_at?: string | null
          id?: string
          order_id?: string | null
          product_id?: string
          status?: Database["public"]["Enums"]["stock_status"]
        }
        Relationships: [
          {
            foreignKeyName: "gift_card_codes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          bin: string | null
          created_at: string
          delivered_code: string | null
          fulfilled_at: string | null
          id: string
          price_usd: number
          product_id: string
          status: Database["public"]["Enums"]["order_status"]
          user_id: string
        }
        Insert: {
          bin?: string | null
          created_at?: string
          delivered_code?: string | null
          fulfilled_at?: string | null
          id?: string
          price_usd: number
          product_id: string
          status?: Database["public"]["Enums"]["order_status"]
          user_id: string
        }
        Update: {
          bin?: string | null
          created_at?: string
          delivered_code?: string | null
          fulfilled_at?: string | null
          id?: string
          price_usd?: number
          product_id?: string
          status?: Database["public"]["Enums"]["order_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          active: boolean
          address: string
          created_at: string
          id: string
          instructions: string | null
          name: string
          network: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          address?: string
          created_at?: string
          id?: string
          instructions?: string | null
          name: string
          network?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string
          created_at?: string
          id?: string
          instructions?: string | null
          name?: string
          network?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          active: boolean
          bin: string | null
          category_id: string
          created_at: string
          description: string | null
          external_id: string | null
          id: string
          name: string
          price_usd: number
        }
        Insert: {
          active?: boolean
          bin?: string | null
          category_id: string
          created_at?: string
          description?: string | null
          external_id?: string | null
          id?: string
          name: string
          price_usd: number
        }
        Update: {
          active?: boolean
          bin?: string | null
          category_id?: string
          created_at?: string
          description?: string | null
          external_id?: string | null
          id?: string
          name?: string
          price_usd?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      prospect_events: {
        Row: {
          created_at: string
          detail: string
          event: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          detail?: string
          event: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: string
          event?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prospect_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          approved: boolean
          comment: string
          created_at: string
          id: string
          product_id: string | null
          rating: number
          updated_at: string
          user_id: string
        }
        Insert: {
          approved?: boolean
          comment?: string
          created_at?: string
          id?: string
          product_id?: string | null
          rating?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          approved?: boolean
          comment?: string
          created_at?: string
          id?: string
          product_id?: string | null
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscribers: {
        Row: {
          created_at: string
          first_name: string | null
          id: string
          telegram_id: number
          username: string | null
        }
        Insert: {
          created_at?: string
          first_name?: string | null
          id?: string
          telegram_id: number
          username?: string | null
        }
        Update: {
          created_at?: string
          first_name?: string | null
          id?: string
          telegram_id?: number
          username?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_endpoint_request: {
        Args: {
          p_cost: number
          p_dedupe_key: string
          p_endpoint: string
          p_trial_limit: number
          p_user: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      release_endpoint_request: {
        Args: { p_log_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin"
      bot_user_state:
        | "idle"
        | "awaiting_tx"
        | "awaiting_contact"
        | "awaiting_bin"
        | "awaiting_review"
        | "awaiting_endpoint"
      deposit_status: "pending" | "approved" | "rejected"
      order_status: "pending" | "fulfilled" | "cancelled"
      stock_status: "available" | "reserved" | "delivered"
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
      app_role: ["admin"],
      bot_user_state: [
        "idle",
        "awaiting_tx",
        "awaiting_contact",
        "awaiting_bin",
        "awaiting_review",
        "awaiting_endpoint",
      ],
      deposit_status: ["pending", "approved", "rejected"],
      order_status: ["pending", "fulfilled", "cancelled"],
      stock_status: ["available", "reserved", "delivered"],
    },
  },
} as const
