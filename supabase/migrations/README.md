# Supabase Migrations

This directory contains SQL migration files for setting up the database schema.

## Running Migrations

### Option 1: Using Supabase CLI (Recommended)

1. Install Supabase CLI:
   ```bash
   npm install -g supabase
   ```

2. Link your project:
   ```bash
   supabase link --project-ref your-project-ref
   ```

3. Run migrations:
   ```bash
   supabase db push
   ```

### Option 2: Using Supabase Dashboard

1. Go to your Supabase project dashboard
2. Navigate to SQL Editor
3. Copy and paste the contents of `001_create_classes_table.sql`
4. Run the SQL script

## Migration Files

- `001_create_classes_table.sql` - Creates the classes table with appropriate columns, indexes, RLS policies, and triggers
- `002_create_profiles_table.sql` - Creates the profiles table to store user information and roles (teacher/student)
- `003_create_class_enrollments_table.sql` - Creates the class_enrollments table for students to join classes
- `004_update_classes_policies.sql` - Updates classes table policies to restrict creation to teachers only
- `005_update_classes_table_fields.sql` - Adds section and room fields, makes subject optional
- `006_create_class_materials_and_submissions.sql` - Creates class_materials table for AI-assisted instructional content
- `007_create_quizzes_table.sql` - Creates quizzes table for AI-generated quizzes from class materials

## Table Structures

### `profiles` Table
- `id` - UUID primary key (references auth.users)
- `full_name` - User's full name (required, 1-200 characters)
- `role` - User role: 'teacher' or 'student' (required)
- `created_at` - Timestamp of creation
- `updated_at` - Timestamp of last update (auto-updated)

### `classes` Table
- `id` - UUID primary key
- `name` - Class name (required, 1-200 characters)
- `teacher_name` - Teacher/instructor name (required, 1-200 characters)
- `section` - Section identifier (optional, 1-100 characters, e.g., A, B, Morning)
- `subject` - Subject/course name (optional, 1-200 characters)
- `room` - Room location (optional, 1-100 characters, e.g., Room 101, Lab 3, Online)
- `class_code` - Unique class code for joining (required, 4-20 characters)
- `color` - Hex color code for UI display (default: #4285F4)

### `quizzes` Table
- `id` - UUID primary key
- `teacher_id` - Reference to auth.users (required)
- `class_id` - Reference to classes (required)
- `material_id` - Reference to class_materials (required)
- `title` - Quiz title (required, 1-500 characters)
- `description` - Quiz description (optional, max 1000 characters)
- `number_of_questions` - Number of questions (required, 1-20)
- `difficulty` - Difficulty level: 'easy', 'medium', or 'hard' (default: 'medium')
- `question_types` - JSONB array of question types (required)
- `mix_types` - Whether to mix question types (default: false)
- `points_per_question` - Points per question (required, 1-100, default: 1)
- `deadline` - Optional deadline for quiz submission (TIMESTAMPTZ)
- `questions` - JSONB array of quiz questions with varying structures
- `ai_model` - The Ollama model used to generate the quiz
- `created_at` - Timestamp of creation
- `updated_at` - Timestamp of last update (auto-updated)
- `created_by` - UUID reference to the teacher who created the class
- `created_at` - Timestamp of creation
- `updated_at` - Timestamp of last update (auto-updated)

### `class_enrollments` Table
- `id` - UUID primary key
- `class_id` - UUID reference to the class
- `student_id` - UUID reference to the student (auth.users)
- `enrolled_at` - Timestamp of enrollment
- Unique constraint on (class_id, student_id) to prevent duplicate enrollments

## Security

Row Level Security (RLS) is enabled on all tables:

### `profiles`
- Users can view all profiles
- Users can only update their own profile
- Profile is automatically created on user signup via trigger

### `classes`
- Users can view all classes
- Only teachers can create classes
- Users can only update/delete their own classes

### `class_enrollments`
- Users can view enrollments for classes they're enrolled in or created
- Only students can enroll themselves in classes
- Students can unenroll themselves
- Teachers can remove students from their classes

### `quizzes`
- Teachers can view all quizzes in their classes
- Students can view quizzes in classes they're enrolled in
- Only teachers can create quizzes for their materials
- Teachers can only update/delete their own quizzes

