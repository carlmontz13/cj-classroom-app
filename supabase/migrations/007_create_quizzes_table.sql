-- Create quizzes table for AI-generated quizzes from class materials
CREATE TABLE IF NOT EXISTS quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES class_materials(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  
  -- Quiz configuration
  number_of_questions INTEGER NOT NULL CHECK (number_of_questions > 0 AND number_of_questions <= 20),
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  question_types JSONB NOT NULL DEFAULT '[]'::jsonb, -- Array of question type strings
  mix_types BOOLEAN NOT NULL DEFAULT false,
  points_per_question INTEGER NOT NULL DEFAULT 1 CHECK (points_per_question > 0 AND points_per_question <= 100),
  
  -- Deadline
  deadline TIMESTAMPTZ,
  
  -- Quiz content (stored as JSONB for flexibility)
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- AI generation metadata
  ai_model TEXT, -- The Ollama model used to generate the quiz
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT quizzes_title_length CHECK (char_length(title) >= 1 AND char_length(title) <= 500),
  CONSTRAINT quizzes_description_length CHECK (description IS NULL OR char_length(description) <= 1000)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_quizzes_teacher_id ON quizzes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_class_id ON quizzes(class_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_material_id ON quizzes(material_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_created_at ON quizzes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quizzes_deadline ON quizzes(deadline) WHERE deadline IS NOT NULL;

-- Create GIN index for JSONB questions for efficient querying
CREATE INDEX IF NOT EXISTS idx_quizzes_questions_gin ON quizzes USING GIN (questions);

-- Enable Row Level Security
ALTER TABLE quizzes ENABLE ROW LEVEL SECURITY;

-- Policy: Teachers can view all quizzes in their classes
CREATE POLICY "Teachers can view quizzes in their classes"
  ON quizzes
  FOR SELECT
  USING (
    auth.uid() = teacher_id OR
    EXISTS (
      SELECT 1 FROM classes
      WHERE classes.id = quizzes.class_id
      AND classes.created_by = auth.uid()
    )
  );

-- Policy: Students can view published quizzes in their enrolled classes
CREATE POLICY "Students can view quizzes in enrolled classes"
  ON quizzes
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM class_enrollments
      WHERE class_enrollments.class_id = quizzes.class_id
      AND class_enrollments.student_id = auth.uid()
    )
  );

-- Policy: Teachers can create quizzes for their materials
CREATE POLICY "Teachers can create quizzes for their materials"
  ON quizzes
  FOR INSERT
  WITH CHECK (
    auth.uid() = teacher_id AND
    EXISTS (
      SELECT 1 FROM class_materials
      WHERE class_materials.id = material_id
      AND class_materials.teacher_id = auth.uid()
    )
  );

-- Policy: Teachers can update their own quizzes
CREATE POLICY "Teachers can update their own quizzes"
  ON quizzes
  FOR UPDATE
  USING (auth.uid() = teacher_id)
  WITH CHECK (auth.uid() = teacher_id);

-- Policy: Teachers can delete their own quizzes
CREATE POLICY "Teachers can delete their own quizzes"
  ON quizzes
  FOR DELETE
  USING (auth.uid() = teacher_id);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_quizzes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically update updated_at
CREATE TRIGGER update_quizzes_updated_at
  BEFORE UPDATE ON quizzes
  FOR EACH ROW
  EXECUTE FUNCTION update_quizzes_updated_at();

-- Add comment to table
COMMENT ON TABLE quizzes IS 'Stores AI-generated quizzes created from class materials';
COMMENT ON COLUMN quizzes.questions IS 'JSONB array of quiz questions with varying structures based on question type';
COMMENT ON COLUMN quizzes.question_types IS 'JSONB array of question type strings: multiple_choice, true_false, short_answer, essay, fill_in_blank, matching, ordering';
COMMENT ON COLUMN quizzes.deadline IS 'Optional deadline for quiz submission';

