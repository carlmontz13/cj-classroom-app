-- Create class_enrollments table for students joining classes
CREATE TABLE IF NOT EXISTS class_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Ensure a student can only enroll once per class
  UNIQUE(class_id, student_id)
);

-- Create index on class_id for fast lookups
CREATE INDEX IF NOT EXISTS idx_class_enrollments_class_id ON class_enrollments(class_id);

-- Create index on student_id for user queries
CREATE INDEX IF NOT EXISTS idx_class_enrollments_student_id ON class_enrollments(student_id);

-- Create index on enrolled_at for sorting
CREATE INDEX IF NOT EXISTS idx_class_enrollments_enrolled_at ON class_enrollments(enrolled_at DESC);

-- Enable Row Level Security
ALTER TABLE class_enrollments ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view enrollments for classes they're enrolled in or created
CREATE POLICY "Users can view relevant enrollments"
  ON class_enrollments
  FOR SELECT
  USING (
    student_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM classes
      WHERE classes.id = class_enrollments.class_id
      AND classes.created_by = auth.uid()
    )
  );

-- Policy: Students can enroll themselves in classes
CREATE POLICY "Students can enroll in classes"
  ON class_enrollments
  FOR INSERT
  WITH CHECK (
    auth.uid() = student_id AND
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'student'
    )
  );

-- Policy: Students can unenroll themselves
CREATE POLICY "Students can unenroll themselves"
  ON class_enrollments
  FOR DELETE
  USING (auth.uid() = student_id);

-- Policy: Teachers can remove students from their classes
CREATE POLICY "Teachers can remove students from their classes"
  ON class_enrollments
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM classes
      WHERE classes.id = class_enrollments.class_id
      AND classes.created_by = auth.uid()
    )
  );

-- Add comment
COMMENT ON TABLE class_enrollments IS 'Tracks which students are enrolled in which classes';

