-- Supabase Schema for HighlightAI
-- Run this in your Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Profiles table (extends Supabase Auth users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  plan_type TEXT DEFAULT 'free' CHECK (plan_type IN ('free', 'premium')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Projects table
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  original_video_url TEXT,
  thumbnail_url TEXT,
  status TEXT DEFAULT 'uploading' CHECK (status IN ('uploading', 'analyzing', 'ready', 'error')),
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Detected persons table
CREATE TABLE detected_persons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  person_label TEXT NOT NULL,
  thumbnail_url TEXT,
  appearance_count INTEGER DEFAULT 0,
  total_duration_seconds INTEGER DEFAULT 0,
  tracking_data JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Highlights table
CREATE TABLE highlights (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  person_id UUID REFERENCES detected_persons(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  output_video_url TEXT,
  duration_seconds INTEGER,
  clips JSONB DEFAULT '[]'::jsonb,
  bgm_url TEXT,
  status TEXT DEFAULT 'generating' CHECK (status IN ('generating', 'ready', 'error')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_projects_user_id ON projects(user_id);
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_detected_persons_project_id ON detected_persons(project_id);
CREATE INDEX idx_highlights_project_id ON highlights(project_id);
CREATE INDEX idx_highlights_person_id ON highlights(person_id);

-- Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE detected_persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE highlights ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- Projects policies
CREATE POLICY "Users can view own projects" ON projects
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own projects" ON projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects" ON projects
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects" ON projects
  FOR DELETE USING (auth.uid() = user_id);

-- Detected persons policies
CREATE POLICY "Users can view detected persons in own projects" ON detected_persons
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM projects WHERE projects.id = detected_persons.project_id AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create detected persons in own projects" ON detected_persons
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects WHERE projects.id = detected_persons.project_id AND projects.user_id = auth.uid()
    )
  );

-- Highlights policies
CREATE POLICY "Users can view highlights in own projects" ON highlights
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM projects WHERE projects.id = highlights.project_id AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create highlights in own projects" ON highlights
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects WHERE projects.id = highlights.project_id AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update highlights in own projects" ON highlights
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM projects WHERE projects.id = highlights.project_id AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete highlights in own projects" ON highlights
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM projects WHERE projects.id = highlights.project_id AND projects.user_id = auth.uid()
    )
  );

-- Function to create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger for new user signup
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_highlights_updated_at
  BEFORE UPDATE ON highlights
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Storage bucket for videos (run in Supabase Dashboard > Storage)
-- Create a bucket named "videos" with the following settings:
-- - Public: false
-- - File size limit: 2GB
-- - Allowed MIME types: video/mp4, video/quicktime, video/x-msvideo
