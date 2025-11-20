-- Update classes table to add section and room fields, and make subject optional

-- Add section column (optional)
ALTER TABLE classes
ADD COLUMN IF NOT EXISTS section TEXT;

-- Add room column (optional)
ALTER TABLE classes
ADD COLUMN IF NOT EXISTS room TEXT;

-- Make subject column optional (remove NOT NULL constraint)
ALTER TABLE classes
ALTER COLUMN subject DROP NOT NULL;

-- Drop constraints if they exist, then add them
DO $$ 
BEGIN
  -- Drop existing constraints if they exist
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'classes_section_length') THEN
    ALTER TABLE classes DROP CONSTRAINT classes_section_length;
  END IF;
  
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'classes_room_length') THEN
    ALTER TABLE classes DROP CONSTRAINT classes_room_length;
  END IF;
  
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'classes_subject_length') THEN
    ALTER TABLE classes DROP CONSTRAINT classes_subject_length;
  END IF;
END $$;

-- Add constraints for new fields
ALTER TABLE classes
ADD CONSTRAINT classes_section_length 
  CHECK (section IS NULL OR (char_length(section) >= 1 AND char_length(section) <= 100));

ALTER TABLE classes
ADD CONSTRAINT classes_room_length 
  CHECK (room IS NULL OR (char_length(room) >= 1 AND char_length(room) <= 100));

ALTER TABLE classes
ADD CONSTRAINT classes_subject_length 
  CHECK (subject IS NULL OR (char_length(subject) >= 1 AND char_length(subject) <= 200));

-- Update comment
COMMENT ON COLUMN classes.section IS 'Optional section identifier (e.g., A, B, Morning, Afternoon)';
COMMENT ON COLUMN classes.room IS 'Optional room location (e.g., Room 101, Lab 3, Online)';
COMMENT ON COLUMN classes.subject IS 'Optional subject/course name';

