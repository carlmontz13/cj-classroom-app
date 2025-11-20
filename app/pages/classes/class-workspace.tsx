import { OllamaModelSummary, ollamaService, QuizGenerationResult } from '@/lib/ollama/service';
import { supabase } from '@/lib/supabase/client';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Button,
  Card,
  Chip,
  Dialog,
  HelperText,
  IconButton,
  Menu,
  Portal,
  Text,
  TextInput,
  useTheme
} from 'react-native-paper';

type MaterialStatus = 'draft' | 'published' | 'archived';

interface ClassRecord {
  id: string;
  name: string;
  subject?: string | null;
  section?: string | null;
  class_code: string;
  color?: string | null;
}

interface ClassMaterial {
  id: string;
  teacher_id: string;
  class_id: string;
  title: string;
  learning_objectives?: string | null;
  standards?: string | null;
  duration_minutes?: number | null;
  input_description?: string | null;
  ai_generated_content?: string | null;
  resources?: any[] | null;
  status: MaterialStatus;
  created_at: string;
  updated_at: string;
}

interface MaterialFormState {
  title: string;
  learning_objectives: string;
  standards: string;
  duration_minutes: string;
  input_description: string;
  ai_generated_content: string;
  resources: string;
  status: MaterialStatus;
}

const defaultFormState: MaterialFormState = {
  title: '',
  learning_objectives: '',
  standards: '',
  duration_minutes: '',
  input_description: '',
  ai_generated_content: '',
  resources: '[]',
  status: 'draft',
};

