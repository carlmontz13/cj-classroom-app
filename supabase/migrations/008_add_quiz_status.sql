-- Add status column to quizzes table for open/close control
-- Status: 'draft' (default), 'open' (available to students), 'closed' (no longer accepting submissions)

-- Add status column if it doesn't exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'quizzes' AND column_name = 'status'
  ) THEN
    ALTER TABLE quizzes ADD COLUMN status TEXT NOT NULL DEFAULT 'draft';
  END IF;
END $$;

-- Set default and constraint
ALTER TABLE quizzes ALTER COLUMN status SET DEFAULT 'draft';
ALTER TABLE quizzes
  DROP CONSTRAINT IF EXISTS quizzes_status_check,
  ADD CONSTRAINT quizzes_status_check CHECK (status IN ('draft', 'open', 'closed'));

-- Create index for status filtering
CREATE INDEX IF NOT EXISTS idx_quizzes_status ON quizzes(status) WHERE status IS NOT NULL;

-- Update RLS policy for students to only see open quizzes
DROP POLICY IF EXISTS "Students can view quizzes in enrolled classes" ON quizzes;
CREATE POLICY "Students can view open quizzes in enrolled classes"
  ON quizzes
  FOR SELECT
  USING (
    status = 'open' AND
    EXISTS (
      SELECT 1 FROM class_enrollments
      WHERE class_enrollments.class_id = quizzes.class_id
      AND class_enrollments.student_id = auth.uid()
    )
  );

-- Add comment
COMMENT ON COLUMN quizzes.status IS 'Quiz status: draft (not published), open (available to students), closed (no longer accepting submissions)';

