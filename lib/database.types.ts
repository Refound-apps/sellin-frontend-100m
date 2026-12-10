export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_error_logs: {
        Row: {
          created_at: string
          error_type: string | null
          id: number
          message: string
          metadata: Json | null
          path: string | null
          resolved: boolean
          resolved_at: string | null
          source: string
          status_code: number | null
          user_email: string | null
        }
        Insert: {
          created_at?: string
          error_type?: string | null
          id?: number
          message: string
          metadata?: Json | null
          path?: string | null
          resolved?: boolean
          resolved_at?: string | null
          source: string
          status_code?: number | null
          user_email?: string | null
        }
        Update: {
          created_at?: string
          error_type?: string | null
          id?: number
          message?: string
          metadata?: Json | null
          path?: string | null
          resolved?: boolean
          resolved_at?: string | null
          source?: string
          status_code?: number | null
          user_email?: string | null
        }
        Relationships: []
      }
      credential_pg: {
        Row: {
          bazos_bkod: string | null
          bazos_email: string | null
          bazos_name: string | null
          bazos_password: string | null
          bazos_rewrite: boolean | null
          bazos_sk_bkod: string | null
          bazos_top_max: number | null
          budibase_user_id: string | null
          created_at: string | null
          email: string
          facebook_cuser: string | null
          facebook_email: string | null
          facebook_password: string | null
          facebook_xs: string | null
          id: number
          location: string | null
          proxy_ip: string | null
          proxy_ip_sbazar: string | null
          role: string
          sbazar_cookie_ds: string | null
          sbazar_email: string | null
          sbazar_password: string | null
          sbazar_profile: string | null
          status_cz: string | null
          status_sk: string | null
          telephone1: string | null
          telephone2: string | null
          tier: string | null
          user_id: string | null
          zipcode: number | null
          zipcode_sk: string | null
        }
        Insert: {
          bazos_bkod?: string | null
          bazos_email?: string | null
          bazos_name?: string | null
          bazos_password?: string | null
          bazos_rewrite?: boolean | null
          bazos_sk_bkod?: string | null
          bazos_top_max?: number | null
          budibase_user_id?: string | null
          created_at?: string | null
          email: string
          facebook_cuser?: string | null
          facebook_email?: string | null
          facebook_password?: string | null
          facebook_xs?: string | null
          id?: number
          location?: string | null
          proxy_ip?: string | null
          proxy_ip_sbazar?: string | null
          role?: string
          sbazar_cookie_ds?: string | null
          sbazar_email?: string | null
          sbazar_password?: string | null
          sbazar_profile?: string | null
          status_cz?: string | null
          status_sk?: string | null
          telephone1?: string | null
          telephone2?: string | null
          tier?: string | null
          user_id?: string | null
          zipcode?: number | null
          zipcode_sk?: string | null
        }
        Update: {
          bazos_bkod?: string | null
          bazos_email?: string | null
          bazos_name?: string | null
          bazos_password?: string | null
          bazos_rewrite?: boolean | null
          bazos_sk_bkod?: string | null
          bazos_top_max?: number | null
          budibase_user_id?: string | null
          created_at?: string | null
          email?: string
          facebook_cuser?: string | null
          facebook_email?: string | null
          facebook_password?: string | null
          facebook_xs?: string | null
          id?: number
          location?: string | null
          proxy_ip?: string | null
          proxy_ip_sbazar?: string | null
          role?: string
          sbazar_cookie_ds?: string | null
          sbazar_email?: string | null
          sbazar_password?: string | null
          sbazar_profile?: string | null
          status_cz?: string | null
          status_sk?: string | null
          telephone1?: string | null
          telephone2?: string | null
          tier?: string | null
          user_id?: string | null
          zipcode?: number | null
          zipcode_sk?: string | null
        }
        Relationships: []
      }
      offer_detail_pg: {
        Row: {
          "auto id": number
          autorenew: boolean | null
          autorenew_freq: string | null
          bb_email_od: string | null
          bb_marketplace_id: string | null
          bb_offer_id: string | null
          condition: string | null
          date: string | null
          last_date_renewed: string | null
          link: string | null
          next_date_renew: string | null
        }
        Insert: {
          "auto id"?: number
          autorenew?: boolean | null
          autorenew_freq?: string | null
          bb_email_od?: string | null
          bb_marketplace_id?: string | null
          bb_offer_id?: string | null
          condition?: string | null
          date?: string | null
          last_date_renewed?: string | null
          link?: string | null
          next_date_renew?: string | null
        }
        Update: {
          "auto id"?: number
          autorenew?: boolean | null
          autorenew_freq?: string | null
          bb_email_od?: string | null
          bb_marketplace_id?: string | null
          bb_offer_id?: string | null
          condition?: string | null
          date?: string | null
          last_date_renewed?: string | null
          link?: string | null
          next_date_renew?: string | null
        }
        Relationships: []
      }
      offer_pg: {
        Row: {
          "auto id": number
          autorenew_freq: string | null
          autorenewal: boolean | null
          autotop: boolean | null
          bb_email: string | null
          bb_id: string | null
          created_at: string | null
          description: string | null
          eshop_product_id: string | null
          location: string | null
          preview_image: string | null
          image2: string | null
          image3: string | null
          image4: string | null
          image5: string | null
          image6: string | null
          image7: string | null
          image8: string | null
          image9: string | null
          image10: string | null
          image11: string | null
          image12: string | null
          image13: string | null
          image14: string | null
          image15: string | null
          image16: string | null
          image17: string | null
          image18: string | null
          image19: string | null
          image20: string | null
          price: number | null
          state: string | null
          title: string | null
          zipcode: number | null
        }
        Insert: {
          "auto id"?: number
          autorenew_freq?: string | null
          autorenewal?: boolean | null
          autotop?: boolean | null
          bb_email?: string | null
          bb_id?: string | null
          created_at?: string | null
          description?: string | null
          eshop_product_id?: string | null
          location?: string | null
          preview_image?: string | null
          image2?: string | null
          image3?: string | null
          image4?: string | null
          image5?: string | null
          image6?: string | null
          image7?: string | null
          image8?: string | null
          image9?: string | null
          image10?: string | null
          image11?: string | null
          image12?: string | null
          image13?: string | null
          image14?: string | null
          image15?: string | null
          image16?: string | null
          image17?: string | null
          image18?: string | null
          image19?: string | null
          image20?: string | null
          price?: number | null
          state?: string | null
          title?: string | null
          zipcode?: number | null
        }
        Update: {
          "auto id"?: number
          autorenew_freq?: string | null
          autorenewal?: boolean | null
          autotop?: boolean | null
          bb_email?: string | null
          bb_id?: string | null
          created_at?: string | null
          description?: string | null
          eshop_product_id?: string | null
          location?: string | null
          preview_image?: string | null
          image2?: string | null
          image3?: string | null
          image4?: string | null
          image5?: string | null
          image6?: string | null
          image7?: string | null
          image8?: string | null
          image9?: string | null
          image10?: string | null
          image11?: string | null
          image12?: string | null
          image13?: string | null
          image14?: string | null
          image15?: string | null
          image16?: string | null
          image17?: string | null
          image18?: string | null
          image19?: string | null
          image20?: string | null
          price?: number | null
          state?: string | null
          title?: string | null
          zipcode?: number | null
        }
        Relationships: []
      }
      proxy: {
        Row: {
          bb_email: string | null
          id: number
          ip: string
          used: boolean | null
        }
        Insert: {
          bb_email?: string | null
          id?: number
          ip: string
          used?: boolean | null
        }
        Update: {
          bb_email?: string | null
          id?: number
          ip?: string
          used?: boolean | null
        }
        Relationships: []
      }
      proxy_health: {
        Row: {
          ip: string
          status: string
          bazos_cz_status: string | null
          bazos_sk_status: string | null
          sbazar_status: string | null
          blocked_platforms: string[]
          last_checked_at: string | null
          last_ok_at: string | null
          last_error: string | null
          check_details: Json
          replaced_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          ip: string
          status?: string
          bazos_cz_status?: string | null
          bazos_sk_status?: string | null
          sbazar_status?: string | null
          blocked_platforms?: string[]
          last_checked_at?: string | null
          last_ok_at?: string | null
          last_error?: string | null
          check_details?: Json
          replaced_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          ip?: string
          status?: string
          bazos_cz_status?: string | null
          bazos_sk_status?: string | null
          sbazar_status?: string | null
          blocked_platforms?: string[]
          last_checked_at?: string | null
          last_ok_at?: string | null
          last_error?: string | null
          check_details?: Json
          replaced_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      scraper_tasks: {
        Row: {
          bb_email: string | null
          completed_at: string | null
          created_at: string | null
          error: string | null
          id: string
          marketplace: string | null
          max_retries: number | null
          offer_id: number | null
          payload: Json
          priority: number | null
          result: Json | null
          retry_count: number | null
          scheduled_at: string | null
          started_at: string | null
          status: string
          type: string
        }
        Insert: {
          bb_email?: string | null
          completed_at?: string | null
          created_at?: string | null
          error?: string | null
          id?: string
          marketplace?: string | null
          max_retries?: number | null
          offer_id?: number | null
          payload?: Json
          priority?: number | null
          result?: Json | null
          retry_count?: number | null
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          type: string
        }
        Update: {
          bb_email?: string | null
          completed_at?: string | null
          created_at?: string | null
          error?: string | null
          id?: string
          marketplace?: string | null
          max_retries?: number | null
          offer_id?: number | null
          payload?: Json
          priority?: number | null
          result?: Json | null
          retry_count?: number | null
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          type?: string
        }
        Relationships: []
      }
      voucher: {
        Row: {
          bb_email: string | null
          created_at: string | null
          id: number
          is_valid: boolean | null
          used: boolean | null
          value: string
        }
        Insert: {
          bb_email?: string | null
          created_at?: string | null
          id?: number
          is_valid?: boolean | null
          used?: boolean | null
          value: string
        }
        Update: {
          bb_email?: string | null
          created_at?: string | null
          id?: number
          is_valid?: boolean | null
          used?: boolean | null
          value?: string
        }
        Relationships: []
      }
      offer_templates: {
        Row: {
          id: string
          user_id: string
          name: string
          payload: Record<string, unknown>
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name?: string
          payload?: Record<string, unknown>
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          payload?: Record<string, unknown>
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      shops: {
        Row: {
          id: string
          user_id: string | null
          owner_email: string
          slug: string
          custom_domain: string | null
          is_active: boolean
          linked_credential_emails: string[]
          shop_name: string
          tagline: string | null
          phone: string | null
          phone_href: string | null
          email: string | null
          owner_name: string | null
          ico: string | null
          address_line: string | null
          address_city: string | null
          region: string | null
          opening_hours: string | null
          shipping_price: string | null
          shipping_price_tires: string | null
          shipping_price_rims: string | null
          map_link: string | null
          google_maps_link: string | null
          caravan_url: string | null
          template_id: string
          primary_color: string | null
          logo_url: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          owner_email: string
          slug: string
          custom_domain?: string | null
          is_active?: boolean
          linked_credential_emails?: string[]
          shop_name: string
          tagline?: string | null
          phone?: string | null
          phone_href?: string | null
          email?: string | null
          owner_name?: string | null
          ico?: string | null
          address_line?: string | null
          address_city?: string | null
          region?: string | null
          opening_hours?: string | null
          shipping_price?: string | null
          shipping_price_tires?: string | null
          shipping_price_rims?: string | null
          map_link?: string | null
          google_maps_link?: string | null
          caravan_url?: string | null
          template_id?: string
          primary_color?: string | null
          logo_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          owner_email?: string
          slug?: string
          custom_domain?: string | null
          is_active?: boolean
          linked_credential_emails?: string[]
          shop_name?: string
          tagline?: string | null
          phone?: string | null
          phone_href?: string | null
          email?: string | null
          owner_name?: string | null
          ico?: string | null
          address_line?: string | null
          address_city?: string | null
          region?: string | null
          opening_hours?: string | null
          shipping_price?: string | null
          shipping_price_tires?: string | null
          shipping_price_rims?: string | null
          map_link?: string | null
          google_maps_link?: string | null
          caravan_url?: string | null
          template_id?: string
          primary_color?: string | null
          logo_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_reservations: {
        Row: {
          id: string
          shop_id: string
          offer_id: string | null
          offer_title: string | null
          offer_price: number | null
          customer_name: string | null
          customer_email: string | null
          customer_phone: string
          customer_address: string | null
          pickup: string | null
          note: string | null
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          shop_id: string
          offer_id?: string | null
          offer_title?: string | null
          offer_price?: number | null
          customer_name?: string | null
          customer_email?: string | null
          customer_phone: string
          customer_address?: string | null
          pickup?: string | null
          note?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          shop_id?: string
          offer_id?: string | null
          offer_title?: string | null
          offer_price?: number | null
          customer_name?: string | null
          customer_email?: string | null
          customer_phone?: string
          customer_address?: string | null
          pickup?: string | null
          note?: string | null
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'shop_reservations_shop_id_fkey'
            columns: ['shop_id']
            isOneToOne: false
            referencedRelation: 'shops'
            referencedColumns: ['id']
          },
        ]
      }
      shop_visit_daily: {
        Row: {
          shop_id: string
          day: string
          visits: number
          created_at: string
          updated_at: string
        }
        Insert: {
          shop_id: string
          day: string
          visits?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          shop_id?: string
          day?: string
          visits?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'shop_visit_daily_shop_id_fkey'
            columns: ['shop_id']
            isOneToOne: false
            referencedRelation: 'shops'
            referencedColumns: ['id']
          },
        ]
      }
      prodejomat_visit_daily: {
        Row: {
          day: string
          visits: number
          created_at: string
          updated_at: string
        }
        Insert: {
          day: string
          visits?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          day?: string
          visits?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      cron_jobs: {
        Row: {
          id: string
          name: string
          description: string | null
          is_active: boolean
          trigger_type: string
          schedule_cron: string
          schedule_preset: string | null
          schedule_human: string | null
          action_type: string
          target_emails: string[]
          max_items: number
          settings: Json
          last_run_at: string | null
          last_run_status: string | null
          last_run_message: string | null
          last_run_duration_ms: number | null
          next_run_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          description?: string | null
          is_active?: boolean
          trigger_type?: string
          schedule_cron?: string
          schedule_preset?: string | null
          schedule_human?: string | null
          action_type: string
          target_emails?: string[]
          max_items?: number
          settings?: Json
          last_run_at?: string | null
          last_run_status?: string | null
          last_run_message?: string | null
          last_run_duration_ms?: number | null
          next_run_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          is_active?: boolean
          trigger_type?: string
          schedule_cron?: string
          schedule_preset?: string | null
          schedule_human?: string | null
          action_type?: string
          target_emails?: string[]
          max_items?: number
          settings?: Json
          last_run_at?: string | null
          last_run_status?: string | null
          last_run_message?: string | null
          last_run_duration_ms?: number | null
          next_run_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      cron_job_logs: {
        Row: {
          id: string
          job_id: string
          job_name: string
          action_type: string
          triggered_by: string
          status: string
          started_at: string
          finished_at: string | null
          duration_ms: number | null
          processed_count: number
          message: string | null
          details: Json
          created_at: string
        }
        Insert: {
          id?: string
          job_id: string
          job_name: string
          action_type: string
          triggered_by?: string
          status: string
          started_at?: string
          finished_at?: string | null
          duration_ms?: number | null
          processed_count?: number
          message?: string | null
          details?: Json
          created_at?: string
        }
        Update: {
          id?: string
          job_id?: string
          job_name?: string
          action_type?: string
          triggered_by?: string
          status?: string
          started_at?: string
          finished_at?: string | null
          duration_ms?: number | null
          processed_count?: number
          message?: string | null
          details?: Json
          created_at?: string
        }
        Relationships: []
      }
      crm_leads: {
        Row: {
          id: number
          name: string
          company_name: string | null
          contact_person: string | null
          phone: string | null
          email: string | null
          website: string | null
          bazos_url: string | null
          bazos_phone_id: string | null
          category: string
          source: string
          stage: string
          tier: number | null
          notes: string | null
          response: string | null
          first_call_date: string | null
          onboarding_date: string | null
          offers_count: number | null
          location: string | null
          tags: string[] | null
          origin_sheets: string[] | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: number
          name: string
          company_name?: string | null
          contact_person?: string | null
          phone?: string | null
          email?: string | null
          website?: string | null
          bazos_url?: string | null
          bazos_phone_id?: string | null
          category?: string
          source?: string
          stage?: string
          tier?: number | null
          notes?: string | null
          response?: string | null
          first_call_date?: string | null
          onboarding_date?: string | null
          offers_count?: number | null
          location?: string | null
          tags?: string[] | null
          origin_sheets?: string[] | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: number
          name?: string
          company_name?: string | null
          contact_person?: string | null
          phone?: string | null
          email?: string | null
          website?: string | null
          bazos_url?: string | null
          bazos_phone_id?: string | null
          category?: string
          source?: string
          stage?: string
          tier?: number | null
          notes?: string | null
          response?: string | null
          first_call_date?: string | null
          onboarding_date?: string | null
          offers_count?: number | null
          location?: string | null
          tags?: string[] | null
          origin_sheets?: string[] | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      offer_category: {
        Row: {
          bazos: string | null
          bazossk: string | null
          created_at: string | null
          facebook: string | null
          id: number
          name: string | null
          sbazar: string | null
          section: string | null
        }
        Insert: {
          bazos?: string | null
          bazossk?: string | null
          created_at?: string | null
          facebook?: string | null
          id?: number
          name?: string | null
          sbazar?: string | null
          section?: string | null
        }
        Update: {
          bazos?: string | null
          bazossk?: string | null
          created_at?: string | null
          facebook?: string | null
          id?: number
          name?: string | null
          sbazar?: string | null
          section?: string | null
        }
        Relationships: []
      }
      offer_drafts: {
        Row: {
          autorenew_freq: string
          batch_id: string | null
          bb_email: string
          category_id: number | null
          condition_notes: string | null
          created_at: string
          description: string | null
          error_message: string | null
          grading_grade: string | null
          grading_label: string | null
          id: string
          images: Json
          location: string | null
          marketplace: Json
          needs_check: Json
          parameters: Json
          price: number | null
          price_agreement: boolean
          price_comparables: Json
          price_unit: string
          published_offer_bb_id: string | null
          status: string
          title: string | null
          updated_at: string
          user_id: string
          vertical: string | null
          voice_transcript: string | null
          zipcode: string | null
        }
        Insert: {
          autorenew_freq?: string
          batch_id?: string | null
          bb_email: string
          category_id?: number | null
          condition_notes?: string | null
          created_at?: string
          description?: string | null
          error_message?: string | null
          grading_grade?: string | null
          grading_label?: string | null
          id?: string
          images?: Json
          location?: string | null
          marketplace?: Json
          needs_check?: Json
          parameters?: Json
          price?: number | null
          price_agreement?: boolean
          price_comparables?: Json
          price_unit?: string
          published_offer_bb_id?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          user_id: string
          vertical?: string | null
          voice_transcript?: string | null
          zipcode?: string | null
        }
        Update: {
          autorenew_freq?: string
          batch_id?: string | null
          bb_email?: string
          category_id?: number | null
          condition_notes?: string | null
          created_at?: string
          description?: string | null
          error_message?: string | null
          grading_grade?: string | null
          grading_label?: string | null
          id?: string
          images?: Json
          location?: string | null
          marketplace?: Json
          needs_check?: Json
          parameters?: Json
          price?: number | null
          price_agreement?: boolean
          price_comparables?: Json
          price_unit?: string
          published_offer_bb_id?: string | null
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string
          vertical?: string | null
          voice_transcript?: string | null
          zipcode?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_current_user_role: { Args: never; Returns: string }
      get_price_comparables: {
        Args: {
          max_rows?: number
          preferred_email?: string | null
          search_terms: string[]
        }
        Returns: {
          is_own: boolean
          price: number
          title: string
        }[]
      }
      increment_shop_visit: { Args: { p_shop_id: string }; Returns: undefined }
      increment_prodejomat_visit: { Args: never; Returns: undefined }
      get_crm_stats: { Args: never; Returns: Json }
      get_crm_daily_worklist: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_bucket?: string | null
          p_search?: string | null
        }
        Returns: Json
      }
      is_caller_admin: { Args: never; Returns: boolean }
      get_caller_allowed_emails: { Args: never; Returns: string[] }
      get_app_offers: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search_tokens?: string[] | null
          p_phone_digits?: string | null
          p_emails?: string[] | null
          p_exact_bb_email?: string[] | null
        }
        Returns: Json
      }
      get_app_offer_by_id: {
        Args: { p_id: number }
        Returns: Json
      }
      get_app_offer_details: {
        Args: { p_bb_offer_id: string }
        Returns: Json
      }
      get_shop_offers: {
        Args: {
          p_emails: string[]
          p_limit?: number
          p_offset?: number
          p_search_tokens?: string[] | null
          p_type?: string | null
          p_season?: string | null
          p_width?: string | null
          p_profile?: string | null
          p_rim?: string | null
          p_brand?: string | null
          p_pcd?: string | null
          p_sort?: string | null
        }
        Returns: Json
      }
      get_shop_offer_by_id: {
        Args: { p_id: number }
        Returns: Json
      }
      get_admin_transactions: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search_tokens?: string[] | null
          p_marketplace?: string | null
          p_condition?: string | null
          p_autorenew?: string | null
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
}
