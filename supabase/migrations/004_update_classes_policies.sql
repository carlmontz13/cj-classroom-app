-- Update classes table policies to restrict creation to teachers only

-- Drop existing create policy
DROP POLICY IF EXISTS "Users can create their own classes" ON classes;

-- New policy: Only teachers can create classes
CREATE POLICY "Only teachers can create classes"
  ON classes
  FOR INSERT
  WITH CHECK (
    auth.uid() = created_by AND
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'teacher'
    )
  );

-- Add comment
COMMENT ON COLUMN classes.created_by IS 'UUID of the teacher who created this class';

