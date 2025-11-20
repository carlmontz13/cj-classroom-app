import { OllamaModelSummary, ollamaService, QuestionType, QuizGenerationResult } from '@/lib/ollama/service';
import { supabase } from '@/lib/supabase/client';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  HelperText,
  IconButton,
  Menu,
  Portal,
  RadioButton,
  Switch,
  Text,
  TextInput,
  useTheme
} from 'react-native-paper';

interface ClassMaterial {
  id: string;
  title: string;
  learning_objectives?: string | null;
  standards?: string | null;
  ai_generated_content?: string | null;
  status: string;
}

export default function GenerateQuizScreen() {
  const params = useLocalSearchParams<{ materialId: string; classId: string }>();
  const materialId = params.materialId;
  const classId = params.classId;
  const theme = useTheme();

  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [material, setMaterial] = useState<ClassMaterial | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModelSummary[]>([]);
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [modelMenuVisible, setModelMenuVisible] = useState(false);
  const [numberOfQuestions, setNumberOfQuestions] = useState('5');
  const [numberOfQuestionsError, setNumberOfQuestionsError] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [selectedQuestionTypes, setSelectedQuestionTypes] = useState<QuestionType[]>(['multiple_choice']);
  const [mixTypes, setMixTypes] = useState(false);
  const [hasDeadline, setHasDeadline] = useState(false);
  const [deadlineDate, setDeadlineDate] = useState<Date | null>(null);
  const [deadlineTime, setDeadlineTime] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());
  const [tempTime, setTempTime] = useState(new Date());
  const [pointsPerQuestion, setPointsPerQuestion] = useState('1');
  const [pointsPerQuestionError, setPointsPerQuestionError] = useState<string | null>(null);
  const [generatedQuiz, setGeneratedQuiz] = useState<QuizGenerationResult | null>(null);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [isMaterialCardExpanded, setIsMaterialCardExpanded] = useState(true);

  const handleNumberOfQuestionsChange = (text: string) => {
    // Remove any non-numeric characters
    const numericValue = text.replace(/[^0-9]/g, '');
    
    // Only update if it's a valid positive number or empty
    if (numericValue === '' || numericValue === '0') {
      setNumberOfQuestions('');
      setNumberOfQuestionsError('Please enter a positive number');
      return;
    }

    const num = parseInt(numericValue, 10);
    
    if (num > 20) {
      setNumberOfQuestions('20');
      setNumberOfQuestionsError('Maximum is 20 questions');
    } else if (num < 1) {
      setNumberOfQuestions('');
      setNumberOfQuestionsError('Please enter a number between 1 and 20');
    } else {
      setNumberOfQuestions(numericValue);
      setNumberOfQuestionsError(null);
    }
  };

  const handlePointsPerQuestionChange = (text: string) => {
    // Remove any non-numeric characters
    const numericValue = text.replace(/[^0-9]/g, '');
    
    // Only update if it's a valid positive number or empty
    if (numericValue === '' || numericValue === '0') {
      setPointsPerQuestion('');
      setPointsPerQuestionError('Please enter a positive number');
      return;
    }

    const num = parseInt(numericValue, 10);
    
    if (num > 100) {
      setPointsPerQuestion('100');
      setPointsPerQuestionError('Maximum is 100 points per question');
    } else if (num < 1) {
      setPointsPerQuestion('');
      setPointsPerQuestionError('Please enter a number between 1 and 100');
    } else {
      setPointsPerQuestion(numericValue);
      setPointsPerQuestionError(null);
    }
  };

  const questionTypeOptions: { value: QuestionType; label: string; description: string }[] = [
    { value: 'multiple_choice', label: 'Multiple Choice', description: 'Choose one correct answer from options' },
    { value: 'true_false', label: 'True/False', description: 'Answer true or false' },
    { value: 'short_answer', label: 'Short Answer', description: 'Brief written response' },
    { value: 'essay', label: 'Essay', description: 'Detailed written response' },
  ];

  const loadMaterial = useCallback(async () => {
    if (!materialId) {
      Alert.alert('Error', 'Material ID is missing.');
      router.back();
      return;
    }

    try {
      const { data, error } = await supabase
        .from('class_materials')
        .select('id, title, learning_objectives, standards, ai_generated_content, status')
        .eq('id', materialId)
        .single();

      if (error) throw error;
      if (!data) {
        Alert.alert('Error', 'Material not found.');
        router.back();
        return;
      }

      setMaterial(data as ClassMaterial);
    } catch (error: any) {
      console.error('Error loading material', error);
      Alert.alert('Error', error.message || 'Unable to load material.');
      router.back();
    } finally {
      setIsLoading(false);
    }
  }, [materialId]);

  const loadOllamaModels = useCallback(async () => {
    setOllamaError(null);
    try {
      const models = await ollamaService.listModels();
      setOllamaModels(models);
      if (models.length > 0 && !selectedModel) {
        setSelectedModel(models[0].name);
      }
      if (models.length === 0) {
        setOllamaError('No Ollama models detected. Use `ollama pull <model>` to add one.');
      }
    } catch (error: any) {
      console.error('Error loading Ollama models', error);
      setOllamaError(error.message || 'Unable to reach the Ollama service.');
    }
  }, [selectedModel]);

  useEffect(() => {
    loadMaterial();
    loadOllamaModels();
  }, [loadMaterial, loadOllamaModels]);

  const handleGenerateQuiz = async () => {
    if (!material) return;
    if (!selectedModel) {
      Alert.alert('Missing model', 'Select an Ollama model before generating a quiz.');
      return;
    }

    if (!material.ai_generated_content && !material.learning_objectives) {
      Alert.alert('Insufficient content', 'Material must have either AI-generated content or learning objectives to generate a quiz.');
      return;
    }

    const numQuestions = parseInt(numberOfQuestions, 10);
    if (!numberOfQuestions || isNaN(numQuestions) || numQuestions < 1 || numQuestions > 20) {
      setNumberOfQuestionsError('Please enter a valid number between 1 and 20');
      Alert.alert('Invalid input', 'Number of questions must be between 1 and 20.');
      return;
    }

    // Validate points per question
    const pointsValue = parseInt(pointsPerQuestion, 10) || 1;
    if (pointsPerQuestionError) {
      Alert.alert('Invalid input', 'Please fix the points per question field.');
      return;
    }

    setIsGenerating(true);
    setOllamaError(null);
    setGeneratedQuiz(null); // Clear any previous quiz
    
    try {
      // Get current user
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        console.error('User authentication error:', userError);
        throw new Error(`Authentication error: ${userError.message}`);
      }
      
      if (!user) {
        Alert.alert('Authentication required', 'Please log in to generate quizzes.');
        router.replace('/pages/auth/login');
        return;
      }

      // Validate classId and materialId
      if (!classId) {
        throw new Error('Class ID is missing. Please navigate from a class page.');
      }
      
      if (!materialId) {
        throw new Error('Material ID is missing.');
      }

      // Combine material content for quiz generation
      const materialContent = [
        material.title,
        material.learning_objectives ? `Learning Objectives: ${material.learning_objectives}` : '',
        material.ai_generated_content || '',
        material.standards ? `Standards: ${material.standards}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      if (!materialContent || materialContent.trim().length === 0) {
        throw new Error('Material content is empty. Cannot generate quiz without content.');
      }

      console.log('Starting quiz generation with:', {
        model: selectedModel,
        numQuestions,
        difficulty,
        questionTypes: selectedQuestionTypes,
        mixTypes,
        materialTitle: material.title,
      });

      // Generate quiz using Ollama
      let quiz: QuizGenerationResult;
      try {
        quiz = await ollamaService.generateQuiz({
          model: selectedModel!,
          materialTitle: material.title,
          learningObjectives: material.learning_objectives || undefined,
          materialContent,
          numberOfQuestions: numQuestions,
          difficulty,
          questionTypes: selectedQuestionTypes,
          mixTypes: mixTypes,
        });
        console.log('Quiz generated successfully:', {
          title: quiz.title,
          questionCount: quiz.questions.length,
        });
      } catch (quizError: any) {
        console.error('Quiz generation error:', quizError);
        setOllamaError(quizError.message || 'Failed to generate quiz from AI model.');
        throw new Error(`Quiz generation failed: ${quizError.message || 'Unknown error occurred'}`);
      }

      // Validate generated quiz
      if (!quiz || !quiz.questions || quiz.questions.length === 0) {
        throw new Error('Generated quiz is empty or invalid. Please try again.');
      }

      // Add points to each question
      const quizWithPoints = {
        ...quiz,
        questions: quiz.questions.map((q) => ({
          ...q,
          points: pointsValue,
        })),
      };

      // Combine deadline date and time if both are set
      let deadlineTimestamp: string | null = null;
      if (hasDeadline && deadlineDate && deadlineTime) {
        const deadline = new Date(deadlineDate);
        deadline.setHours(deadlineTime.getHours());
        deadline.setMinutes(deadlineTime.getMinutes());
        deadline.setSeconds(0);
        deadline.setMilliseconds(0);
        deadlineTimestamp = deadline.toISOString();
      }

      console.log('Saving quiz to Supabase...');
      
      // Save quiz to Supabase
      const { data: savedQuiz, error: saveError } = await supabase
        .from('quizzes')
        .insert({
          teacher_id: user.id,
          class_id: classId,
          material_id: materialId,
          title: quizWithPoints.title,
          description: quizWithPoints.description || null,
          number_of_questions: numQuestions,
          difficulty: difficulty,
          question_types: selectedQuestionTypes,
          mix_types: mixTypes,
          points_per_question: pointsValue,
          deadline: deadlineTimestamp,
          questions: quizWithPoints.questions,
          ai_model: selectedModel,
          status: 'draft', // New quizzes start as draft
        })
        .select()
        .single();

      if (saveError) {
        console.error('Error saving quiz to Supabase:', saveError);
        console.error('Quiz data that failed to save:', {
          teacher_id: user.id,
          class_id: classId,
          material_id: materialId,
          title: quizWithPoints.title,
          questionCount: quizWithPoints.questions.length,
        });
        throw new Error(`Failed to save quiz: ${saveError.message}. Please check your database connection.`);
      }

      console.log('Quiz saved successfully:', savedQuiz?.id);
      setGeneratedQuiz(quizWithPoints);
      // Don't show alert, the modal will open automatically
    } catch (error: any) {
      console.error('Error in handleGenerateQuiz:', error);
      console.error('Error stack:', error.stack);
      const errorMessage = error.message || 'Unable to generate quiz from material. Please try again.';
      setOllamaError(errorMessage);
      Alert.alert(
        'Generation Failed', 
        errorMessage,
        [
          { text: 'OK', style: 'default' },
          { text: 'Retry', onPress: () => handleGenerateQuiz(), style: 'default' }
        ]
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const renderQuizQuestion = (question: any, index: number) => {
    const questionType = question.type || 'multiple_choice';
    const typeLabel = questionTypeOptions.find(opt => opt.value === questionType)?.label || questionType;

    return (
      <Card key={index} style={styles.questionCard} mode="elevated">
        <Card.Content>
          <View style={styles.questionHeader}>
            <View style={styles.questionNumberContainer}>
              <Avatar.Text 
                size={36} 
                label={(index + 1).toString()} 
                style={styles.questionNumberAvatar}
              />
              <View style={styles.questionHeaderContent}>
                <View style={styles.questionTitleRow}>
                  <Text variant="titleMedium" style={styles.questionNumber}>
                    Question {index + 1}
                  </Text>
                  {question.points && (
                    <Chip compact icon="star" style={styles.pointsBadge} textStyle={styles.pointsBadgeText}>
                      {question.points} pt{question.points !== 1 ? 's' : ''}
                    </Chip>
                  )}
                </View>
                <Chip compact icon="format-list-bulleted" style={styles.typeChip} textStyle={styles.typeChipText}>
                  {typeLabel}
                </Chip>
              </View>
            </View>
          </View>
          <View style={styles.questionBody}>
            <Text variant="titleMedium" style={styles.questionText}>
              {question.question}
            </Text>

          {/* Multiple Choice / True False */}
          {(questionType === 'multiple_choice' || questionType === 'true_false') && question.options && (
            <View style={styles.optionsContainer}>
              {question.options.map((option: string, optIndex: number) => {
                const isCorrect = optIndex === question.correctAnswer;
                // Remove any existing letter prefix (A., B., C., etc.) from the option
                const cleanOption = option.replace(/^[A-Z]\.\s*/, '').trim();
                return (
                  <View
                    key={optIndex}
                    style={[
                      styles.optionRow,
                      isCorrect && styles.correctOption
                    ]}
                  >
                    <Chip
                      compact
                      icon={isCorrect ? 'check-circle' : 'circle-outline'}
                      style={[
                        styles.optionChip,
                        isCorrect && styles.correctChip
                      ]}
                      textStyle={isCorrect ? styles.correctText : undefined}
                    >
                      {String.fromCharCode(65 + optIndex)}. {cleanOption}
                    </Chip>
                  </View>
                );
              })}
            </View>
          )}

          {/* Short Answer / Essay */}
          {(questionType === 'short_answer' || questionType === 'essay') && (
            <View style={styles.answerContainer}>
              <Text variant="labelMedium" style={styles.answerLabel}>
                Expected Answer / Key Points:
              </Text>
              <View style={styles.answerBox}>
                <Text variant="bodyMedium" style={styles.answerText}>
                  {typeof question.correctAnswer === 'string' ? question.correctAnswer : JSON.stringify(question.correctAnswer)}
                </Text>
              </View>
            </View>
          )}


          {/* Explanation */}
          {question.explanation && (
            <View style={styles.explanationContainer}>
              <Text variant="labelSmall" style={styles.explanationLabel}>
                Explanation:
              </Text>
              <Text variant="bodyMedium" style={styles.explanationText}>
                {question.explanation}
              </Text>
            </View>
          )}
          </View>
        </Card.Content>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header elevated>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Generate Quiz" />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <Avatar.Icon size={64} icon="book-open-variant" style={styles.loadingIcon} />
          <ActivityIndicator animating size="large" color="#0B57D0" />
          <Text variant="titleMedium" style={styles.loadingText}>Loading material...</Text>
          <Text variant="bodySmall" style={styles.loadingSubtext}>
            Please wait while we fetch the material information
          </Text>
        </View>
      </View>
    );
  }

  if (!material) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header elevated>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Generate Quiz" />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <Text>Material not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header elevated>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Generate Quiz" subtitle={material.title} />
      </Appbar.Header>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <Card style={styles.materialCard} mode="elevated">
              <Card.Title 
                title="Material Information" 
                titleStyle={styles.cardTitle}
                left={(props) => <Avatar.Icon {...props} icon="book-open-variant" size={40} style={styles.cardIcon} />}
                right={(props) => (
                  <IconButton
                    {...props}
                    icon={isMaterialCardExpanded ? 'chevron-up' : 'chevron-down'}
                    size={24}
                    onPress={() => setIsMaterialCardExpanded(!isMaterialCardExpanded)}
                  />
                )}
              />
              {isMaterialCardExpanded && (
                <Card.Content>
                  <View style={styles.materialHeader}>
                    <Text variant="headlineSmall" style={styles.materialTitle}>
                      {material.title}
                    </Text>
                  </View>
                  {material.learning_objectives && (
                    <View style={styles.infoSection}>
                      <View style={styles.sectionHeader}>
                        <Chip compact icon="target" style={styles.sectionChip}>
                          Learning Objectives
                        </Chip>
                      </View>
                      <Text variant="bodyLarge" style={styles.sectionText}>
                        {material.learning_objectives}
                      </Text>
                    </View>
                  )}
                  {material.standards && (
                    <View style={styles.infoSection}>
                      <View style={styles.sectionHeader}>
                        <Chip compact icon="certificate" style={styles.sectionChip}>
                          Standards
                        </Chip>
                      </View>
                      <Text variant="bodyLarge" style={styles.sectionText}>
                        {material.standards}
                      </Text>
                    </View>
                  )}
                </Card.Content>
              )}
            </Card>

            <Card style={styles.configCard} mode="elevated">
              <Card.Title 
                title="Quiz Configuration" 
                titleStyle={styles.cardTitle}
                left={(props) => <Avatar.Icon {...props} icon="cog" size={40} style={styles.cardIcon} />}
              />
              <Card.Content style={styles.configContent}>
                <View style={styles.configSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Chip compact icon="robot" style={styles.sectionLabelChip}>
                      AI Model
                    </Chip>
                  </View>
                  <Menu
                    visible={modelMenuVisible}
                    onDismiss={() => setModelMenuVisible(false)}
                    anchor={
                      <Button
                        mode="outlined"
                        icon="chevron-down"
                        disabled={ollamaModels.length === 0}
                        onPress={() => setModelMenuVisible(true)}
                        style={styles.modelPickerButton}
                        contentStyle={styles.modelButtonContent}
                      >
                        {selectedModel || 'No models detected'}
                      </Button>
                    }
                  >
                    {ollamaModels.map((model) => (
                      <Menu.Item
                        key={model.name}
                        onPress={() => {
                          setSelectedModel(model.name);
                          setModelMenuVisible(false);
                        }}
                        title={model.name}
                        leadingIcon="robot-happy"
                      />
                    ))}
                  </Menu>
                  {ollamaError && (
                    <View style={styles.errorContainer}>
                      <HelperText type="error" style={styles.errorText} visible>
                        {ollamaError}
                      </HelperText>
                      <Button
                        mode="outlined"
                        icon="refresh"
                        onPress={() => {
                          setOllamaError(null);
                          loadOllamaModels();
                        }}
                        style={styles.retryButton}
                        compact
                      >
                        Retry
                      </Button>
                    </View>
                  )}
                </View>

                <View style={styles.configSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Chip compact icon="numeric" style={styles.sectionLabelChip}>
                      Number of Questions
                    </Chip>
                  </View>
                  <TextInput
                    label="Questions"
                    mode="outlined"
                    value={numberOfQuestions}
                    onChangeText={handleNumberOfQuestionsChange}
                    keyboardType="number-pad"
                    style={styles.input}
                    error={!!numberOfQuestionsError}
                    left={<TextInput.Icon icon="numeric" />}
                  />
                  {numberOfQuestionsError ? (
                    <HelperText type="error" style={styles.helperTextInline}>
                      {numberOfQuestionsError}
                    </HelperText>
                  ) : (
                    <HelperText type="info" style={styles.helperTextInline}>
                      Enter a number between 1 and 20
                    </HelperText>
                  )}
                </View>

                <View style={styles.configSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Chip compact icon="star" style={styles.sectionLabelChip}>
                      Points System
                    </Chip>
                  </View>
                  <TextInput
                    label="Points per Question"
                    mode="outlined"
                    value={pointsPerQuestion}
                    onChangeText={handlePointsPerQuestionChange}
                    keyboardType="number-pad"
                    style={styles.input}
                    error={!!pointsPerQuestionError}
                    left={<TextInput.Icon icon="star-outline" />}
                  />
                  {pointsPerQuestionError ? (
                    <HelperText type="error" style={styles.helperTextInline}>
                      {pointsPerQuestionError}
                    </HelperText>
                  ) : (
                    <HelperText type="info" style={styles.helperTextInline}>
                      {numberOfQuestions && pointsPerQuestion
                        ? `Total points: ${parseInt(numberOfQuestions, 10) * (parseInt(pointsPerQuestion, 10) || 1)}`
                        : 'Enter points per question (1-100)'}
                    </HelperText>
                  )}
                </View>

                <View style={styles.configSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Chip compact icon="gauge" style={styles.sectionLabelChip}>
                      Difficulty Level
                    </Chip>
                  </View>
                  <View style={styles.difficultyContainer}>
                    <RadioButton.Group
                      onValueChange={(value) => setDifficulty(value as 'easy' | 'medium' | 'hard')}
                      value={difficulty}
                    >
                      <View style={styles.difficultyOption}>
                        <RadioButton value="easy" />
                        <View style={styles.difficultyLabel}>
                          <Text variant="bodyLarge" style={styles.difficultyText}>Easy</Text>
                          <Text variant="bodySmall" style={styles.difficultySubtext}>Basic understanding</Text>
                        </View>
                      </View>
                      <View style={styles.difficultyOption}>
                        <RadioButton value="medium" />
                        <View style={styles.difficultyLabel}>
                          <Text variant="bodyLarge" style={styles.difficultyText}>Medium</Text>
                          <Text variant="bodySmall" style={styles.difficultySubtext}>Moderate challenge</Text>
                        </View>
                      </View>
                      <View style={styles.difficultyOption}>
                        <RadioButton value="hard" />
                        <View style={styles.difficultyLabel}>
                          <Text variant="bodyLarge" style={styles.difficultyText}>Hard</Text>
                          <Text variant="bodySmall" style={styles.difficultySubtext}>Advanced concepts</Text>
                        </View>
                      </View>
                    </RadioButton.Group>
                  </View>
                </View>

                <View style={styles.configSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Chip compact icon="format-list-bulleted" style={styles.sectionLabelChip}>
                      Question Types
                    </Chip>
                  </View>
                  <HelperText type="info" style={styles.helperTextInline}>
                    Select one or more question types to include in your quiz
                  </HelperText>
                  <View style={styles.questionTypesGrid}>
                    {questionTypeOptions.map((typeOption) => {
                      const isSelected = selectedQuestionTypes.includes(typeOption.value);
                      return (
                        <Card
                          key={typeOption.value}
                          style={[
                            styles.questionTypeCard,
                            isSelected && styles.questionTypeCardSelected
                          ]}
                          mode={isSelected ? 'elevated' : 'outlined'}
                          onPress={() => {
                            if (selectedQuestionTypes.includes(typeOption.value)) {
                              setSelectedQuestionTypes(selectedQuestionTypes.filter(t => t !== typeOption.value));
                            } else {
                              setSelectedQuestionTypes([...selectedQuestionTypes, typeOption.value]);
                            }
                          }}
                        >
                          <Card.Content style={styles.questionTypeCardContent}>
                            <View style={styles.questionTypeHeader}>
                              <Checkbox
                                status={isSelected ? 'checked' : 'unchecked'}
                                onPress={() => {}}
                              />
                              <Text variant="titleSmall" style={[
                                styles.questionTypeTitle,
                                isSelected && styles.questionTypeTitleSelected
                              ]}>
                                {typeOption.label}
                              </Text>
                            </View>
                            <Text variant="bodySmall" style={styles.questionTypeDescription}>
                              {typeOption.description}
                            </Text>
                          </Card.Content>
                        </Card>
                      );
                    })}
                  </View>
                  {selectedQuestionTypes.length > 1 && (
                    <Card
                      style={[
                        styles.mixTypesCard,
                        mixTypes && styles.mixTypesCardSelected
                      ]}
                      mode={mixTypes ? 'elevated' : 'outlined'}
                      onPress={() => setMixTypes(!mixTypes)}
                    >
                      <Card.Content style={styles.mixTypesContent}>
                        <Checkbox
                          status={mixTypes ? 'checked' : 'unchecked'}
                          onPress={() => {}}
                        />
                        <View style={styles.mixTypesLabel}>
                          <Text variant="bodyLarge" style={styles.mixTypesText}>
                            Mix question types
                          </Text>
                          <Text variant="bodySmall" style={styles.mixTypesSubtext}>
                            Distribute questions across selected types
                          </Text>
                        </View>
                      </Card.Content>
                    </Card>
                  )}
                  {selectedQuestionTypes.length === 0 && (
                    <HelperText type="error" style={styles.errorText}>
                      Please select at least one question type
                    </HelperText>
                  )}
                </View>

                <View style={styles.configSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Chip compact icon="calendar-clock" style={styles.sectionLabelChip}>
                      Quiz Deadline
                    </Chip>
                  </View>
                  <View style={styles.deadlineContainer}>
                    <View style={styles.deadlineToggle}>
                      <Text variant="bodyLarge" style={styles.deadlineToggleLabel}>
                        Set deadline
                      </Text>
                      <Switch
                        value={hasDeadline}
                        onValueChange={(value) => {
                          setHasDeadline(value);
                          if (!value) {
                            setDeadlineDate(null);
                            setDeadlineTime(null);
                          } else {
                            // Set default to tomorrow at 11:59 PM if no date/time is set
                            if (!deadlineDate) {
                              const tomorrow = new Date();
                              tomorrow.setDate(tomorrow.getDate() + 1);
                              setDeadlineDate(tomorrow);
                            }
                            if (!deadlineTime) {
                              const defaultTime = new Date();
                              defaultTime.setHours(23, 59, 0, 0);
                              setDeadlineTime(defaultTime);
                            }
                          }
                        }}
                      />
                    </View>
                    {hasDeadline && (
                      <View style={styles.deadlineInputs}>
                        <View style={styles.deadlineInput}>
                          <Button
                            mode="outlined"
                            icon="calendar"
                            onPress={() => {
                              setTempDate(deadlineDate || new Date());
                              setShowDatePicker(true);
                            }}
                            style={styles.deadlineButton}
                            contentStyle={styles.deadlineButtonContent}
                          >
                            {deadlineDate
                              ? deadlineDate.toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                })
                              : 'Select Date'}
                          </Button>
                        </View>
                        <View style={styles.deadlineInput}>
                          <Button
                            mode="outlined"
                            icon="clock-outline"
                            onPress={() => {
                              setTempTime(deadlineTime || new Date());
                              setShowTimePicker(true);
                            }}
                            style={styles.deadlineButton}
                            contentStyle={styles.deadlineButtonContent}
                          >
                            {deadlineTime
                              ? deadlineTime.toLocaleTimeString('en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true,
                                })
                              : 'Select Time'}
                          </Button>
                        </View>
                      </View>
                    )}
                    {hasDeadline && deadlineDate && deadlineTime && (
                      <HelperText type="info" style={styles.helperTextInline}>
                        Deadline: {deadlineDate.toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })} at {deadlineTime.toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </HelperText>
                    )}
                  </View>
                </View>

                {ollamaError && (
                  <View style={styles.errorBanner}>
                    <HelperText type="error" style={styles.errorBannerText} visible>
                      ⚠️ {ollamaError}
                    </HelperText>
                  </View>
                )}
                
                <Button
                  mode="contained"
                  icon="robot-excited"
                  onPress={handleGenerateQuiz}
                  loading={isGenerating}
                  disabled={
                    !selectedModel || 
                    isGenerating || 
                    selectedQuestionTypes.length === 0 || 
                    !numberOfQuestions || 
                    numberOfQuestionsError !== null ||
                    pointsPerQuestionError !== null
                  }
                  style={styles.generateButton}
                  contentStyle={styles.generateButtonContent}
                  labelStyle={styles.generateButtonLabel}
                >
                  {isGenerating ? 'Generating Quiz...' : 'Generate Quiz'}
                </Button>
              </Card.Content>
            </Card>
      </ScrollView>

      <Portal>
        {/* Quiz Preview Modal */}
        <Dialog 
          visible={!!generatedQuiz} 
          onDismiss={() => setGeneratedQuiz(null)}
          style={styles.quizModal}
        >
          <Dialog.Title style={styles.quizModalTitle}>
            <View style={styles.quizModalTitleRow}>
              <Avatar.Icon icon="check-circle" size={32} style={styles.successIcon} />
              <Text variant="headlineSmall" style={styles.quizModalTitleText}>
                Quiz Generated Successfully!
              </Text>
            </View>
          </Dialog.Title>
          <Dialog.Content style={styles.quizModalContent}>
            <ScrollView style={styles.quizModalScrollView} showsVerticalScrollIndicator>
              {generatedQuiz && (
                <>
                  <Card style={styles.resultHeaderCard} mode="elevated">
                    <Card.Title
                      title={generatedQuiz.title}
                      subtitle={generatedQuiz.description}
                      titleStyle={styles.resultTitle}
                      subtitleStyle={styles.resultSubtitle}
                    />
                    <Card.Content>
                      <View style={styles.resultStats}>
                        <Chip icon="file-question" style={styles.statChip}>
                          {generatedQuiz.questions.length} Question{generatedQuiz.questions.length !== 1 ? 's' : ''}
                        </Chip>
                        <Chip icon="star" style={styles.pointsChip}>
                          {generatedQuiz.questions.reduce((total, q) => total + (q.points || 1), 0)} Points
                        </Chip>
                        <Chip icon="clock-outline" style={styles.statChip}>
                          Ready to Use
                        </Chip>
                        {hasDeadline && deadlineDate && deadlineTime && (
                          <Chip icon="calendar-clock" style={styles.deadlineChip}>
                            Due: {deadlineDate.toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })} {deadlineTime.toLocaleTimeString('en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: true,
                            })}
                          </Chip>
                        )}
                      </View>
                    </Card.Content>
                  </Card>

                  {generatedQuiz.questions.map((question, index) => renderQuizQuestion(question, index))}
                </>
              )}
            </ScrollView>
          </Dialog.Content>
          <Dialog.Actions style={styles.quizModalActions}>
            <Button
              mode="outlined"
              icon="close"
              onPress={() => setGeneratedQuiz(null)}
              style={styles.closeButton}
            >
              Close
            </Button>
            <Button
              mode="contained"
              icon="refresh"
              onPress={() => {
                setGeneratedQuiz(null);
                // Reset form for new quiz
              }}
              style={styles.newQuizButtonModal}
            >
              Generate New Quiz
            </Button>
          </Dialog.Actions>
        </Dialog>

        {/* Date Picker Dialog */}
        <Dialog visible={showDatePicker} onDismiss={() => setShowDatePicker(false)}>
          <Dialog.Title>Select Date</Dialog.Title>
          <Dialog.Content>
            <View style={styles.datePickerContainer}>
              <TextInput
                label="Year"
                mode="outlined"
                value={tempDate.getFullYear().toString()}
                onChangeText={(text) => {
                  const year = parseInt(text) || tempDate.getFullYear();
                  const newDate = new Date(tempDate);
                  newDate.setFullYear(year);
                  setTempDate(newDate);
                }}
                keyboardType="number-pad"
                style={styles.dateInput}
              />
              <TextInput
                label="Month"
                mode="outlined"
                value={(tempDate.getMonth() + 1).toString()}
                onChangeText={(text) => {
                  const month = Math.max(1, Math.min(12, parseInt(text) || tempDate.getMonth() + 1));
                  const newDate = new Date(tempDate);
                  newDate.setMonth(month - 1);
                  setTempDate(newDate);
                }}
                keyboardType="number-pad"
                style={styles.dateInput}
              />
              <TextInput
                label="Day"
                mode="outlined"
                value={tempDate.getDate().toString()}
                onChangeText={(text) => {
                  const day = Math.max(1, Math.min(31, parseInt(text) || tempDate.getDate()));
                  const newDate = new Date(tempDate);
                  newDate.setDate(day);
                  setTempDate(newDate);
                }}
                keyboardType="number-pad"
                style={styles.dateInput}
              />
            </View>
            <HelperText type="info" style={styles.helperTextInline}>
              Selected: {tempDate.toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </HelperText>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setShowDatePicker(false)}>Cancel</Button>
            <Button
              onPress={() => {
                if (tempDate >= new Date()) {
                  setDeadlineDate(tempDate);
                  setShowDatePicker(false);
                } else {
                  Alert.alert('Invalid Date', 'Please select a future date.');
                }
              }}
              mode="contained"
            >
              Confirm
            </Button>
          </Dialog.Actions>
        </Dialog>

        {/* Time Picker Dialog */}
        <Dialog visible={showTimePicker} onDismiss={() => setShowTimePicker(false)}>
          <Dialog.Title>Select Time</Dialog.Title>
          <Dialog.Content>
            <View style={styles.timePickerContainer}>
              <TextInput
                label="Hour (1-12)"
                mode="outlined"
                value={(tempTime.getHours() % 12 || 12).toString()}
                onChangeText={(text) => {
                  const hour = Math.max(1, Math.min(12, parseInt(text) || (tempTime.getHours() % 12 || 12)));
                  const newTime = new Date(tempTime);
                  const currentHour24 = newTime.getHours();
                  const isPM = currentHour24 >= 12;
                  newTime.setHours(isPM ? hour + 12 : hour);
                  setTempTime(newTime);
                }}
                keyboardType="number-pad"
                style={styles.timeInput}
              />
              <TextInput
                label="Minute (0-59)"
                mode="outlined"
                value={tempTime.getMinutes().toString().padStart(2, '0')}
                onChangeText={(text) => {
                  const minute = Math.max(0, Math.min(59, parseInt(text) || tempTime.getMinutes()));
                  const newTime = new Date(tempTime);
                  newTime.setMinutes(minute);
                  setTempTime(newTime);
                }}
                keyboardType="number-pad"
                style={styles.timeInput}
              />
              <View style={styles.ampmContainer}>
                <Button
                  mode={tempTime.getHours() < 12 ? 'contained' : 'outlined'}
                  onPress={() => {
                    const newTime = new Date(tempTime);
                    if (newTime.getHours() >= 12) {
                      newTime.setHours(newTime.getHours() - 12);
                    }
                    setTempTime(newTime);
                  }}
                  style={styles.ampmButton}
                >
                  AM
                </Button>
                <Button
                  mode={tempTime.getHours() >= 12 ? 'contained' : 'outlined'}
                  onPress={() => {
                    const newTime = new Date(tempTime);
                    if (newTime.getHours() < 12) {
                      newTime.setHours(newTime.getHours() + 12);
                    }
                    setTempTime(newTime);
                  }}
                  style={styles.ampmButton}
                >
                  PM
                </Button>
              </View>
            </View>
            <HelperText type="info" style={styles.helperTextInline}>
              Selected: {tempTime.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })}
            </HelperText>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setShowTimePicker(false)}>Cancel</Button>
            <Button
              onPress={() => {
                setDeadlineTime(tempTime);
                setShowTimePicker(false);
              }}
              mode="contained"
            >
              Confirm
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
    padding: 20,
    gap: 20,
    paddingBottom: 48,
  },
  card: {
    borderRadius: 20,
    elevation: 2,
  },
  materialCard: {
    borderRadius: 20,
    elevation: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  configCard: {
    borderRadius: 20,
    elevation: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  resultHeaderCard: {
    borderRadius: 20,
    elevation: 4,
    backgroundColor: '#F0F7FF',
    borderWidth: 2,
    borderColor: '#0B57D0',
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  cardIcon: {
    backgroundColor: '#0B57D0',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 40,
  },
  loadingIcon: {
    backgroundColor: '#0B57D0',
    marginBottom: 24,
  },
  loadingText: {
    marginTop: 24,
    fontSize: 18,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  loadingSubtext: {
    marginTop: 8,
    fontSize: 14,
    color: 'rgba(0,0,0,0.6)',
    textAlign: 'center',
  },
  materialHeader: {
    marginBottom: 16,
  },
  materialTitle: {
    fontWeight: '700',
    color: '#1A1A1A',
    lineHeight: 28,
  },
  infoSection: {
    marginTop: 20,
    padding: 16,
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#0B57D0',
  },
  sectionHeader: {
    marginBottom: 8,
  },
  sectionChip: {
    backgroundColor: '#E3F2FD',
  },
  sectionText: {
    color: '#424242',
    lineHeight: 22,
  },
  configContent: {
    paddingTop: 8,
  },
  configSection: {
    marginBottom: 24,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  sectionHeaderRow: {
    marginBottom: 12,
  },
  sectionLabelChip: {
    backgroundColor: '#E8F5E9',
  },
  label: {
    marginBottom: 12,
    fontWeight: '600',
    fontSize: 16,
  },
  modelPickerRow: {
    marginBottom: 16,
  },
  modelPickerButton: {
    alignSelf: 'flex-start',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#0B57D0',
  },
  modelButtonContent: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  errorText: {
    marginTop: 8,
    fontSize: 13,
  },
  input: {
    marginBottom: 4,
    backgroundColor: '#FFFFFF',
  },
  helperTextInline: {
    marginTop: 4,
    marginBottom: 8,
  },
  difficultyContainer: {
    marginTop: 8,
  },
  difficultyOption: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 8,
    padding: 12,
    backgroundColor: '#FAFAFA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  difficultyLabel: {
    marginLeft: 12,
    flex: 1,
  },
  difficultyText: {
    fontWeight: '600',
    color: '#1A1A1A',
  },
  difficultySubtext: {
    color: 'rgba(0,0,0,0.6)',
    marginTop: 2,
  },
  questionTypesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
  },
  questionTypeCard: {
    width: '48%',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#E0E0E0',
  },
  questionTypeCardSelected: {
    borderColor: '#0B57D0',
    backgroundColor: '#F0F7FF',
    elevation: 4,
  },
  questionTypeCardContent: {
    padding: 12,
  },
  questionTypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  questionTypeTitle: {
    fontWeight: '600',
    flex: 1,
  },
  questionTypeTitleSelected: {
    color: '#0B57D0',
  },
  questionTypeDescription: {
    color: 'rgba(0,0,0,0.7)',
    fontSize: 12,
    lineHeight: 16,
  },
  mixTypesCard: {
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#E0E0E0',
  },
  mixTypesCardSelected: {
    borderColor: '#4CAF50',
    backgroundColor: '#F1F8F4',
  },
  mixTypesContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
  },
  mixTypesLabel: {
    flex: 1,
  },
  mixTypesText: {
    fontWeight: '600',
  },
  mixTypesSubtext: {
    color: 'rgba(0,0,0,0.6)',
    marginTop: 2,
  },
  generateButton: {
    marginTop: 24,
    borderRadius: 16,
    paddingVertical: 4,
    elevation: 4,
    backgroundColor: '#0B57D0',
  },
  generateButtonContent: {
    paddingVertical: 12,
  },
  generateButtonLabel: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  divider: {
    marginVertical: 16,
    height: 2,
  },
  resultTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0B57D0',
  },
  resultSubtitle: {
    fontSize: 14,
    color: 'rgba(0,0,0,0.7)',
  },
  successIcon: {
    backgroundColor: '#4CAF50',
  },
  newQuizButton: {
    borderRadius: 12,
  },
  resultStats: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  statChip: {
    backgroundColor: '#E3F2FD',
  },
  questionCard: {
    marginBottom: 20,
    borderRadius: 16,
    elevation: 3,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  questionHeader: {
    marginBottom: 16,
  },
  questionNumberContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  questionNumberAvatar: {
    backgroundColor: '#0B57D0',
  },
  questionNumber: {
    fontWeight: '700',
    color: '#1A1A1A',
    fontSize: 18,
  },
  questionBody: {
    marginTop: 8,
  },
  questionText: {
    marginBottom: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    lineHeight: 24,
    fontSize: 16,
  },
  optionsContainer: {
    gap: 8,
    marginBottom: 12,
  },
  optionRow: {
    marginVertical: 4,
  },
  correctOption: {
    backgroundColor: '#E8F5E9',
    borderRadius: 8,
    padding: 4,
  },
  optionChip: {
    alignSelf: 'flex-start',
  },
  correctChip: {
    backgroundColor: '#4CAF50',
  },
  correctText: {
    color: '#fff',
    fontWeight: '600',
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
  typeChip: {
    backgroundColor: '#E3F2FD',
    marginTop: 4,
  },
  typeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0B57D0',
  },
  questionTypesSection: {
    marginVertical: 16,
  },
  helperText: {
    marginBottom: 12,
  },
  checkboxOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 8,
    gap: 8,
  },
  checkboxLabel: {
    flex: 1,
  },
  checkboxText: {
    fontWeight: '500',
  },
  checkboxDescription: {
    color: 'rgba(0,0,0,0.6)',
    marginTop: 2,
  },
  answerContainer: {
    marginTop: 12,
    marginBottom: 12,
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
  },
  answerText: {
    color: 'rgba(0,0,0,0.8)',
  },
  deadlineContainer: {
    marginTop: 8,
  },
  deadlineToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    padding: 12,
    backgroundColor: '#FAFAFA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  deadlineToggleLabel: {
    fontWeight: '600',
    color: '#1A1A1A',
  },
  deadlineInputs: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  deadlineInput: {
    flex: 1,
  },
  deadlineButton: {
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#0B57D0',
  },
  deadlineButtonContent: {
    paddingVertical: 8,
  },
  deadlineChip: {
    backgroundColor: '#FFF3E0',
  },
  datePickerContainer: {
    flexDirection: 'row',
    gap: 12,
    marginVertical: 16,
  },
  dateInput: {
    flex: 1,
  },
  timePickerContainer: {
    marginVertical: 16,
  },
  timeInput: {
    marginBottom: 12,
  },
  ampmContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  ampmButton: {
    flex: 1,
  },
  pointsChip: {
    backgroundColor: '#FFF9C4',
  },
  pointsBadge: {
    backgroundColor: '#FFC107',
    marginLeft: 8,
  },
  pointsBadgeText: {
    color: '#1A1A1A',
    fontWeight: '700',
    fontSize: 12,
  },
  questionHeaderContent: {
    flex: 1,
  },
  questionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  quizModal: {
    maxHeight: '90%',
    borderRadius: 20,
  },
  quizModalTitle: {
    padding: 20,
    paddingBottom: 12,
  },
  quizModalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  quizModalTitleText: {
    fontWeight: '700',
    color: '#0B57D0',
    flex: 1,
  },
  quizModalContent: {
    maxHeight: 500,
    paddingHorizontal: 0,
  },
  quizModalScrollView: {
    padding: 20,
    gap: 16,
  },
  quizModalActions: {
    padding: 16,
    gap: 12,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  closeButton: {
    borderRadius: 12,
  },
  newQuizButtonModal: {
    borderRadius: 12,
    backgroundColor: '#0B57D0',
  },
  errorContainer: {
    marginTop: 8,
    gap: 8,
  },
  retryButton: {
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  errorBanner: {
    marginTop: 16,
    marginBottom: 8,
    padding: 12,
    backgroundColor: '#FFEBEE',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F44336',
  },
  errorBannerText: {
    color: '#C62828',
    fontWeight: '600',
  },
});

