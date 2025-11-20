-- Create class_materials table for AI-assisted instructional content
CREATE TABLE IF NOT EXISTS class_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  learning_objectives TEXT,
  standards TEXT,
  duration_minutes INTEGER,
  input_description TEXT,
  ai_generated_content TEXT,
  resources JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Align existing installations with the new schema
DO $$
BEGIN
  -- Teacher ownership
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'teacher_id'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN teacher_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;

  -- Backfill teacher_id from legacy created_by column when possible
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'created_by'
  ) THEN
    UPDATE class_materials
      SET teacher_id = created_by
      WHERE teacher_id IS NULL;
  END IF;

  -- Ensure teacher_id is enforced
  ALTER TABLE class_materials
    ALTER COLUMN teacher_id SET NOT NULL;

  -- Add new instructional metadata columns
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'learning_objectives'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN learning_objectives TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'standards'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN standards TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'duration_minutes'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN duration_minutes INTEGER;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'input_description'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN input_description TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'ai_generated_content'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN ai_generated_content TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'resources'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN resources JSONB DEFAULT '[]'::jsonb;
  ELSE
    ALTER TABLE class_materials ALTER COLUMN resources SET DEFAULT '[]'::jsonb;
  END IF;

  -- Status column constraints/defaults
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'status'
  ) THEN
    ALTER TABLE class_materials ADD COLUMN status TEXT NOT NULL DEFAULT 'draft';
  END IF;
  ALTER TABLE class_materials ALTER COLUMN status SET DEFAULT 'draft';
  ALTER TABLE class_materials
    DROP CONSTRAINT IF EXISTS class_materials_status_check,
    ADD CONSTRAINT class_materials_status_check CHECK (status IN ('draft', 'published', 'archived'));

  -- Cleanup legacy columns no longer needed
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'description'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN description;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'material_type'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN material_type;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'requires_submission'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN requires_submission;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'resource_url'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN resource_url;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'attachment_url'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN attachment_url;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'due_date'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN due_date;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'points'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN points;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'visibility'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN visibility;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'tags'
  ) THEN
    ALTER TABLE class_materials DROP COLUMN tags;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'class_materials' AND column_name = 'created_by'
  ) THEN
    -- policies may still reference created_by, drop them temporarily
    DROP POLICY IF EXISTS "Teachers manage their class materials" ON class_materials;
    DROP POLICY IF EXISTS "Teachers view their class materials" ON class_materials;
    DROP POLICY IF EXISTS "Students view materials for enrolled classes" ON class_materials;

    ALTER TABLE class_materials DROP COLUMN created_by;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_class_materials_class_id ON class_materials(class_id);
CREATE INDEX IF NOT EXISTS idx_class_materials_teacher_id ON class_materials(teacher_id);
CREATE INDEX IF NOT EXISTS idx_class_materials_status ON class_materials(status);

-- Trigger to keep updated_at fresh
CREATE OR REPLACE FUNCTION update_class_materials_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_class_materials_updated_at ON class_materials;
CREATE TRIGGER trg_class_materials_updated_at
  BEFORE UPDATE ON class_materials
  FOR EACH ROW
  EXECUTE FUNCTION update_class_materials_updated_at();

-- Enable RLS and policies
ALTER TABLE class_materials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers manage their class materials"
  ON class_materials
  FOR ALL
  USING (teacher_id = auth.uid())
  WITH CHECK (teacher_id = auth.uid());

CREATE POLICY "Students view materials for enrolled classes"
  ON class_materials
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM class_enrollments
      WHERE class_enrollments.class_id = class_materials.class_id
        AND class_enrollments.student_id = auth.uid()
    )
  );

-- Teachers can also view materials for their classes (covers co-teaching scenarios)
CREATE POLICY "Teachers view their class materials"
  ON class_materials
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM classes
      WHERE classes.id = class_materials.class_id
        AND classes.created_by = auth.uid()
    )
  );

COMMENT ON TABLE class_materials IS 'AI-generated instructional materials, including objectives, standards, and resources';


