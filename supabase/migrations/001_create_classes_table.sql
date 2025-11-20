-- Create classes table for classroom management
CREATE TABLE IF NOT EXISTS classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  class_code TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#4285F4',
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT classes_name_length CHECK (char_length(name) >= 1 AND char_length(name) <= 200),
  CONSTRAINT classes_teacher_name_length CHECK (char_length(teacher_name) >= 1 AND char_length(teacher_name) <= 200),
  CONSTRAINT classes_class_code_length CHECK (char_length(class_code) >= 4 AND char_length(class_code) <= 20),
  CONSTRAINT classes_color_format CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

-- Create index on class_code for fast lookups
CREATE INDEX IF NOT EXISTS idx_classes_class_code ON classes(class_code);

-- Create index on created_by for user queries
CREATE INDEX IF NOT EXISTS idx_classes_created_by ON classes(created_by);

-- Create index on created_at for sorting
CREATE INDEX IF NOT EXISTS idx_classes_created_at ON classes(created_at DESC);

-- Enable Row Level Security
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view all classes (for now, can be restricted later)
CREATE POLICY "Users can view all classes"
  ON classes
  FOR SELECT
  USING (true);

-- Policy: Users can only create classes for themselves
CREATE POLICY "Users can create their own classes"
  ON classes
  FOR INSERT
  WITH CHECK (auth.uid() = created_by);

-- Policy: Users can only update their own classes
CREATE POLICY "Users can update their own classes"
  ON classes
  FOR UPDATE
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- Policy: Users can only delete their own classes
CREATE POLICY "Users can delete their own classes"
  ON classes
  FOR DELETE
  USING (auth.uid() = created_by);

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at on class updates
CREATE TRIGGER update_classes_updated_at
  BEFORE UPDATE ON classes
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Add comment to table
COMMENT ON TABLE classes IS 'Stores classroom information including name, teacher, subject, and class code';

