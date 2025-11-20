import { supabase } from '@/lib/supabase/client';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Button,
  Card,
  Chip,
  Dialog,
  Menu,
  Portal,
  RadioButton,
  Switch,
  Text,
  useTheme
} from 'react-native-paper';

type QuizStatus = 'draft' | 'open' | 'closed';

interface QuizQuestion {
  type: string;
  question: string;
  options?: string[];
  correctAnswer?: number | string | string[] | { [key: string]: string };
  explanation?: string;
  points?: number;
  blanks?: Array<{ position: number; correctAnswer: string }>;
  leftColumn?: string[];
  rightColumn?: string[];
  matchingPairs?: { [key: string]: string };
  orderedItems?: string[];
}

interface Quiz {
  id: string;
  title: string;
  description?: string | null;
  number_of_questions: number;
  difficulty: 'easy' | 'medium' | 'hard';
  points_per_question: number;
  deadline?: string | null;
  created_at: string;
  questions: QuizQuestion[];
  ai_model?: string | null;
  material_id: string;
  class_id: string;
  status?: QuizStatus;
}

export default function QuizDetailScreen() {
  const params = useLocalSearchParams<{ id: string; classId: string }>();
  const quizId = params.id;
  const classId = params.classId;
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const [isLoading, setIsLoading] = useState(true);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [statusMenuVisible, setStatusMenuVisible] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [userRole, setUserRole] = useState<'teacher' | 'student' | null>(null);
  const [studentAnswers, setStudentAnswers] = useState<Record<number, any>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitDialogVisible, setSubmitDialogVisible] = useState(false);
  const [submissionData, setSubmissionData] = useState<any>(null);
  const contentMaxWidth = 1100;
  const horizontalPadding = windowWidth >= 1280 ? 48 : windowWidth >= 900 ? 32 : 20;
  const stackQuizInfo = windowWidth < 520;
  const fullWidthChips = windowWidth < 420;
  const stackStatusToggle = windowWidth < 520;

  const loadQuiz = useCallback(async () => {
    if (!quizId) return;

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) {
        router.replace('/pages/auth/login');
        return;
      }

      // Load user role
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (profileError) {
        console.error('Error loading user role:', profileError);
      } else {
        setUserRole(profileData?.role as 'teacher' | 'student' | null);
      }

      const { data: quizData, error: quizError } = await supabase
        .from('quizzes')
        .select('*')
        .eq('id', quizId)
        .single();

      if (quizError) throw quizError;
      setQuiz(quizData as Quiz);

      // If student, check if they've already submitted
      if (profileData?.role === 'student') {
        const { data: submissionData, error: submissionError } = await supabase
          .from('quiz_submissions')
          .select('*')
          .eq('quiz_id', quizId)
          .eq('student_id', user.id)
          .single();

        if (!submissionError && submissionData) {
          setHasSubmitted(true);
          setSubmissionData(submissionData);
          // Load their answers
          if (submissionData.answers && Array.isArray(submissionData.answers)) {
            const answersMap: Record<number, any> = {};
            submissionData.answers.forEach((answer: any, index: number) => {
              answersMap[index] = answer;
            });
            setStudentAnswers(answersMap);
          }
        }
      }
    } catch (error: any) {
      console.error('Error loading quiz:', error);
    } finally {
      setIsLoading(false);
    }
  }, [quizId]);

  useEffect(() => {
    loadQuiz();
  }, [loadQuiz]);

  const handleDelete = async () => {
    if (!quiz) return;

    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from('quizzes')
        .delete()
        .eq('id', quiz.id);

      if (error) throw error;
      router.back();
    } catch (error: any) {
      console.error('Error deleting quiz:', error);
    } finally {
      setIsDeleting(false);
      setDeleteDialogVisible(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDeadline = (deadline: string | null) => {
    if (!deadline) return null;
    const date = new Date(deadline);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'easy':
        return '#4CAF50';
      case 'medium':
        return '#FF9800';
      case 'hard':
        return '#F44336';
      default:
        return '#757575';
    }
  };

  const totalPoints = (quiz: Quiz) => {
    return quiz.questions.reduce((total, q) => total + (q.points || quiz.points_per_question), 0);
  };

  /**
   * Question types that students are allowed to answer in the app UI.
   * Note: fill_in_blank, matching, and ordering are not answerable by students.
   */
  const isStudentAnswerableQuestion = (question: QuizQuestion) => {
    return (
      question.type === 'multiple_choice' ||
      question.type === 'true_false' ||
      question.type === 'short_answer' ||
      question.type === 'essay'
    );
  };

  const getStatusColor = (status: QuizStatus = 'draft') => {
    switch (status) {
      case 'open':
        return '#4CAF50';
      case 'closed':
        return '#F44336';
      case 'draft':
      default:
        return '#FF9800';
    }
  };

  const getStatusLabel = (status: QuizStatus = 'draft') => {
    switch (status) {
      case 'open':
        return 'Open';
      case 'closed':
        return 'Closed';
      case 'draft':
      default:
        return 'Draft';
    }
  };

  const handleStatusChange = async (newStatus: QuizStatus) => {
    if (!quiz) return;

    setIsUpdatingStatus(true);
    setStatusMenuVisible(false);

    try {
      const { error } = await supabase
        .from('quizzes')
        .update({ status: newStatus })
        .eq('id', quiz.id);

      if (error) throw error;

      setQuiz({ ...quiz, status: newStatus });
    } catch (error: any) {
      console.error('Error updating quiz status:', error);
      Alert.alert('Error', `Failed to update quiz status: ${error.message}`);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleQuickToggle = async () => {
    if (!quiz) return;

    // Quick toggle: draft -> open, open -> closed, closed -> open
    let newStatus: QuizStatus;
    const currentStatus = quiz.status || 'draft';
    
    if (currentStatus === 'draft') {
      newStatus = 'open';
    } else if (currentStatus === 'open') {
      newStatus = 'closed';
    } else {
      newStatus = 'open';
    }

    await handleStatusChange(newStatus);
  };

  const handleAnswerChange = (questionIndex: number, answer: any) => {
    if (hasSubmitted || userRole !== 'student') return;
    setStudentAnswers({ ...studentAnswers, [questionIndex]: answer });
  };

  /**
   * Grade a single question by comparing student answer with correct answer
   * Returns the points earned for this question (0 if incorrect, full points if correct)
   */
  const gradeQuestion = (question: QuizQuestion, studentAnswer: any): number => {
    const points = question.points || quiz?.points_per_question || 1;
    
    // If no answer provided, return 0 points
    if (studentAnswer === null || studentAnswer === undefined || studentAnswer === '') {
      return 0;
    }

    switch (question.type) {
      case 'multiple_choice': {
        const correctAnswer = question.correctAnswer;
        // Handle both numeric index and string comparison
        if (typeof correctAnswer === 'number') {
          return studentAnswer === correctAnswer ? points : 0;
        } else if (typeof correctAnswer === 'string' && question.options) {
          // Find the index of the correct answer in options
          const correctIndex = question.options.findIndex(
            (opt) => opt.toLowerCase().trim() === correctAnswer.toLowerCase().trim()
          );
          return studentAnswer === correctIndex ? points : 0;
        }
        return 0;
      }

      case 'true_false': {
        const correctAnswer = question.correctAnswer;
        if (typeof correctAnswer === 'number') {
          return studentAnswer === correctAnswer ? points : 0;
        }
        return 0;
      }

      case 'short_answer': {
        // For short answer, do basic text comparison (case-insensitive, trimmed)
        // This is a simple check - for more complex grading, manual review is needed
        const correctAnswer = question.correctAnswer;
        if (typeof correctAnswer === 'string' && typeof studentAnswer === 'string') {
          const normalizedCorrect = correctAnswer.toLowerCase().trim();
          const normalizedStudent = studentAnswer.toLowerCase().trim();
          
          // Exact match
          if (normalizedStudent === normalizedCorrect) {
            return points;
          }
          
          // Partial match (contains the correct answer or vice versa)
          // This is a simple heuristic - can be improved
          if (normalizedStudent.includes(normalizedCorrect) || 
              normalizedCorrect.includes(normalizedStudent)) {
            return points * 0.5; // Half points for partial match
          }
          
          // For short answers, we'll give 0 points and require manual grading
          // Teachers can update the score later
          return 0;
        }
        return 0;
      }

      case 'essay': {
        // Essays always require manual grading
        return 0;
      }

      case 'fill_in_blank': {
        // For fill in the blank, we need to check each blank
        if (!question.blanks || !Array.isArray(studentAnswer)) {
          return 0;
        }
        
        let correctBlanks = 0;
        question.blanks.forEach((blank, index) => {
          const studentBlankAnswer = studentAnswer[index];
          if (studentBlankAnswer && typeof studentBlankAnswer === 'string') {
            const normalizedCorrect = blank.correctAnswer.toLowerCase().trim();
            const normalizedStudent = studentBlankAnswer.toLowerCase().trim();
            if (normalizedStudent === normalizedCorrect) {
              correctBlanks++;
            }
          }
        });
        
        // Return proportional points based on correct blanks
        return (correctBlanks / question.blanks.length) * points;
      }

      case 'matching': {
        // For matching, compare student's matching pairs with correct pairs
        if (!question.matchingPairs || typeof studentAnswer !== 'object') {
          return 0;
        }
        
        const correctPairs = question.matchingPairs;
        const studentPairs = studentAnswer;
        
        let correctMatches = 0;
        let totalPairs = Object.keys(correctPairs).length;
        
        Object.keys(correctPairs).forEach((leftItem) => {
          const correctRight = correctPairs[leftItem];
          const studentRight = studentPairs[leftItem];
          
          if (studentRight && typeof studentRight === 'string') {
            const normalizedCorrect = correctRight.toLowerCase().trim();
            const normalizedStudent = studentRight.toLowerCase().trim();
            if (normalizedStudent === normalizedCorrect) {
              correctMatches++;
            }
          }
        });
        
        // Return proportional points based on correct matches
        return totalPairs > 0 ? (correctMatches / totalPairs) * points : 0;
      }

      case 'ordering': {
        // For ordering, check if the order matches
        if (!question.orderedItems || !Array.isArray(studentAnswer)) {
          return 0;
        }
        
        const correctOrder = question.orderedItems;
        const studentOrder = studentAnswer;
        
        if (correctOrder.length !== studentOrder.length) {
          return 0;
        }
        
        // Check if all items are in the correct order
        let allCorrect = true;
        for (let i = 0; i < correctOrder.length; i++) {
          const normalizedCorrect = correctOrder[i].toLowerCase().trim();
          const normalizedStudent = typeof studentOrder[i] === 'string' 
            ? studentOrder[i].toLowerCase().trim() 
            : String(studentOrder[i]).toLowerCase().trim();
          
          if (normalizedStudent !== normalizedCorrect) {
            allCorrect = false;
            break;
          }
        }
        
        return allCorrect ? points : 0;
      }

      default:
        return 0;
    }
  };

  /**
   * Grade the entire quiz submission
   * Returns an object with score, totalPoints, and percentage
   */
  const gradeQuizSubmission = (): { score: number; totalPoints: number; percentage: number } => {
    if (!quiz) {
      return { score: 0, totalPoints: 0, percentage: 0 };
    }

    let totalScore = 0;

    // Only count points for questions students can actually answer in the app
    const totalPoints = quiz.questions.reduce((sum, q) => {
      if (!isStudentAnswerableQuestion(q)) return sum;
      return sum + (q.points || quiz.points_per_question);
    }, 0);

    // Grade each question that students are allowed to answer
    quiz.questions.forEach((question, index) => {
      if (!isStudentAnswerableQuestion(question)) return;
      const studentAnswer = studentAnswers[index];
      const pointsEarned = gradeQuestion(question, studentAnswer);
      totalScore += pointsEarned;
    });

    const percentage = totalPoints > 0 ? (totalScore / totalPoints) * 100 : 0;

    return {
      score: Math.round(totalScore * 100) / 100, // Round to 2 decimal places
      totalPoints: Math.round(totalPoints * 100) / 100,
      percentage: Math.round(percentage * 100) / 100,
    };
  };

  const handleSubmitQuiz = async () => {
    if (!quiz || !classId || userRole !== 'student') return;

    setIsSubmitting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'You must be logged in to submit a quiz');
        return;
      }

      // Prepare answers array
      const answersArray = quiz.questions.map((q, index) => {
        return studentAnswers[index] || null;
      });

      // Grade the quiz submission
      const gradingResult = gradeQuizSubmission();
      
      // Determine if manual grading is needed (essays, non-answerable types, or short answers with 0 points)
      const needsManualGrading = quiz.questions.some((q, index) => {
        const studentAnswer = studentAnswers[index];
        return (
          // Essays always need manual grading
          q.type === 'essay' ||
          // Non-answerable types (fill_in_blank, matching, ordering) need manual grading
          !isStudentAnswerableQuestion(q) ||
          // Short answers that auto-grade to 0 but have content should be reviewed
          (q.type === 'short_answer' && gradeQuestion(q, studentAnswer) === 0 && studentAnswer)
        );
      });

      const { data, error } = await supabase
        .from('quiz_submissions')
        .insert({
          quiz_id: quiz.id,
          student_id: user.id,
          class_id: classId,
          answers: answersArray,
          total_points: gradingResult.totalPoints,
          score: gradingResult.score,
          percentage: gradingResult.percentage,
          is_graded: !needsManualGrading, // Mark as graded if no manual grading needed
        })
        .select()
        .single();

      if (error) throw error;

      setHasSubmitted(true);
      setSubmissionData(data);
      setSubmitDialogVisible(false);
      
      const message = needsManualGrading
        ? `Quiz submitted! Your current score: ${gradingResult.score.toFixed(1)}/${gradingResult.totalPoints.toFixed(1)} (${gradingResult.percentage.toFixed(1)}%). Some questions require manual grading.`
        : `Quiz submitted successfully! Score: ${gradingResult.score.toFixed(1)}/${gradingResult.totalPoints.toFixed(1)} (${gradingResult.percentage.toFixed(1)}%)`;
      
      Alert.alert('Success', message);
    } catch (error: any) {
      console.error('Error submitting quiz:', error);
      Alert.alert('Error', `Failed to submit quiz: ${error.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderQuestion = (question: QuizQuestion, index: number) => {
    const questionNumber = index + 1;
    const points = question.points || 1;
    const isStudent = userRole === 'student';
    const studentAnswer = studentAnswers[index];
    const isRestrictedStudentQuestion = isStudent && !isStudentAnswerableQuestion(question);

    return (
      <Card key={index} style={styles.questionCard} mode="elevated">
        <Card.Title
          title={`Question ${questionNumber}`}
          subtitle={`${points} point${points !== 1 ? 's' : ''}`}
          left={(props) => (
            <Avatar.Text
              {...props}
              label={questionNumber.toString()}
              size={40}
              style={styles.questionNumberAvatar}
            />
          )}
          right={(props) => (
            <Chip
              icon="tag"
              style={styles.typeChip}
              textStyle={styles.typeChipText}
            >
              {question.type.replace('_', ' ')}
            </Chip>
          )}
        />
        <Card.Content>
          <Text variant="bodyLarge" style={styles.questionText}>
            {question.question}
          </Text>

          {isRestrictedStudentQuestion && (
            <View style={styles.restrictedNotice}>
              <Chip
                icon="information"
                style={styles.restrictedChip}
                textStyle={styles.restrictedChipText}
              >
                Manual response required
              </Chip>
              <Text variant="bodySmall" style={styles.restrictedText}>
                This interactive question type is not yet supported in the app.
                Please coordinate your answer with your teacher or submit it through the provided worksheet.
              </Text>
            </View>
          )}

          {question.type === 'multiple_choice' && question.options && (
            <View style={styles.optionsContainer}>
              {question.options.map((option, optIndex) => {
                // Only show correct answer to teachers
                const isCorrect = !isStudent && (
                  question.correctAnswer === optIndex ||
                  (typeof question.correctAnswer === 'string' &&
                    question.correctAnswer.toLowerCase() === option.toLowerCase())
                );
                const isSelected = isStudent && studentAnswer === optIndex;
                // Remove any existing letter prefix (A., B., C., etc.) from the option
                const cleanOption = option.replace(/^[A-Z]\.\s*/, '').trim();
                return (
                  <TouchableOpacity
                    key={optIndex}
                    disabled={hasSubmitted}
                    onPress={() => isStudent && !hasSubmitted && handleAnswerChange(index, optIndex)}
                    style={[
                      styles.optionRow,
                      isCorrect && styles.correctOption,
                      isSelected && !hasSubmitted && styles.selectedOption,
                    ]}
                  >
                    <View style={styles.optionContent}>
                      {isStudent && !hasSubmitted && (
                        <RadioButton
                          value={optIndex.toString()}
                          status={isSelected ? 'checked' : 'unchecked'}
                          onPress={() => handleAnswerChange(index, optIndex)}
                        />
                      )}
                      <Text
                        style={[
                          styles.optionText,
                          isCorrect && styles.correctText,
                          isSelected && !hasSubmitted && styles.selectedText,
                        ]}
                        numberOfLines={3}
                      >
                        {String.fromCharCode(65 + optIndex)}. {cleanOption}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {question.type === 'true_false' && question.options && (
            <View style={styles.optionsContainer}>
              {question.options.map((option, optIndex) => {
                // Only show correct answer to teachers
                const isCorrect = !isStudent && question.correctAnswer === optIndex;
                const isSelected = isStudent && studentAnswer === optIndex;
                return (
                  <TouchableOpacity
                    key={optIndex}
                    disabled={hasSubmitted}
                    onPress={() => isStudent && !hasSubmitted && handleAnswerChange(index, optIndex)}
                    style={[
                      styles.optionRow,
                      isCorrect && styles.correctOption,
                      isSelected && !hasSubmitted && styles.selectedOption,
                    ]}
                  >
                    <View style={styles.optionContent}>
                      {isStudent && !hasSubmitted && (
                        <RadioButton
                          value={optIndex.toString()}
                          status={isSelected ? 'checked' : 'unchecked'}
                          onPress={() => handleAnswerChange(index, optIndex)}
                        />
                      )}
                      <Text
                        style={[
                          styles.optionText,
                          isCorrect && styles.correctText,
                          isSelected && !hasSubmitted && styles.selectedText,
                        ]}
                      >
                        {option}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Student input for short answer/essay */}
          {(question.type === 'short_answer' || question.type === 'essay') && (
            <>
              {isStudent && !hasSubmitted ? (
                <View style={styles.answerInputContainer}>
                  <TextInput
                    style={styles.answerInput}
                    placeholder="Type your answer here..."
                    multiline
                    numberOfLines={question.type === 'essay' ? 8 : 4}
                    value={studentAnswer || ''}
                    onChangeText={(text) => handleAnswerChange(index, text)}
                    editable={!hasSubmitted}
                  />
                </View>
              ) : !isStudent && (
                <View style={styles.answerContainer}>
                  <Text variant="labelLarge" style={styles.answerLabel}>
                    Expected Answer:
                  </Text>
                  <View style={styles.answerBox}>
                    <Text variant="bodyMedium" style={styles.answerText}>
                      {typeof question.correctAnswer === 'string'
                        ? question.correctAnswer
                        : 'Manual grading required'}
                    </Text>
                  </View>
                </View>
              )}
              {isStudent && hasSubmitted && studentAnswer && (
                <View style={styles.answerContainer}>
                  <Text variant="labelLarge" style={styles.answerLabel}>
                    Your Answer:
                  </Text>
                  <View style={styles.answerBox}>
                    <Text variant="bodyMedium" style={styles.answerText}>
                      {studentAnswer}
                    </Text>
                  </View>
                </View>
              )}
            </>
          )}

          {/* Hide correct answers from students */}
          {!isStudent && question.type === 'fill_in_blank' && question.blanks && (
            <View style={styles.blanksContainer}>
              <Text variant="labelLarge" style={styles.answerLabel}>
                Correct Answers:
              </Text>
              {question.blanks.map((blank, blankIndex) => (
                <View key={blankIndex} style={styles.blankItem}>
                  <Text variant="bodyMedium">
                    <Text style={styles.blankLabel}>Blank {blankIndex + 1}:</Text>{' '}
                    <Text style={styles.correctAnswerText}>{blank.correctAnswer}</Text>
                  </Text>
                </View>
              ))}
            </View>
          )}

          {question.type === 'matching' && question.leftColumn && question.rightColumn && (
            <View style={styles.matchingContainer}>
              <View style={styles.matchingColumns}>
                <View style={styles.matchingColumn}>
                  <Text variant="labelLarge" style={styles.matchingHeader}>
                    Left Column
                  </Text>
                  {question.leftColumn.map((item, idx) => (
                    <Chip key={idx} style={styles.matchingItem}>
                      {item}
                    </Chip>
                  ))}
                </View>
                <View style={styles.matchingColumn}>
                  <Text variant="labelLarge" style={styles.matchingHeader}>
                    Right Column
                  </Text>
                  {question.rightColumn.map((item, idx) => (
                    <Chip key={idx} style={styles.matchingItem}>
                      {item}
                    </Chip>
                  ))}
                </View>
              </View>
              {/* Hide correct matches from students */}
              {!isStudent && question.matchingPairs && (
                <View style={styles.matchingPairsContainer}>
                  <Text variant="labelLarge" style={styles.answerLabel}>
                    Correct Matches:
                  </Text>
                  {Object.entries(question.matchingPairs).map(([left, right], idx) => (
                    <View key={idx} style={styles.matchingPair}>
                      <Text variant="bodyMedium">
                        <Text style={styles.matchingLeft}>{left}</Text>
                        {' → '}
                        <Text style={styles.matchingRight}>{right}</Text>
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Hide correct order from students */}
          {!isStudent && question.type === 'ordering' && question.orderedItems && (
            <View style={styles.orderingContainer}>
              <Text variant="labelLarge" style={styles.answerLabel}>
                Correct Order:
              </Text>
              {question.orderedItems.map((item, idx) => (
                <Chip
                  key={idx}
                  icon="numeric"
                  style={styles.orderChip}
                >
                  {idx + 1}. {item}
                </Chip>
              ))}
            </View>
          )}

          {/* Hide explanations from students (they may contain hints) */}
          {!isStudent && question.explanation && (
            <View style={styles.explanationContainer}>
              <Text variant="labelMedium" style={styles.explanationLabel}>
                Explanation:
              </Text>
              <Text variant="bodyMedium" style={styles.explanationText}>
                {question.explanation}
              </Text>
            </View>
          )}
        </Card.Content>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Quiz Details" />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Loading quiz...</Text>
        </View>
      </View>
    );
  }

  if (!quiz) {
    return (
      <View style={styles.container}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Quiz Details" />
        </Appbar.Header>
        <View style={styles.emptyContainer}>
          <Text variant="headlineSmall">Quiz not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Quiz Details" />
        {/* Only show analysis and management actions to teachers */}
        {userRole === 'teacher' && (
          <>
            <Appbar.Action
              icon="chart-line"
              onPress={() => {
                router.push(`/pages/classes/quiz-analysis?quizId=${quiz.id}&classId=${classId}`);
              }}
            />
            <Menu
              visible={statusMenuVisible}
              onDismiss={() => setStatusMenuVisible(false)}
              anchor={
                <Appbar.Action
                  icon="dots-vertical"
                  onPress={() => setStatusMenuVisible(true)}
                  disabled={isUpdatingStatus}
                />
              }
              contentStyle={styles.menuContent}
            >
              <Menu.Item
                onPress={() => handleStatusChange('draft')}
                leadingIcon="file-document-outline"
                title="Set as Draft"
                disabled={quiz.status === 'draft' || isUpdatingStatus}
              />
              <Menu.Item
                onPress={() => handleStatusChange('open')}
                leadingIcon="lock-open"
                title="Open Quiz"
                disabled={quiz.status === 'open' || isUpdatingStatus}
              />
              <Menu.Item
                onPress={() => handleStatusChange('closed')}
                leadingIcon="lock"
                title="Close Quiz"
                disabled={quiz.status === 'closed' || isUpdatingStatus}
              />
            </Menu>
            <Appbar.Action
              icon="delete"
              onPress={() => setDeleteDialogVisible(true)}
            />
          </>
        )}
      </Appbar.Header>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <View style={[styles.contentWrapper, { maxWidth: contentMaxWidth }]}>
        <Card style={styles.headerCard} mode="elevated">
          <Card.Title
            title={quiz.title}
            subtitle={quiz.description || 'No description'}
            titleNumberOfLines={3}
            subtitleNumberOfLines={2}
            left={(props) => (
              <Avatar.Icon
                {...props}
                icon="file-question"
                size={56}
                style={styles.headerIcon}
              />
            )}
          />
          <Card.Content>
            <View style={[styles.quizInfo, stackQuizInfo && styles.quizInfoStacked]}>
              <Chip
                icon="file-question"
                style={[
                  styles.infoChip,
                  fullWidthChips && styles.fullWidthChip,
                ]}>
                {quiz.questions.length} Question{quiz.questions.length !== 1 ? 's' : ''}
              </Chip>
              <Chip
                icon="star"
                style={[
                  styles.infoChip,
                  styles.pointsChip,
                  fullWidthChips && styles.fullWidthChip,
                ]}
              >
                {totalPoints(quiz)} Points
              </Chip>
              <Chip
                icon="gauge"
                style={[
                  styles.infoChip,
                  fullWidthChips && styles.fullWidthChip,
                  { backgroundColor: getDifficultyColor(quiz.difficulty) + '20' },
                ]}
                textStyle={{ color: getDifficultyColor(quiz.difficulty) }}
              >
                {quiz.difficulty}
              </Chip>
              <Chip
                icon={quiz.status === 'open' ? 'lock-open' : quiz.status === 'closed' ? 'lock' : 'file-document-outline'}
                style={[
                  styles.infoChip,
                  styles.statusChip,
                  fullWidthChips && styles.fullWidthChip,
                  { backgroundColor: getStatusColor(quiz.status) + '20' },
                ]}
                textStyle={{ color: getStatusColor(quiz.status) }}
              >
                {getStatusLabel(quiz.status)}
              </Chip>
            </View>
            {/* Only show status toggle to teachers */}
            {userRole === 'teacher' && (
              <View style={styles.statusToggleContainer}>
                <View style={[styles.statusToggleRow, stackStatusToggle && styles.statusToggleRowStacked]}>
                  <Text variant="bodyLarge" style={styles.statusLabel}>
                    Quiz Status:
                  </Text>
                  <Switch
                    value={quiz.status === 'open'}
                    onValueChange={handleQuickToggle}
                    disabled={isUpdatingStatus}
                  />
                  <Text
                    variant="bodyMedium"
                    style={[
                      styles.statusText,
                      { color: getStatusColor(quiz.status) },
                    ]}>
                    {getStatusLabel(quiz.status)}
                  </Text>
                </View>
                <Text variant="bodySmall" style={styles.statusHint}>
                  {quiz.status === 'open' 
                    ? 'Quiz is open and available to students'
                    : quiz.status === 'closed'
                    ? 'Quiz is closed and no longer accepting submissions'
                    : 'Quiz is in draft mode and not visible to students'}
                </Text>
              </View>
            )}
            {quiz.deadline && (
              <View style={styles.deadlineContainer}>
                <Chip
                  icon="calendar-clock"
                  style={styles.deadlineChip}
                >
                  Due: {formatDeadline(quiz.deadline)}
                </Chip>
              </View>
            )}
            <View style={styles.metaContainer}>
              <Text variant="bodySmall" style={styles.metaText}>
                Created: {formatDate(quiz.created_at)}
              </Text>
              {quiz.ai_model && (
                <Text variant="bodySmall" style={styles.metaText}>
                  Generated with: {quiz.ai_model}
                </Text>
              )}
            </View>
          </Card.Content>
        </Card>

        {quiz.questions.map((question, index) => renderQuestion(question, index))}

        {/* Submit button for students */}
        {userRole === 'student' && quiz.status === 'open' && !hasSubmitted && (
          <Card style={styles.submitCard} mode="elevated">
            <Card.Content>
              <Button
                mode="contained"
                onPress={() => setSubmitDialogVisible(true)}
                style={styles.submitButton}
                disabled={isSubmitting}
                loading={isSubmitting}
              >
                Submit Quiz
              </Button>
              <Text variant="bodySmall" style={styles.submitHint}>
                {Object.keys(studentAnswers).length} of {quiz.questions.length} questions answered
              </Text>
            </Card.Content>
          </Card>
        )}

        {/* Show submission info if already submitted */}
        {userRole === 'student' && hasSubmitted && submissionData && (
          <Card style={styles.submissionCard} mode="elevated">
            <Card.Content>
              <Text variant="titleMedium" style={styles.submissionTitle}>
                Quiz Submitted
              </Text>
              <View style={styles.submissionInfo}>
                <Chip icon="check-circle" style={styles.submissionChip}>
                  Score: {submissionData.score.toFixed(1)} / {submissionData.total_points.toFixed(1)}
                </Chip>
                <Chip icon="percent" style={styles.submissionChip}>
                  {submissionData.percentage.toFixed(1)}%
                </Chip>
              </View>
              <Text variant="bodySmall" style={styles.submissionDate}>
                Submitted: {new Date(submissionData.submitted_at).toLocaleString()}
              </Text>
            </Card.Content>
          </Card>
        )}
        </View>
      </ScrollView>

      <Portal>
        <Dialog
          visible={deleteDialogVisible}
          onDismiss={() => setDeleteDialogVisible(false)}
        >
          <Dialog.Title>Delete Quiz</Dialog.Title>
          <Dialog.Content>
            <Text>Are you sure you want to delete this quiz? This action cannot be undone.</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDeleteDialogVisible(false)}>Cancel</Button>
            <Button
              onPress={handleDelete}
              mode="contained"
              buttonColor="#F44336"
              loading={isDeleting}
            >
              Delete
            </Button>
          </Dialog.Actions>
        </Dialog>

        {/* Submit confirmation dialog for students */}
        <Dialog
          visible={submitDialogVisible}
          onDismiss={() => setSubmitDialogVisible(false)}
        >
          <Dialog.Title>Submit Quiz</Dialog.Title>
          <Dialog.Content>
            <Text>
              Are you sure you want to submit this quiz? You will not be able to change your answers after submission.
            </Text>
            <Text variant="bodySmall" style={{ marginTop: 8, opacity: 0.7 }}>
              {Object.keys(studentAnswers).length} of {quiz?.questions.length} questions answered
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setSubmitDialogVisible(false)}>Cancel</Button>
            <Button
              onPress={handleSubmitQuiz}
              mode="contained"
              loading={isSubmitting}
              disabled={isSubmitting}
            >
              Submit
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 16,
    paddingBottom: 48,
    gap: 16,
    alignItems: 'center',
  },
  contentWrapper: {
    width: '100%',
    gap: 16,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  headerCard: {
    borderRadius: 20,
    elevation: 4,
    backgroundColor: '#F0F7FF',
    borderWidth: 2,
    borderColor: '#0B57D0',
  },
  headerIcon: {
    backgroundColor: '#0B57D0',
  },
  quizInfo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
    marginBottom: 12,
  },
  quizInfoStacked: {
    flexDirection: 'column',
  },
  infoChip: {
    backgroundColor: '#E3F2FD',
  },
  fullWidthChip: {
    width: '100%',
    justifyContent: 'flex-start',
  },
  pointsChip: {
    backgroundColor: '#FFF9C4',
  },
  deadlineContainer: {
    marginTop: 8,
    marginBottom: 12,
  },
  deadlineChip: {
    backgroundColor: '#FFF3E0',
  },
  metaContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    gap: 4,
  },
  metaText: {
    color: 'rgba(0,0,0,0.5)',
    fontSize: 12,
  },
  questionCard: {
    borderRadius: 16,
    elevation: 3,
    marginBottom: 16,
    overflow: 'hidden',
  },
  questionNumberAvatar: {
    backgroundColor: '#0B57D0',
  },
  questionText: {
    marginTop: 8,
    marginBottom: 16,
    fontWeight: '600',
    lineHeight: 24,
    flexWrap: 'wrap',
  },
  typeChip: {
    backgroundColor: '#E3F2FD',
  },
  typeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0B57D0',
  },
  optionsContainer: {
    gap: 8,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  optionRow: {
    marginVertical: 4,
    minHeight: 48,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    backgroundColor: '#FAFAFA',
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    flexWrap: 'wrap',
  },
  optionText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 15,
    lineHeight: 20,
    flexWrap: 'wrap',
  },
  selectedOption: {
    backgroundColor: '#E3F2FD',
    borderColor: '#0B57D0',
    borderWidth: 2,
  },
  selectedText: {
    color: '#0B57D0',
    fontWeight: '600',
  },
  correctOption: {
    backgroundColor: '#E8F5E9',
    borderColor: '#4CAF50',
  },
  optionChip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  correctChip: {
    backgroundColor: '#4CAF50',
  },
  correctText: {
    color: '#4CAF50',
    fontWeight: '600',
  },
  answerContainer: {
    marginTop: 12,
    marginBottom: 12,
  },
  answerInputContainer: {
    marginTop: 12,
    marginBottom: 12,
  },
  answerInput: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
    fontSize: 15,
    lineHeight: 20,
  },
  answerLabel: {
    marginBottom: 8,
    fontWeight: '600',
  },
  answerBox: {
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    maxWidth: '100%',
  },
  answerText: {
    color: 'rgba(0,0,0,0.8)',
    flexWrap: 'wrap',
  },
  blanksContainer: {
    marginTop: 12,
    marginBottom: 12,
  },
  blankItem: {
    marginVertical: 4,
    padding: 8,
    backgroundColor: '#F5F5F5',
    borderRadius: 6,
  },
  blankLabel: {
    fontWeight: '600',
  },
  correctAnswerText: {
    fontWeight: '600',
    color: '#4CAF50',
  },
  matchingContainer: {
    marginTop: 12,
    marginBottom: 12,
  },
  matchingColumns: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 16,
  },
  matchingColumn: {
    flex: 1,
    gap: 8,
  },
  matchingHeader: {
    marginBottom: 8,
    fontWeight: '600',
  },
  matchingItem: {
    marginVertical: 4,
  },
  matchingPairsContainer: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
  },
  matchingPair: {
    marginVertical: 4,
    padding: 8,
    backgroundColor: '#fff',
    borderRadius: 6,
  },
  matchingLeft: {
    fontWeight: '600',
    color: '#0B57D0',
  },
  matchingRight: {
    fontWeight: '600',
    color: '#4CAF50',
  },
  orderingContainer: {
    marginTop: 12,
    marginBottom: 12,
  },
  orderChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#E3F2FD',
    marginVertical: 4,
  },
  explanationContainer: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
  },
  explanationLabel: {
    marginBottom: 4,
    fontWeight: '600',
  },
  explanationText: {
    color: 'rgba(0,0,0,0.7)',
  },
  restrictedNotice: {
    marginTop: 8,
    marginBottom: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFF3E0',
    borderWidth: 1,
    borderColor: '#FFB74D',
    gap: 8,
  },
  restrictedChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFB74D',
  },
  restrictedChipText: {
    fontWeight: '600',
    color: '#5F370E',
  },
  restrictedText: {
    color: '#5F370E',
    lineHeight: 18,
  },
  menuContent: {
    borderRadius: 12,
  },
  statusChip: {
    marginLeft: 4,
  },
  statusToggleContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
  },
  statusToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  statusToggleRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 6,
  },
  statusLabel: {
    fontWeight: '600',
    flex: 1,
  },
  statusText: {
    fontWeight: '600',
    minWidth: 60,
  },
  statusHint: {
    color: 'rgba(0,0,0,0.6)',
    fontStyle: 'italic',
  },
  submitCard: {
    marginTop: 16,
    borderRadius: 16,
    elevation: 4,
  },
  submitButton: {
    marginTop: 8,
  },
  submitHint: {
    marginTop: 8,
    textAlign: 'center',
    opacity: 0.7,
  },
  submissionCard: {
    marginTop: 16,
    borderRadius: 16,
    elevation: 4,
    backgroundColor: '#E8F5E9',
  },
  submissionTitle: {
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },
  submissionInfo: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  submissionChip: {
    backgroundColor: '#4CAF50',
  },
  submissionDate: {
    textAlign: 'center',
    opacity: 0.7,
    marginTop: 8,
  },
});

