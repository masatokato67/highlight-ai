export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          plan_type: 'free' | 'premium'
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          plan_type?: 'free' | 'premium'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          plan_type?: 'free' | 'premium'
          created_at?: string
          updated_at?: string
        }
      }
      projects: {
        Row: {
          id: string
          user_id: string
          title: string
          description: string | null
          original_video_url: string | null
          thumbnail_url: string | null
          status: 'uploading' | 'analyzing' | 'ready' | 'error'
          duration_seconds: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          description?: string | null
          original_video_url?: string | null
          thumbnail_url?: string | null
          status?: 'uploading' | 'analyzing' | 'ready' | 'error'
          duration_seconds?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          description?: string | null
          original_video_url?: string | null
          thumbnail_url?: string | null
          status?: 'uploading' | 'analyzing' | 'ready' | 'error'
          duration_seconds?: number | null
          created_at?: string
          updated_at?: string
        }
      }
      detected_persons: {
        Row: {
          id: string
          project_id: string
          person_label: string
          thumbnail_url: string | null
          appearance_count: number
          total_duration_seconds: number
          tracking_data: Json
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          person_label: string
          thumbnail_url?: string | null
          appearance_count?: number
          total_duration_seconds?: number
          tracking_data?: Json
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          person_label?: string
          thumbnail_url?: string | null
          appearance_count?: number
          total_duration_seconds?: number
          tracking_data?: Json
          created_at?: string
        }
      }
      highlights: {
        Row: {
          id: string
          project_id: string
          person_id: string | null
          title: string
          output_video_url: string | null
          duration_seconds: number | null
          clips: Json
          bgm_url: string | null
          status: 'generating' | 'ready' | 'error'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          person_id?: string | null
          title: string
          output_video_url?: string | null
          duration_seconds?: number | null
          clips?: Json
          bgm_url?: string | null
          status?: 'generating' | 'ready' | 'error'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          person_id?: string | null
          title?: string
          output_video_url?: string | null
          duration_seconds?: number | null
          clips?: Json
          bgm_url?: string | null
          status?: 'generating' | 'ready' | 'error'
          created_at?: string
          updated_at?: string
        }
      }
    }
  }
}

// Helper types
export type Profile = Database['public']['Tables']['profiles']['Row']
export type Project = Database['public']['Tables']['projects']['Row']
export type DetectedPerson = Database['public']['Tables']['detected_persons']['Row']
export type Highlight = Database['public']['Tables']['highlights']['Row']

// Tracking data structure
export interface TrackingSegment {
  start_time: number
  end_time: number
  bounding_box?: {
    x: number
    y: number
    width: number
    height: number
  }
}

// Clip structure for highlights
export interface Clip {
  start_time: number
  end_time: number
  effect?: 'zoom' | 'spotlight' | 'none'
}
