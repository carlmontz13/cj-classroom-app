-- Create quiz_submissions table for storing student quiz responses and scores
CREATE TABLE IF NOT EXISTS quiz_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  
  -- Student answers (JSONB array matching quiz questions structure)
  answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- Scoring
  score DECIMAL(10, 2) DEFAULT 0,
  total_points DECIMAL(10, 2) NOT NULL,
  percentage DECIMAL(5, 2) DEFAULT 0,
  
  -- Submission metadata
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  time_taken_seconds INTEGER, -- Time taken to complete quiz in seconds
  is_graded BOOLEAN NOT NULL DEFAULT false, -- For manual grading of essays/short answers
  
  -- Ensure a student can only submit once per quiz
  UNIQUE(quiz_id, student_id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_quiz_id ON quiz_submissions(quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_student_id ON quiz_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_class_id ON quiz_submissions(class_id);
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_submitted_at ON quiz_submissions(submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_score ON quiz_submissions(score DESC);

-- Create GIN index for JSONB answers for efficient querying
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_answers_gin ON quiz_submissions USING GIN (answers);

-- Enable Row Level Security
ALTER TABLE quiz_submissions ENABLE ROW LEVEL SECURITY;

-- Policy: Students can view their own submissions
CREATE POLICY "Students can view their own submissions"
  ON quiz_submissions
  FOR SELECT
  USING (auth.uid() = student_id);

-- Policy: Teachers can view all submissions for quizzes in their classes
CREATE POLICY "Teachers can view submissions in their classes"
  ON quiz_submissions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM quizzes
      WHERE quizzes.id = quiz_submissions.quiz_id
      AND quizzes.teacher_id = auth.uid()
    )
  );

-- Policy: Students can submit quizzes for quizzes they're enrolled in
CREATE POLICY "Students can submit quizzes"
  ON quiz_submissions
  FOR INSERT
  WITH CHECK (
    auth.uid() = student_id AND
    EXISTS (
      SELECT 1 FROM class_enrollments
      WHERE class_enrollments.class_id = quiz_submissions.class_id
      AND class_enrollments.student_id = auth.uid()
    ) AND
    EXISTS (
      SELECT 1 FROM quizzes
      WHERE quizzes.id = quiz_submissions.quiz_id
      AND quizzes.status = 'open'
    )
  );

-- Policy: Teachers can update submissions (for grading)
CREATE POLICY "Teachers can update submissions"
  ON quiz_submissions
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM quizzes
      WHERE quizzes.id = quiz_submissions.quiz_id
      AND quizzes.teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM quizzes
      WHERE quizzes.id = quiz_submissions.quiz_id
      AND quizzes.teacher_id = auth.uid()
    )
  );

-- Add comment
COMMENT ON TABLE quiz_submissions IS 'Stores student quiz submissions with answers, scores, and metadata';
COMMENT ON COLUMN quiz_submissions.answers IS 'JSONB array of student answers matching the quiz questions structure';
COMMENT ON COLUMN quiz_submissions.score IS 'Total points earned by the student';
COMMENT ON COLUMN quiz_submissions.total_points IS 'Total possible points for the quiz';
COMMENT ON COLUMN quiz_submissions.percentage IS 'Score percentage (score / total_points * 100)';
COMMENT ON COLUMN quiz_submissions.is_graded IS 'Whether manual grading has been completed for essay/short answer questions';