const formatDate = (value?: string | null, fallback = 'Not available') => {
  if (!value) return fallback;
  const date = new Date(value);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function ClassWorkspaceScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const classId = params.id;
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [classData, setClassData] = useState<ClassRecord | null>(null);
  const [materials, setMaterials] = useState<ClassMaterial[]>([]);
  const [formState, setFormState] = useState<MaterialFormState>(defaultFormState);
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [isGeneratingMaterial, setIsGeneratingMaterial] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [ollamaModels, setOllamaModels] = useState<OllamaModelSummary[]>([]);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [modelMenuVisible, setModelMenuVisible] = useState(false);
  const [expandedMaterials, setExpandedMaterials] = useState<Set<string>>(new Set());

  const contentMaxWidth = 1200;
  const horizontalPadding = windowWidth >= 1280 ? 48 : windowWidth >= 1000 ? 36 : windowWidth >= 720 ? 24 : 16;
  const stackAnalyticsRows = windowWidth < 720;
  const stackQuizzesActions = windowWidth < 560;
  const stackMaterialHeader = windowWidth < 540;

  const loadWorkspaceData = useCallback(async () => {
    if (!classId) return;

    setIsRefreshing(true);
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

      setCurrentUserId(user.id);

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (profileError) throw profileError;
      if (profile?.role !== 'teacher') {
        Alert.alert('Access denied', 'Only teachers can manage instructional materials.');
        router.back();
        return;
      }

      const { data: classInfo, error: classError } = await supabase
        .from('classes')
        .select('id, name, subject, section, class_code, color, created_by')
        .eq('id', classId)
        .eq('created_by', user.id)
        .single();

      if (classError || !classInfo) {
        Alert.alert('Error', 'Class not found or you do not have access.');
        router.back();
        return;
      }

      setClassData(classInfo as ClassRecord);

      const { data: materialsData, error: materialsError } = await supabase
        .from('class_materials')
        .select('*')
        .eq('class_id', classId)
        .order('created_at', { ascending: false });

      if (materialsError) throw materialsError;

      setMaterials(materialsData || []);
    } catch (error: any) {
      console.error('Error loading workspace', error);
      Alert.alert('Error', error.message || 'Unable to load class workspace.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [classId]);

  const loadOllamaModels = useCallback(async () => {
    setIsLoadingModels(true);
    setOllamaError(null);
    try {
      const models = await ollamaService.listModels();
      setOllamaModels(models);
      if (models.length === 0) {
        setOllamaError('No Ollama models detected. Use `ollama pull <model>` to add one.');
      }
    } catch (error: any) {
      console.error('Error loading Ollama models', error);
      setOllamaError(error.message || 'Unable to reach the Ollama service.');
    } finally {
      setIsLoadingModels(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadWorkspaceData();
      loadOllamaModels();
    }, [loadWorkspaceData, loadOllamaModels])
  );

  useEffect(() => {
    if (!selectedModel && ollamaModels.length > 0) {
      setSelectedModel(ollamaModels[0].name);
    } else if (selectedModel && ollamaModels.length > 0) {
      const stillAvailable = ollamaModels.some((model) => model.name === selectedModel);
      if (!stillAvailable) {
        setSelectedModel(ollamaModels[0].name);
      }
    } else if (ollamaModels.length === 0) {
      setSelectedModel(null);
    }
  }, [selectedModel, ollamaModels]);

  const enrichedMaterials = useMemo(() => {
    return materials.map((material) => {
      const resourceCount = Array.isArray(material.resources) ? material.resources.length : 0;
      return {
        ...material,
        resourceCount,
      };
    });
  }, [materials]);

  const analytics = useMemo(() => {
    const published = materials.filter((material) => material.status === 'published').length;
    const drafts = materials.filter((material) => material.status === 'draft').length;
    const archived = materials.filter((material) => material.status === 'archived').length;
    const durations = materials
      .map((material) => material.duration_minutes)
      .filter((value): value is number => typeof value === 'number' && !Number.isNaN(value));
    const avgDuration =
      durations.length > 0 ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : 0;
    const objectiveCoverage = materials.filter(
      (material) => material.learning_objectives && material.learning_objectives.trim().length > 0
    ).length;
    const aiCoverage = materials.filter(
      (material) => material.ai_generated_content && material.ai_generated_content.trim().length > 0
    ).length;

    return {
      totalMaterials: materials.length,
      published,
      drafts,
      archived,
      avgDuration,
      objectiveCoverage,
      aiCoverage,
      recent: materials.slice(0, 3),
    };
  }, [materials]);

  const handleOpenCreateMaterial = () => {
    setEditingMaterialId(null);
    setFormState(defaultFormState);
    if (!selectedModel && ollamaModels.length > 0) {
      setSelectedModel(ollamaModels[0].name);
    }
    setFormVisible(true);
  };

  const handleEditMaterial = (material: ClassMaterial) => {
    setEditingMaterialId(material.id);
    setFormState({
      title: material.title,
      learning_objectives: material.learning_objectives || '',
      standards: material.standards || '',
      duration_minutes: material.duration_minutes?.toString() || '',
      input_description: material.input_description || '',
      ai_generated_content: material.ai_generated_content || '',
      resources: material.resources ? JSON.stringify(material.resources, null, 2) : '[]',
      status: material.status,
    });
    setFormVisible(true);
  };

  const handleDeleteMaterial = (materialId: string) => {
    Alert.alert('Delete material', 'Remove this material permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase.from('class_materials').delete().eq('id', materialId).eq('class_id', classId);
            if (error) throw error;
            await loadWorkspaceData();
          } catch (error: any) {
            Alert.alert('Error', error.message || 'Unable to delete material.');
          }
        },
      },
    ]);
  };

  const handleGenerateMaterial = async () => {
    if (!classId || !currentUserId) return;
    if (!selectedModel) {
      Alert.alert('Missing model', 'Select an Ollama model before generating.');
      return;
    }
    if (!formState.title.trim()) {
      Alert.alert('Missing title', 'Please provide a title for the material.');
      return;
    }
    if (!formState.learning_objectives.trim()) {
      Alert.alert('Missing objectives', 'Provide learning objectives to guide AI output.');
      return;
    }
    if (!formState.input_description.trim()) {
      Alert.alert('Missing prompt', 'Describe the lesson or topic for AI generation.');
      return;
    }

    setIsGeneratingMaterial(true);

    try {
      const generation = await ollamaService.generateLessonPlan({
        model: selectedModel,
        teacherPrompt: formState.input_description,
        learningObjectives: formState.learning_objectives,
        durationMinutes: formState.duration_minutes,
        standards: formState.standards,
      });

      const resourcesJson = JSON.stringify(generation.resources, null, 2);

      const payload = {
        title: formState.title.trim(),
        learning_objectives: formState.learning_objectives.trim() || null,
        standards: formState.standards.trim() || null,
        duration_minutes: formState.duration_minutes ? Number(formState.duration_minutes) : null,
        input_description: formState.input_description.trim() || null,
        ai_generated_content: generation.lessonPlan,
        resources: generation.resources,
        status: formState.status,
      };

      if (editingMaterialId) {
        const { error } = await supabase
          .from('class_materials')
          .update(payload)
          .eq('id', editingMaterialId)
          .eq('class_id', classId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('class_materials').insert([
          {
            ...payload,
            class_id: classId,
            teacher_id: currentUserId,
          },
        ]);
        if (error) throw error;
      }

      setFormState((prev) => ({
        ...prev,
        ai_generated_content: generation.lessonPlan,
        resources: resourcesJson,
      }));

      Alert.alert('Material generated', 'AI lesson plan created and saved to this class.');
      setFormVisible(false);
      setFormState(defaultFormState);
      setEditingMaterialId(null);
      await loadWorkspaceData();
    } catch (error: any) {
      console.error('Error generating lesson plan', error);
      Alert.alert('Generation failed', error.message || 'Unable to generate lesson plan.');
    } finally {
      setIsGeneratingMaterial(false);
    }
  };

  const openResourceLink = (url?: string) => {
    if (!url) return;
    Linking.openURL(url).catch(() => Alert.alert('Unable to open link', 'Please try again later.'));
  };

  const handleStatusToggle = async (material: ClassMaterial) => {
    try {
      const nextStatus = material.status === 'published' ? 'draft' : 'published';
      const { error } = await supabase
        .from('class_materials')
        .update({ status: nextStatus })
        .eq('id', material.id);
      if (error) throw error;
      await loadWorkspaceData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Unable to update material status.');
    }
  };

  const generateQuizFromMaterial = async (material: ClassMaterial) => {
    console.log('generateQuizFromMaterial called', { materialId: material.id, status: material.status });
    
    // Use setTimeout to ensure Alert is called in next tick
    setTimeout(() => {
      if (!selectedModel) {
        Alert.alert('Missing model', 'Select an Ollama model before generating a quiz.');
        return;
      }

      if (material.status !== 'published') {
        Alert.alert('Material not published', 'Only published materials can be used to generate quizzes.');
        return;
      }

      if (!material.ai_generated_content && !material.learning_objectives) {
        Alert.alert('Insufficient content', 'Material must have either AI-generated content or learning objectives to generate a quiz.');
        return;
      }

      Alert.alert(
        'Generate Quiz',
        `Generate a quiz based on "${material.title}"?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Generate',
            onPress: async () => {
              setIsGeneratingMaterial(true);
              try {
                // Combine material content for quiz generation
                const materialContent = [
                  material.title,
                  material.learning_objectives ? `Learning Objectives: ${material.learning_objectives}` : '',
                  material.ai_generated_content || '',
                  material.standards ? `Standards: ${material.standards}` : '',
                ]
                  .filter(Boolean)
                  .join('\n\n');

                const quiz = await ollamaService.generateQuiz({
                  model: selectedModel,
                  materialTitle: material.title,
                  learningObjectives: material.learning_objectives || undefined,
                  materialContent,
                  numberOfQuestions: 5,
                  difficulty: 'medium',
                });

                // Display the quiz result
                const quizText = formatQuizForDisplay(quiz);
                Alert.alert(
                  'Quiz Generated',
                  `Successfully generated ${quiz.questions.length} questions.\n\n${quizText}`,
                  [
                    { text: 'OK' },
                    {
                      text: 'Copy to Clipboard',
                      onPress: () => {
                        // Note: Clipboard functionality would need to be implemented
                        // For now, we'll just show the alert
                        Alert.alert('Quiz Generated', 'Quiz content is displayed above. Copy functionality can be added later.');
                      },
                    },
                  ],
                  { cancelable: true }
                );
              } catch (error: any) {
                console.error('Error generating quiz', error);
                Alert.alert('Generation failed', error.message || 'Unable to generate quiz from material.');
              } finally {
                setIsGeneratingMaterial(false);
              }
            },
          },
        ]
      );
    }, 100);
  };

  const formatQuizForDisplay = (quiz: QuizGenerationResult): string => {
    let text = `Title: ${quiz.title}\n`;
    if (quiz.description) {
      text += `Description: ${quiz.description}\n`;
    }
    text += `\nQuestions:\n\n`;

    quiz.questions.forEach((q, index) => {
      text += `${index + 1}. ${q.question}\n`;
      if (q.options && Array.isArray(q.options)) {
        q.options.forEach((option, optIndex) => {
          const label = String.fromCharCode(65 + optIndex); // A, B, C, D
          const marker = optIndex === q.correctAnswer ? '✓' : ' ';
          text += `   ${marker} ${label}. ${option}\n`;
        });
      }
      if (q.explanation) {
        text += `   Explanation: ${q.explanation}\n`;
      }
      text += '\n';
    });

    return text;
  };

const renderOllamaStatus = () => (
    <Card style={styles.ollamaCard} mode="elevated">
      <Card.Content style={styles.ollamaContent}>
        <View style={styles.ollamaHeader}>
          <View>
            <Text variant="titleMedium">AI Service</Text>
            <Text variant="bodySmall" style={styles.ollamaSubtitle}>
              {ollamaService.baseUrl}
            </Text>
          </View>
          <View style={styles.ollamaActions}>
            <Chip compact icon="robot-happy">
              {selectedModel || 'No model'}
            </Chip>
            <IconButton icon="refresh" onPress={loadOllamaModels} disabled={isLoadingModels} />
          </View>
        </View>
        {isLoadingModels ? (
          <View style={styles.ollamaState}>
            <ActivityIndicator animating />
            <Text variant="bodyMedium" style={styles.ollamaStateText}>
              Detecting local LLMs...
            </Text>
          </View>
        ) : ollamaError ? (
          <View style={styles.ollamaState}>
            <Avatar.Icon icon="alert" size={48} style={styles.ollamaStateIcon} />
            <Text variant="bodyMedium" style={styles.ollamaStateText}>
              {ollamaError}
            </Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modelScroller}>
            {ollamaModels.map((model) => (
              <Card
                key={model.name}
                style={[
                  styles.modelCard,
                  selectedModel === model.name ? styles.modelCardActive : undefined,
                ]}
                onTouchEnd={() => setSelectedModel(model.name)}
              >
                <Card.Content>
                  <View style={styles.modelCardHeader}>
                    <Avatar.Icon size={32} icon="robot-excited" style={styles.modelCardAvatar} />
                    <Text variant="titleSmall">{model.name}</Text>
                  </View>
                  <Text variant="bodySmall" style={styles.modelMeta}>
                    {model.parameterSize || 'unknown params'}
                  </Text>
                  <Text variant="bodySmall" style={styles.modelMeta}>
                    {model.quantizationLevel || 'quantization ?'}
                  </Text>
                </Card.Content>
              </Card>
            ))}
            {ollamaModels.length === 0 && (
              <View style={styles.ollamaState}>
                <Text variant="bodyMedium" style={styles.ollamaStateText}>
                  No models yet. Install one with `ollama pull llama3.2`.
                </Text>
              </View>
            )}
          </ScrollView>
        )}
      </Card.Content>
    </Card>
  );

  const renderAnalyticsGrid = () => (
    <View style={styles.analyticsWrapper}>
      <View style={[styles.analyticsRow, stackAnalyticsRows && styles.analyticsRowStacked]}>
        <Card style={styles.analyticsCard} mode="contained">
          <Card.Content>
            <Text variant="labelSmall" style={styles.analyticsLabel}>Total materials</Text>
            <Text variant="headlineLarge">{analytics.totalMaterials}</Text>
            <Text variant="bodySmall" style={styles.analyticsHint}>{analytics.published} published</Text>
          </Card.Content>
        </Card>
        <Card style={styles.analyticsCard} mode="contained">
          <Card.Content>
            <Text variant="labelSmall" style={styles.analyticsLabel}>Workflows</Text>
            <Text variant="headlineLarge">{analytics.drafts}</Text>
            <Text variant="bodySmall" style={styles.analyticsHint}>{analytics.archived} archived</Text>
          </Card.Content>
        </Card>
      </View>
      <View style={[styles.analyticsRow, stackAnalyticsRows && styles.analyticsRowStacked]}>
        <Card style={styles.analyticsCard} mode="contained">
          <Card.Content>
            <Text variant="labelSmall" style={styles.analyticsLabel}>Avg. duration</Text>
            <Text variant="headlineLarge">{analytics.avgDuration ? `${analytics.avgDuration}m` : '—'}</Text>
            <Text variant="bodySmall" style={styles.analyticsHint}>{analytics.objectiveCoverage} include objectives</Text>
          </Card.Content>
        </Card>
        <Card style={styles.analyticsCard} mode="contained">
          <Card.Content>
            <Text variant="labelSmall" style={styles.analyticsLabel}>AI assisted</Text>
            <Text variant="headlineLarge">{analytics.aiCoverage}</Text>
            <Text variant="bodySmall" style={styles.analyticsHint}>entries with AI plans</Text>
          </Card.Content>
        </Card>
      </View>
    </View>
  );
  const parseLessonPlanSections = (content?: string | null) => {
    if (!content) return [];
    const chunks = content.split(/\n{2,}/).map((chunk) => chunk.trim()).filter(Boolean);
    return chunks.map((chunk, index) => {
      const lines = chunk.split('\n').map((line) => line.trim()).filter(Boolean);
      if (lines.length === 0) {
        return {
          key: `${index}`,
          title: 'Lesson detail',
          body: [],
        };
      }
      const firstLine = lines[0];
      const heading = firstLine.replace(/^#+\s*/, '');
      const body = lines.slice(1);
      if (firstLine.startsWith('- ')) {
        return {
          key: `${index}`,
          title: 'Lesson detail',
          body: lines,
        };
      }
      return {
        key: `${index}`,
        title: heading || 'Lesson detail',
        body,
      };
    });
  };

const resourceAccentMap: Record<
  string,
  { card: string; media: string; icon: string; action: string }>
= {
  video: { card: '#E3F2FD', media: 'rgba(11, 87, 208, 0.1)', icon: '#0B57D0', action: '#0B57D0' },
  article: { card: '#FFF3E0', media: 'rgba(255, 143, 0, 0.15)', icon: '#FF8F00', action: '#FF8F00' },
  worksheet: { card: '#E8F5E9', media: 'rgba(46, 125, 50, 0.15)', icon: '#2E7D32', action: '#2E7D32' },
  link: { card: '#F3E5F5', media: 'rgba(123, 31, 162, 0.12)', icon: '#7B1FA2', action: '#7B1FA2' },
  default: { card: '#ECEFF1', media: 'rgba(55, 71, 79, 0.12)', icon: '#37474F', action: '#37474F' },
};

const formatResourceType = (type?: string) => {
  const normalized = (type || 'link').toString().toLowerCase();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

const getResourceIcon = (type?: string) => {
  const normalized = (type || 'link').toString().toLowerCase();
  switch (normalized) {
    case 'video':
      return 'play-circle';
    case 'article':
      return 'file-document';
    case 'worksheet':
      return 'file-table-box';
    case 'audio':
      return 'music';
    default:
      return 'link-variant';
  }
};

const renderLessonPlan = (content?: string | null) => {
    const sections = parseLessonPlanSections(content);
    if (sections.length === 0) {
      return content ? (
        <Text variant="bodyMedium" style={styles.materialAiSummary}>
          {content}
        </Text>
      ) : null;
    }

    return (
      <View style={styles.lessonPlan}>
        {sections.map((section) => (
          <View key={section.key} style={styles.lessonSection}>
            <Text variant="titleSmall" style={styles.lessonSectionTitle}>
              {section.title}
            </Text>
            {section.body.length === 0 ? null : (
              <View style={styles.lessonBody}>
                {section.body.map((line, idx) => {
                  if (line.startsWith('- ')) {
                    return (
                      <View key={`${section.key}-bullet-${idx}`} style={styles.lessonBulletRow}>
                        <View style={styles.lessonBulletDot} />
                        <Text variant="bodyMedium" style={styles.lessonBulletText}>
                          {line.replace(/^-+\s*/, '')}
                        </Text>
                      </View>
                    );
                  }
                  return (
                    <Text key={`${section.key}-line-${idx}`} variant="bodyMedium" style={styles.lessonParagraph}>
                      {line}
                    </Text>
                  );
                })}
              </View>
            )}
          </View>
        ))}
      </View>
    );
  };


  const renderResourceCard = (resource: any, index: number, materialId: string) => {
    const normalizedType = (resource?.type || 'link').toString().toLowerCase();
    const accent = resourceAccentMap[normalizedType] || resourceAccentMap.default;
    const icon = getResourceIcon(normalizedType);
    const typeLabel = formatResourceType(normalizedType);

    return (
      <Card
        key={`${materialId}-resource-${index}`}
        style={[styles.resourceCard, { backgroundColor: accent.card }]}
        mode="contained"
      >
        <Card.Content style={styles.resourceCardContent}>
          <View style={styles.resourceMedia}>
            <Avatar.Icon size={36} icon={icon} color={accent.icon} style={{ backgroundColor: accent.media }} />
            <View>
              <Text variant="labelSmall" style={styles.resourceType}>
                {typeLabel}
              </Text>
              <Text variant="titleMedium" style={styles.resourceTitle}>
                {resource?.title || `Resource ${index + 1}`}
              </Text>
            </View>
          </View>
          {resource?.description ? (
            <Text variant="bodySmall" style={styles.resourceDescription}>
              {resource.description}
            </Text>
          ) : null}
          {resource?.url ? (
            <Button
              mode="outlined"
              icon="open-in-new"
              textColor={accent.action}
              style={styles.resourceAction}
              onPress={() => openResourceLink(resource.url)}
            >
              Open resource
            </Button>
          ) : null}
        </Card.Content>
      </Card>
    );
  };

  const renderQuizzesCard = () => (
    <Card style={styles.card} mode="elevated">
      <Card.Title
        title="Quizzes"
        subtitle="View and manage generated quizzes"
        left={(props) => <Avatar.Icon {...props} icon="file-question" style={styles.cardIcon} />}
      />
      <Card.Content>
        <View style={[styles.quizzesActions, stackQuizzesActions && styles.quizzesActionsStacked]}>
          <Button
            mode="contained"
            icon="file-question"
            onPress={() => {
              router.push(`/pages/classes/view-quizzes?classId=${classId}`);
            }}
            style={[
              styles.viewQuizzesButton,
              stackQuizzesActions && styles.fullWidthButton,
            ]}
          >
            View All Quizzes
          </Button>
          <Button
            mode="outlined"
            icon="chart-bar"
            onPress={() => {
              router.push(`/pages/classes/quiz-analysis?classId=${classId}`);
            }}
            style={[
              styles.viewQuizzesButton,
              stackQuizzesActions && styles.fullWidthButton,
            ]}
          >
            View Analysis
          </Button>
        </View>
      </Card.Content>
    </Card>
  );

  const toggleMaterialExpanded = (materialId: string) => {
    setExpandedMaterials((prev) => {
      const next = new Set(prev);
      if (next.has(materialId)) {
        next.delete(materialId);
      } else {
        next.add(materialId);
      }
      return next;
    });
  };

  const renderMaterialsCard = () => (
    <Card style={styles.card} mode="elevated">
      <Card.Title
        title="Instructional materials"
        subtitle="Lesson plans, objectives, and AI summaries"
        right={() => (
          <Button mode="contained-tonal" icon="plus" onPress={handleOpenCreateMaterial}>
            Add
          </Button>
        )}
      />
      <Card.Content>
        {enrichedMaterials.length === 0 ? (
          <View style={styles.emptyState}>
            <Avatar.Icon icon="file-document-outline" size={56} style={styles.emptyAvatar} />
            <Text variant="titleMedium">No materials yet</Text>
            <Text variant="bodyMedium" style={styles.emptySubtitle}>
              Create your first AI-assisted lesson plan.
            </Text>
            <Button mode="contained" onPress={handleOpenCreateMaterial}>
              Create material
            </Button>
          </View>
        ) : (
          enrichedMaterials.map((material) => {
            const resourceList = Array.isArray(material.resources) ? material.resources : [];
            const isExpanded = expandedMaterials.has(material.id);
            return (
              <Card key={material.id} style={styles.materialCard} mode="contained">
                <Card.Content>
                  <View style={[styles.materialHeader, stackMaterialHeader && styles.materialHeaderStacked]}>
                    <View style={[styles.materialHeaderContent, stackMaterialHeader && styles.materialHeaderContentStacked]}>
                      <IconButton
                        icon={isExpanded ? 'chevron-down' : 'chevron-right'}
                        size={24}
                        onPress={() => toggleMaterialExpanded(material.id)}
                        style={styles.expandButton}
                      />
                      <View style={styles.materialTitleContainer}>
                        <Text
                          variant="titleMedium"
                          style={styles.materialTitle}
                          numberOfLines={2}
                          ellipsizeMode="tail">
                          {material.title}
                        </Text>
                        <View style={styles.materialMetaRow}>
                          {material.duration_minutes ? (
                            <Chip compact icon="timer-sand" mode="outlined" style={styles.materialChip}>
                              {material.duration_minutes} min
                            </Chip>
                          ) : null}
                          {material.standards ? (
                            <Chip compact icon="certificate" mode="outlined" style={styles.materialChip}>
                              Standards
                            </Chip>
                          ) : null}
                          <Chip
                            compact
                            icon={material.status === 'published' ? 'check-circle' : 'clock-outline'}
                            style={[
                              styles.materialChip,
                              material.status === 'published' ? styles.publishedChip : styles.draftChip,
                            ]}
                          >
                            {material.status}
                          </Chip>
                        </View>
                      </View>
                    </View>
                    <View style={[styles.materialActions, stackMaterialHeader && styles.materialActionsStacked]}>
                      {material.status === 'published' && (
                        <IconButton
                          icon="help-circle"
                          size={24}
                          onPress={() => {
                            router.push(`/pages/classes/generate-quiz?materialId=${material.id}&classId=${classId || ''}`);
                          }}
                          disabled={isGeneratingMaterial}
                          accessibilityLabel="Generate quiz"
                        />
                      )}
                      <IconButton icon="pencil" onPress={() => handleEditMaterial(material)} />
                      <IconButton
                        icon={material.status === 'published' ? 'eye-off' : 'eye'}
                        onPress={() => handleStatusToggle(material)}
                      />
                      <IconButton icon="delete" onPress={() => handleDeleteMaterial(material.id)} />
                    </View>
                  </View>
                  {isExpanded && (
                    <>
                      {material.learning_objectives ? (
                        <View style={styles.objectivesPill}>
                          <Text variant="bodySmall" style={styles.objectivesLabel}>
                            Objectives
                          </Text>
                          <Text variant="bodyMedium" style={styles.materialDescription}>
                            {material.learning_objectives}
                          </Text>
                        </View>
                      ) : null}
                      {material.ai_generated_content ? (
                        <View style={styles.aiSection}>
                          <View style={styles.aiSectionHeader}>
                            <Chip compact icon="robot-excited" textStyle={styles.aiChipText} style={styles.aiChip}>
                              AI lesson plan
                            </Chip>
                            <Text variant="labelSmall" style={styles.aiTimestamp}>
                              {formatDate(material.updated_at, 'Just now')}
                            </Text>
                          </View>
                          {renderLessonPlan(material.ai_generated_content)}
                        </View>
                      ) : null}

                      {resourceList.length > 0 ? (
                        <View style={styles.resourceSection}>
                          <Text variant="titleSmall" style={styles.sectionTitle}>
                            Suggested resources
                          </Text>
                          {resourceList.map((resource, index) => renderResourceCard(resource, index, material.id))}
                        </View>
                      ) : null}

                      <View style={styles.materialStatsRow}>
                        <View style={styles.materialStat}>
                          <Text variant="labelSmall">Objectives</Text>
                          <Text variant="titleMedium">{material.learning_objectives ? 'Yes' : '—'}</Text>
                        </View>
                        <View style={styles.materialStat}>
                          <Text variant="labelSmall">Resources</Text>
                          <Text variant="titleMedium">{material.resourceCount}</Text>
                        </View>
                        <View style={styles.materialStat}>
                          <Text variant="labelSmall">Last updated</Text>
                          <Text variant="titleMedium">{formatDate(material.updated_at, '—')}</Text>
                        </View>
                      </View>
                    </>
                  )}
                </Card.Content>
              </Card>
            );
          })
        )}
      </Card.Content>
    </Card>
  );

  if (isLoading || !classData) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator animating />
        <Text style={styles.loadingText}>Loading workspace...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header elevated>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Class workspace" subtitle={classData.name} />
        <Appbar.Action
          icon="file-question"
          onPress={() => {
            router.push(`/pages/classes/view-quizzes?classId=${classId}`);
          }}
        />
        <Appbar.Action icon="plus" onPress={handleOpenCreateMaterial} />
      </Appbar.Header>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadWorkspaceData} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.contentWrapper, { maxWidth: contentMaxWidth }]}>
          
          {renderAnalyticsGrid()}
          {renderQuizzesCard()}
          {renderMaterialsCard()}
        </View>
      </ScrollView>

      <Portal>
        <Dialog visible={formVisible} onDismiss={() => setFormVisible(false)} style={styles.dialog}>
          <Dialog.Title>{editingMaterialId ? 'Edit material' : 'New material'}</Dialog.Title>
          <Dialog.ScrollArea>
            <ScrollView style={styles.dialogScroll}>
              <TextInput
                label="Title"
                mode="outlined"
                value={formState.title}
                onChangeText={(text) => setFormState((prev) => ({ ...prev, title: text }))}
                style={styles.input}
                autoFocus
              />
              <HelperText type="info">Students will see this title.</HelperText>

              <TextInput
                label="Learning objectives"
                mode="outlined"
                value={formState.learning_objectives}
                onChangeText={(text) => setFormState((prev) => ({ ...prev, learning_objectives: text }))}
                style={styles.input}
                multiline
              />

              <View style={styles.inlineInputs}>
                <TextInput
                  label="Duration (minutes)"
                  mode="outlined"
                  value={formState.duration_minutes}
                  onChangeText={(text) => setFormState((prev) => ({ ...prev, duration_minutes: text }))}
                  keyboardType="numeric"
                  style={[styles.input, styles.inlineInput]}
                />
                <TextInput
                  label="Status"
                  mode="outlined"
                  value={formState.status}
                  onChangeText={(text) => setFormState((prev) => ({ ...prev, status: text as MaterialStatus }))}
                  style={[styles.input, styles.inlineInput]}
                />
              </View>

              <TextInput
                label="Standards / curriculum mapping"
                mode="outlined"
                value={formState.standards}
                onChangeText={(text) => setFormState((prev) => ({ ...prev, standards: text }))}
                style={styles.input}
                multiline
              />

              <View style={styles.modelPickerRow}>
                <View style={styles.modelPickerLabel}>
                  <Text variant="titleSmall">Generation model</Text>
                  <HelperText type="info">
                    Select which Ollama model to use for lesson generation.
                  </HelperText>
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
                    >
                      {selectedModel || 'No models detected'}
                    </Button>
                  }
                  contentStyle={styles.modelMenu}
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
              </View>
              {ollamaModels.length === 0 && (
                <HelperText type="error">
                  Start the Ollama service and pull a model to unlock AI generation.
                </HelperText>
              )}

              <TextInput
                label="Prompt / teacher instructions"
                mode="outlined"
                value={formState.input_description}
                onChangeText={(text) => setFormState((prev) => ({ ...prev, input_description: text }))}
                style={styles.input}
                multiline
              />
              <HelperText type="info">
                Describe what you want the AI to generate. The lesson plan and resources will be created automatically.
              </HelperText>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setFormVisible(false)}>Cancel</Button>
            <Button
              mode="contained"
              icon="robot-excited"
              loading={isGeneratingMaterial}
              disabled={!selectedModel || isGeneratingMaterial}
              onPress={handleGenerateMaterial}
            >
              Generate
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
  card: {
    borderRadius: 16,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
  },
  analyticsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  analyticsItem: {
    width: '48%',
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.03)',
  },
  analyticsLabel: {
    textTransform: 'uppercase',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  analyticsValue: {
    marginTop: 4,
  },
  analyticsMeta: {
    marginTop: 4,
    color: 'rgba(0,0,0,0.6)',
  },
  analyticsWrapper: {
    gap: 12,
  },
  analyticsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  analyticsRowStacked: {
    flexDirection: 'column',
  },
  analyticsCard: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: 'rgba(3, 169, 244, 0.08)',
  },
  analyticsHint: {
    marginTop: 4,
    color: 'rgba(0,0,0,0.6)',
  },
  divider: {
    marginVertical: 12,
  },
  sectionLead: {
    marginBottom: 4,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  emptyStateCompact: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  emptyAvatar: {
    marginBottom: 8,
  },
  emptySubtitle: {
    textAlign: 'center',
    color: 'rgba(0,0,0,0.6)',
  },
  materialCard: {
    marginBottom: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.02)',
  },
  materialHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  materialHeaderStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  materialHeaderContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
    gap: 4,
  },
  materialHeaderContentStacked: {
    width: '100%',
  },
  materialTitleContainer: {
    flex: 1,
  },
  materialTitle: {
    fontWeight: '600',
    flexShrink: 1,
  },
  expandButton: {
    margin: 0,
    marginLeft: -8,
  },
  materialMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  materialChip: {
    marginRight: 4,
  },
  publishedChip: {
    backgroundColor: '#E0F2F1',
  },
  draftChip: {
    backgroundColor: '#FFF3E0',
  },
  materialActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  materialActionsStacked: {
    marginTop: 8,
    justifyContent: 'flex-start',
    flexWrap: 'wrap',
  },
  materialDescription: {
    marginTop: 8,
    color: 'rgba(0,0,0,0.7)',
  },
  objectivesPill: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.03)',
  },
  objectivesLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    opacity: 0.7,
  },
  materialAiSummary: {
    marginTop: 6,
    color: 'rgba(0,0,0,0.6)',
  },
  lessonPlan: {
    gap: 12,
  },
  lessonSection: {
    paddingVertical: 6,
    gap: 4,
  },
  lessonSectionTitle: {
    textTransform: 'capitalize',
    fontWeight: '600',
    color: '#0B57D0',
  },
  lessonBody: {
    gap: 6,
  },
  lessonParagraph: {
    color: 'rgba(0,0,0,0.8)',
  },
  lessonBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  lessonBulletDot: {
    width: 6,
    height: 6,
    borderRadius: 6,
    marginTop: 8,
    backgroundColor: '#0B57D0',
  },
  lessonBulletText: {
    flex: 1,
    color: 'rgba(0,0,0,0.85)',
  },
  aiSection: {
    marginTop: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#F0F7FF',
    borderWidth: 1,
    borderColor: '#D2E3FC',
  },
  aiSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  aiChip: {
    backgroundColor: '#0B57D0',
  },
  aiChipText: {
    color: '#fff',
    fontWeight: '600',
  },
  aiTimestamp: {
    color: '#0B57D0',
  },
  materialStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  materialStat: {
    flex: 1,
  },
  materialStatsValue: {
    marginTop: 4,
  },
  materialStatsLabel: {
    color: 'rgba(0,0,0,0.6)',
  },
  materialStatsValueText: {
    fontWeight: 'bold',
  },
  materialStatsSubtext: {
    color: 'rgba(0,0,0,0.5)',
  },
  materialStatsMeta: {
    marginTop: 2,
    color: 'rgba(0,0,0,0.5)',
  },
  resourceSection: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.1)',
    gap: 12,
  },
  sectionTitle: {
    fontWeight: '600',
  },
  resourceCard: {
    borderRadius: 16,
  },
  resourceCardContent: {
    gap: 8,
  },
  resourceMedia: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resourceType: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    opacity: 0.7,
  },
  resourceTitle: {
    fontWeight: '600',
  },
  resourceUrl: {
    color: '#0B57D0',
  },
  resourceDescription: {
    color: 'rgba(0,0,0,0.7)',
  },
  resourceAction: {
    alignSelf: 'flex-start',
  },
  resourceChip: {
    marginRight: 0,
  },
  resourceText: {
    flex: 1,
  },
  dialog: {
    borderRadius: 20,
  },
  dialogScroll: {
    paddingHorizontal: 12,
  },
  input: {
    marginBottom: 8,
  },
  inlineInputs: {
    flexDirection: 'row',
    gap: 12,
  },
  inlineInput: {
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ollamaState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  ollamaStateText: {
    textAlign: 'center',
    color: 'rgba(0,0,0,0.7)',
  },
  ollamaStateIcon: {
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  ollamaCard: {
    borderRadius: 20,
  },
  ollamaContent: {
    paddingVertical: 20,
    gap: 16,
    backgroundColor: 'rgba(11, 87, 208, 0.06)',
    borderRadius: 18,
  },
  ollamaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ollamaSubtitle: {
    opacity: 0.7,
  },
  ollamaActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modelScroller: {
    gap: 12,
  },
  modelCard: {
    width: 200,
    borderRadius: 16,
  },
  modelCardActive: {
    borderWidth: 2,
    borderColor: '#0B57D0',
  },
  modelCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  modelCardAvatar: {
    backgroundColor: '#0B57D0',
  },
  modelMeta: {
    color: 'rgba(0,0,0,0.7)',
  },
  modelPickerRow: {
    marginVertical: 8,
  },
  modelPickerLabel: {
    marginBottom: 4,
  },
  modelPickerButton: {
    alignSelf: 'flex-start',
  },
  modelMenu: {
    borderRadius: 12,
  },
  quizzesActions: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  quizzesActionsStacked: {
    flexDirection: 'column',
  },
  viewQuizzesButton: {
    flex: 1,
    minWidth: 140,
  },
  fullWidthButton: {
    width: '100%',
  },
  cardIcon: {
    backgroundColor: '#0B57D0',
  },
});


