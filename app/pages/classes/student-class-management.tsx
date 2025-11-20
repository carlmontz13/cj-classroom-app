import { supabase } from '@/lib/supabase/client';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Appbar,
  Avatar,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  List,
  MD3Colors,
  Modal,
  Portal,
  Text,
  useTheme,
} from 'react-native-paper';

interface ClassRecord {
  id: string;
  name: string;
  subject: string;
  teacher_name: string;
  class_code: string;
  section?: string | null;
  room?: string | null;
  color?: string | null;
  created_by: string;
  created_at: string;
}

interface ProfileRecord {
  id: string;
  full_name: string;
  role: string;
}

interface EnrollmentRecord {
  id: string;
  enrolled_at: string;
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
  status: string;
  created_at: string;
  updated_at: string;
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
  material_id: string;
  class_id: string;
  status?: 'draft' | 'open' | 'closed';
}

export default function StudentClassManagementScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const classId = params.id;
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const [classData, setClassData] = useState<ClassRecord | null>(null);
  const [teacherProfile, setTeacherProfile] = useState<ProfileRecord | null>(null);
  const [studentProfile, setStudentProfile] = useState<ProfileRecord | null>(null);
  const [enrollmentInfo, setEnrollmentInfo] = useState<EnrollmentRecord | null>(null);
  const [materials, setMaterials] = useState<ClassMaterial[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [submittedQuizIds, setSubmittedQuizIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<ClassMaterial | null>(null);
  const [materialModalVisible, setMaterialModalVisible] = useState(false);
  const contentMaxWidth = 1100;
  const horizontalPadding = windowWidth >= 1280 ? 48 : windowWidth >= 900 ? 32 : 20;

  const loadStudentContext = useCallback(async () => {
    if (!classId) return;

    setIsRefreshing(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        Alert.alert('Error', 'You must be logged in to view this class');
        router.replace('/');
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .eq('id', user.id)
        .single();

      if (profileError) throw profileError;

      if (profile?.role !== 'student') {
        Alert.alert('Access Denied', 'Only students can view this page');
        router.back();
        return;
      }

      setStudentProfile(profile);

      const { data: enrollment, error: enrollmentError } = await supabase
        .from('class_enrollments')
        .select('id, enrolled_at')
        .eq('class_id', classId)
        .eq('student_id', user.id)
        .single();

      if (enrollmentError || !enrollment) {
        Alert.alert('Access Denied', 'You are not enrolled in this class');
        router.back();
        return;
      }

      setEnrollmentInfo(enrollment);

      const { data: classInfo, error: classError } = await supabase
        .from('classes')
        .select('*')
        .eq('id', classId)
        .single();

      if (classError || !classInfo) {
        Alert.alert('Error', 'Class not found');
        router.back();
        return;
      }

      setClassData(classInfo as ClassRecord);

      const { data: teacher, error: teacherError } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .eq('id', classInfo.created_by)
        .single();

      if (teacherError) throw teacherError;
      setTeacherProfile(teacher as ProfileRecord);

      // Load published materials for this class
      const { data: materialsData, error: materialsError } = await supabase
        .from('class_materials')
        .select('*')
        .eq('class_id', classId)
        .eq('status', 'published')
        .order('created_at', { ascending: false });

      if (materialsError) throw materialsError;
      setMaterials((materialsData || []) as ClassMaterial[]);

      // Load open quizzes for this class (students can only see open quizzes via RLS)
      const { data: quizzesData, error: quizzesError } = await supabase
        .from('quizzes')
        .select('*')
        .eq('class_id', classId)
        .eq('status', 'open')
        .order('created_at', { ascending: false });

      if (quizzesError) throw quizzesError;
      setQuizzes((quizzesData || []) as Quiz[]);

      // Check which quizzes the student has already submitted
      if (quizzesData && quizzesData.length > 0) {
        const quizIds = quizzesData.map((q) => q.id);
        const { data: submissionsData, error: submissionsError } = await supabase
          .from('quiz_submissions')
          .select('quiz_id')
          .eq('student_id', user.id)
          .in('quiz_id', quizIds);

        if (submissionsError) throw submissionsError;
        const submittedIds = new Set((submissionsData || []).map((s) => s.quiz_id));
        setSubmittedQuizIds(submittedIds);
      } else {
        setSubmittedQuizIds(new Set());
      }
    } catch (error: any) {
      console.error('Error loading class context', error);
      Alert.alert('Error', error.message || 'Unable to load class');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [classId]);

  useFocusEffect(
    useCallback(() => {
      loadStudentContext();
    }, [loadStudentContext])
  );

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Not available';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const handleOpenMaterial = (material: ClassMaterial) => {
    setSelectedMaterial(material);
    setMaterialModalVisible(true);
  };

  const handleCloseMaterial = () => {
    setMaterialModalVisible(false);
    setSelectedMaterial(null);
  };

  const openResourceLink = async (url: string) => {
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', 'Cannot open this resource URL');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Unable to open resource');
    }
  };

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
    { card: string; media: string; icon: string; action: string }
  > = {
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
        <Text variant="bodyMedium" style={styles.lessonPlanText}>
          {content}
        </Text>
      ) : null;
    }

    return (
      <View style={styles.lessonPlan}>
        {sections.map((section, sectionIndex) => (
          <View
            key={section.key}
            style={[
              styles.lessonSection,
              sectionIndex === sections.length - 1 && styles.lessonSectionLast,
            ]}>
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

  const handleShareClassCode = async () => {
    if (!classData?.class_code) return;
    try {
      await Share.share({
        title: 'Join my class',
        message: `Join ${classData.name} using class code: ${classData.class_code}`,
      });
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Unable to share class code');
    }
  };

  const handleLeaveClass = () => {
    if (!classId || !studentProfile || !studentProfile.id) {
      return;
    }

    Alert.alert(
      'Leave Class',
      'Are you sure you want to leave this class? You will lose access to all materials and updates.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsProcessing(true);
              const { error } = await supabase
                .from('class_enrollments')
                .delete()
                .eq('class_id', classId)
                .eq('student_id', studentProfile.id);

              if (error) throw error;
              Alert.alert('Left class', 'You have been unenrolled from this class');
              router.back();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Unable to leave class');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  };

  const metaData = useMemo(
    () => [
      {
        label: 'Subject',
        value: classData?.subject || 'Not set',
        icon: 'book-open-variant',
      },
      {
        label: 'Section',
        value: classData?.section || 'Not set',
        icon: 'alpha-s-circle-outline',
      },
      {
        label: 'Room',
        value: classData?.room || 'Not assigned',
        icon: 'door',
      },
      {
        label: 'Joined',
        value: formatDate(enrollmentInfo?.enrolled_at),
        icon: 'calendar-account',
      },
    ],
    [classData, enrollmentInfo]
  );

  if (isLoading || !classData) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header elevated>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Class" />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <ActivityIndicator animating />
          <Text style={styles.loadingText}>Loading class details...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header elevated>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content
          title="Class Overview"
          titleStyle={styles.appbarTitle}
          subtitle={classData.name}
          subtitleStyle={styles.appbarSubtitle}
        />
        <Appbar.Action icon="refresh" onPress={loadStudentContext} disabled={isRefreshing} />
      </Appbar.Header>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.contentWrapper, { maxWidth: contentMaxWidth }]}>
        <Card style={styles.heroCard} mode="elevated" elevation={3}>
          <Card.Content style={styles.heroContent}>
            <View style={[styles.heroHeader, { backgroundColor: classData.color || theme.colors.primary }]}>
              <View style={styles.heroText}>
                <Text variant='titleLarge' style={styles.heroTitle}>
                  {classData.name}
                </Text>
                <Text variant='bodyMedium' style={styles.heroSubtitle}>
                  {classData.subject}
                </Text>
              </View>
              <Avatar.Icon icon="school-outline" size={56} color="#fff" style={styles.heroIcon} />
            </View>

            <View style={styles.heroMeta}>
              {metaData.map((item) => (
                <View key={item.label} style={styles.heroMetaItem}>
                  <IconButton icon={item.icon} disabled style={styles.heroMetaIcon} />
                  <View>
                    <Text variant="labelSmall" style={styles.heroMetaLabel}>
                      {item.label}
                    </Text>
                    <Text variant="bodyLarge" style={styles.heroMetaValue}>
                      {item.value}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.classCodeCard}>
              <View>
                <Text variant="labelMedium" style={styles.classCodeLabel}>
                  Class Code
                </Text>
                <Text variant="titleMedium" style={styles.classCode}>
                  {classData.class_code}
                </Text>
              </View>
              <IconButton
                icon="share-variant"
                onPress={handleShareClassCode}
                accessibilityLabel="Share class code"
                style={styles.shareButton}
              />
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.teacherCard} mode="elevated" elevation={2}>
          <Card.Content style={styles.cardContent}>
            <View style={styles.cardHeader}>
              <Text variant="titleMedium" style={styles.cardTitle}>
                Teacher
              </Text>
              <Chip icon="account-badge" compact>
                {teacherProfile?.role === 'teacher' ? 'Verified' : 'Instructor'}
              </Chip>
            </View>

            <List.Item
              title={teacherProfile?.full_name || classData.teacher_name}
              description="Class instructor"
              left={() => (
                <Avatar.Text
                  size={48}
                  label={(teacherProfile?.full_name || classData.teacher_name || 'T')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2)}
                  style={styles.avatar}
                />
              )}
              titleStyle={styles.teacherName}
            />

            <Divider style={styles.cardDivider} />

            <View style={styles.infoGrid}>
              <View style={styles.infoItem}>
                <Text variant="labelSmall" style={styles.infoLabel}>
                  Instructor name
                </Text>
                <Text variant="bodyMedium" style={styles.infoValue}>
                  {classData.teacher_name}
                </Text>
              </View>
              <View style={styles.infoItem}>
                <Text variant="labelSmall" style={styles.infoLabel}>
                  Created on
                </Text>
                <Text variant="bodyMedium" style={styles.infoValue}>
                  {formatDate(classData.created_at)}
                </Text>
              </View>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.materialsCard} mode="elevated" elevation={2}>
          <Card.Content style={styles.cardContent}>
            <View style={styles.cardHeader}>
              <Text variant="titleMedium" style={styles.cardTitle}>
                Published Materials
              </Text>
              <Chip icon="book-open-page-variant" compact>
                {materials.length} {materials.length === 1 ? 'material' : 'materials'}
              </Chip>
            </View>

            {materials.length === 0 ? (
              <View style={styles.emptyMaterialsContainer}>
                <IconButton icon="book-open-outline" size={48} disabled style={styles.emptyIcon} />
                <Text variant="bodyMedium" style={styles.emptyText}>
                  No published materials yet. Check back later for course content from your teacher.
                </Text>
              </View>
            ) : (
              <View style={styles.materialsList}>
                {materials.map((material) => (
                  <Card
                    key={material.id}
                    style={styles.materialItem}
                    mode="outlined"
                    onPress={() => handleOpenMaterial(material)}>
                    <Card.Content style={styles.materialContent}>
                      <View style={styles.materialHeader}>
                        <View style={styles.materialTitleContainer}>
                          <Text variant="titleSmall" style={styles.materialTitle} numberOfLines={2}>
                            {material.title}
                          </Text>
                          {material.duration_minutes && (
                            <Chip
                              icon="clock-outline"
                              compact
                              style={styles.durationChip}
                              textStyle={styles.durationChipText}>
                              {material.duration_minutes}m
                            </Chip>
                          )}
                        </View>
                      </View>

                      {material.learning_objectives && (
                        <Text variant="bodySmall" style={styles.materialObjectives} numberOfLines={2}>
                          {material.learning_objectives}
                        </Text>
                      )}

                      {material.resources && material.resources.length > 0 && (
                        <View style={styles.resourcesContainer}>
                          <IconButton icon="attachment" size={16} disabled style={styles.resourceIcon} />
                          <Text variant="bodySmall" style={styles.resourcesText}>
                            {material.resources.length} {material.resources.length === 1 ? 'resource' : 'resources'}
                          </Text>
                        </View>
                      )}

                      <View style={styles.materialFooter}>
                        <Text variant="labelSmall" style={styles.materialDate}>
                          Published {formatDate(material.created_at)}
                        </Text>
                      </View>
                    </Card.Content>
                  </Card>
                ))}
              </View>
            )}
          </Card.Content>
        </Card>

        <Card style={styles.quizzesCard} mode="elevated" elevation={2}>
          <Card.Content style={styles.cardContent}>
            <View style={styles.cardHeader}>
              <Text variant="titleMedium" style={styles.cardTitle}>
                Quizzes
              </Text>
              <Chip icon="file-question" compact>
                {quizzes.length} {quizzes.length === 1 ? 'quiz' : 'quizzes'}
              </Chip>
            </View>

            {quizzes.length === 0 ? (
              <View style={styles.emptyMaterialsContainer}>
                <IconButton icon="file-question-outline" size={48} disabled style={styles.emptyIcon} />
                <Text variant="bodyMedium" style={styles.emptyText}>
                  No quizzes available yet. Check back later for assessments from your teacher.
                </Text>
              </View>
            ) : (
              <View style={styles.materialsList}>
                {quizzes.map((quiz) => {
                  const isSubmitted = submittedQuizIds.has(quiz.id);
                  const totalPoints = quiz.number_of_questions * quiz.points_per_question;
                  const isDeadlinePassed = quiz.deadline ? new Date(quiz.deadline) < new Date() : false;

                  return (
                    <Card
                      key={quiz.id}
                      style={styles.quizItem}
                      mode="outlined"
                      onPress={() => router.push(`/pages/classes/quiz-detail?id=${quiz.id}&classId=${classId}`)}>
                      <Card.Content style={styles.materialContent}>
                        <View style={styles.materialHeader}>
                          <View style={styles.materialTitleContainer}>
                            <Text variant="titleSmall" style={styles.materialTitle} numberOfLines={2}>
                              {quiz.title}
                            </Text>
                            {isSubmitted && (
                              <Chip
                                icon="check-circle"
                                compact
                                style={[styles.durationChip, { backgroundColor: MD3Colors.primary20 }]}
                                textStyle={styles.durationChipText}>
                                Submitted
                              </Chip>
                            )}
                            {isDeadlinePassed && !isSubmitted && (
                              <Chip
                                icon="clock-alert"
                                compact
                                style={[styles.durationChip, { backgroundColor: MD3Colors.error20 }]}
                                textStyle={styles.durationChipText}>
                                Overdue
                              </Chip>
                            )}
                          </View>
                        </View>

                        {quiz.description && (
                          <Text variant="bodySmall" style={styles.materialObjectives} numberOfLines={2}>
                            {quiz.description}
                          </Text>
                        )}

                        <View style={styles.quizMetaContainer}>
                          <View style={styles.quizMetaRow}>
                            <Chip
                              icon="help-circle"
                              compact
                              style={styles.quizMetaChip}
                              textStyle={styles.quizMetaChipText}>
                              {quiz.number_of_questions} {quiz.number_of_questions === 1 ? 'question' : 'questions'}
                            </Chip>
                            <Chip
                              icon="star"
                              compact
                              style={styles.quizMetaChip}
                              textStyle={styles.quizMetaChipText}>
                              {quiz.difficulty}
                            </Chip>
                            <Chip
                              icon="trophy"
                              compact
                              style={styles.quizMetaChip}
                              textStyle={styles.quizMetaChipText}>
                              {totalPoints} pts
                            </Chip>
                          </View>
                        </View>

                        <View style={styles.materialFooter}>
                          <View style={styles.quizFooterRow}>
                            <Text variant="labelSmall" style={styles.materialDate}>
                              Created {formatDate(quiz.created_at)}
                            </Text>
                            {quiz.deadline && (
                              <Text
                                variant="labelSmall"
                                style={[
                                  styles.materialDate,
                                  isDeadlinePassed && !isSubmitted && { color: MD3Colors.error60 },
                                ]}>
                                {isDeadlinePassed ? 'Deadline passed' : `Due ${formatDate(quiz.deadline)}`}
                              </Text>
                            )}
                          </View>
                        </View>
                      </Card.Content>
                    </Card>
                  );
                })}
              </View>
            )}
          </Card.Content>
        </Card>

        <Card style={styles.enrollmentCard} mode="elevated" elevation={2}>
          <Card.Content style={styles.cardContent}>
            <View style={styles.cardHeader}>
              <Text variant="titleMedium" style={styles.cardTitle}>
                Enrollment
              </Text>
              <Chip icon="calendar-check" compact>
                {formatDate(enrollmentInfo?.enrolled_at)}
              </Chip>
            </View>

            <Text variant="bodyMedium" style={styles.enrollmentText}>
              You joined this class on {formatDate(enrollmentInfo?.enrolled_at)}.
              Stay engaged to keep up with announcements and coursework shared by your teacher.
            </Text>

            <View style={styles.enrollmentActions}>
              <Button
                mode="contained-tonal"
                icon="refresh"
                onPress={loadStudentContext}
                loading={isRefreshing}
              >
                Refresh data
              </Button>
              <Button
                mode="contained"
                icon="logout"
                buttonColor={MD3Colors.error60}
                textColor="#fff"
                onPress={handleLeaveClass}
                loading={isProcessing}
              >
                Leave class
              </Button>
            </View>
          </Card.Content>
        </Card>
        </View>
      </ScrollView>

      <Portal>
        <Modal
          visible={materialModalVisible}
          onDismiss={handleCloseMaterial}
          contentContainerStyle={[
            styles.modalContainer,
            { backgroundColor: theme.colors.surface },
          ]}>
          {selectedMaterial && (
            <View style={styles.modalContent}>
              <Appbar.Header>
                <Appbar.Content title="Material Details" />
                <Appbar.Action icon="close" onPress={handleCloseMaterial} />
              </Appbar.Header>

              <ScrollView
                style={styles.modalScrollView}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator={false}>
                {/* Hero Header Section */}
                <Card style={styles.materialHeroCard} mode="elevated" elevation={2}>
                  <Card.Content style={styles.materialHeroContent}>
                    <View style={[styles.materialHeroHeader, { backgroundColor: classData?.color || theme.colors.primary }]}>
                      <View style={styles.materialHeroText}>
                        <Text variant="headlineMedium" style={styles.materialHeroTitle}>
                          {selectedMaterial.title}
                        </Text>
                        <View style={styles.materialHeroMeta}>
                          {selectedMaterial.duration_minutes && (
                            <Chip
                              icon="clock-outline"
                              compact
                              style={styles.heroMetaChip}
                              textStyle={styles.heroMetaChipText}>
                              {selectedMaterial.duration_minutes} min
                            </Chip>
                          )}
                          <Chip
                            icon="calendar-outline"
                            compact
                            style={styles.heroMetaChip}
                            textStyle={styles.heroMetaChipText}>
                            {formatDate(selectedMaterial.created_at)}
                          </Chip>
                        </View>
                      </View>
                      <Avatar.Icon
                        icon="book-open-variant"
                        size={64}
                        color="#fff"
                        style={styles.materialHeroIcon}
                      />
                    </View>
                  </Card.Content>
                </Card>

                {/* Learning Objectives */}
                {selectedMaterial.learning_objectives && (
                  <Card style={styles.detailCard} mode="elevated" elevation={1}>
                    <Card.Content style={styles.detailCardContent}>
                      <View style={styles.detailSectionHeader}>
                        <View style={styles.sectionIconContainer}>
                          <Avatar.Icon
                            icon="target"
                            size={32}
                            style={styles.sectionIconAvatar}
                          />
                        </View>
                        <View style={styles.sectionHeaderText}>
                          <Text variant="titleLarge" style={styles.detailSectionTitle}>
                            Learning Objectives
                          </Text>
                          <Text variant="labelSmall" style={styles.sectionSubtitle}>
                            What you will learn
                          </Text>
                        </View>
                      </View>
                      <View style={styles.sectionContentWrapper}>
                        <Text variant="bodyLarge" style={styles.detailSectionContent}>
                          {selectedMaterial.learning_objectives}
                        </Text>
                      </View>
                    </Card.Content>
                  </Card>
                )}

                {/* Standards */}
                {selectedMaterial.standards && (
                  <Card style={styles.detailCard} mode="elevated" elevation={1}>
                    <Card.Content style={styles.detailCardContent}>
                      <View style={styles.detailSectionHeader}>
                        <View style={styles.sectionIconContainer}>
                          <Avatar.Icon
                            icon="certificate"
                            size={32}
                            style={styles.sectionIconAvatar}
                          />
                        </View>
                        <View style={styles.sectionHeaderText}>
                          <Text variant="titleLarge" style={styles.detailSectionTitle}>
                            Standards
                          </Text>
                          <Text variant="labelSmall" style={styles.sectionSubtitle}>
                            Educational standards covered
                          </Text>
                        </View>
                      </View>
                      <View style={styles.sectionContentWrapper}>
                        <Text variant="bodyLarge" style={styles.detailSectionContent}>
                          {selectedMaterial.standards}
                        </Text>
                      </View>
                    </Card.Content>
                  </Card>
                )}

                {/* Input Description */}
                {selectedMaterial.input_description && (
                  <Card style={styles.detailCard} mode="elevated" elevation={1}>
                    <Card.Content style={styles.detailCardContent}>
                      <View style={styles.detailSectionHeader}>
                        <View style={styles.sectionIconContainer}>
                          <Avatar.Icon
                            icon="text-box-outline"
                            size={32}
                            style={styles.sectionIconAvatar}
                          />
                        </View>
                        <View style={styles.sectionHeaderText}>
                          <Text variant="titleLarge" style={styles.detailSectionTitle}>
                            Overview
                          </Text>
                          <Text variant="labelSmall" style={styles.sectionSubtitle}>
                            Material description
                          </Text>
                        </View>
                      </View>
                      <View style={styles.sectionContentWrapper}>
                        <Text variant="bodyLarge" style={styles.detailSectionContent}>
                          {selectedMaterial.input_description}
                        </Text>
                      </View>
                    </Card.Content>
                  </Card>
                )}

                {/* AI Generated Content */}
                {selectedMaterial.ai_generated_content && (
                  <Card style={styles.detailCard} mode="elevated" elevation={1}>
                    <Card.Content style={styles.detailCardContent}>
                      <View style={styles.detailSectionHeader}>
                        <View style={styles.sectionIconContainer}>
                          <Avatar.Icon
                            icon="robot-excited"
                            size={32}
                            style={[styles.sectionIconAvatar, styles.aiIconAvatar]}
                          />
                        </View>
                        <View style={styles.sectionHeaderText}>
                          <View style={styles.aiHeaderRow}>
                            <Text variant="titleLarge" style={styles.detailSectionTitle}>
                              Lesson Plan
                            </Text>
                            <Chip
                              icon="sparkles"
                              compact
                              style={styles.aiChip}
                              textStyle={styles.aiChipText}>
                              AI Generated
                            </Chip>
                          </View>
                          <Text variant="labelSmall" style={styles.sectionSubtitle}>
                            Updated {formatDate(selectedMaterial.updated_at)}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.aiContentContainer}>
                        {renderLessonPlan(selectedMaterial.ai_generated_content)}
                      </View>
                    </Card.Content>
                  </Card>
                )}

                {/* Resources Section Header */}
                {selectedMaterial.resources &&
                  Array.isArray(selectedMaterial.resources) &&
                  selectedMaterial.resources.length > 0 && (
                    <View style={styles.resourcesSectionHeader}>
                      <View style={styles.resourcesHeaderContent}>
                        <Avatar.Icon
                          icon="attachment"
                          size={40}
                          style={styles.resourcesHeaderIcon}
                        />
                        <View style={styles.resourcesHeaderText}>
                          <Text variant="titleLarge" style={styles.resourcesSectionTitle}>
                            Resources
                          </Text>
                          <Text variant="labelSmall" style={styles.resourcesSectionSubtitle}>
                            {selectedMaterial.resources.length} {selectedMaterial.resources.length === 1 ? 'resource' : 'resources'} available
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}

                {/* Resources - Separate Cards */}
                {selectedMaterial.resources &&
                  Array.isArray(selectedMaterial.resources) &&
                  selectedMaterial.resources.length > 0 && (
                    <View style={styles.resourcesList}>
                      {selectedMaterial.resources.map((resource: any, index: number) => {
                        const normalizedType = (resource?.type || 'link').toString().toLowerCase();
                        const accent = resourceAccentMap[normalizedType] || resourceAccentMap.default;
                        const icon = getResourceIcon(normalizedType);
                        const typeLabel = formatResourceType(normalizedType);

                        return (
                          <Card
                            key={`resource-${index}`}
                            style={[styles.resourceDetailCard, { backgroundColor: accent.card }]}
                            mode="elevated"
                            elevation={2}>
                            <Card.Content style={styles.resourceDetailContent}>
                              <View style={styles.resourceDetailHeader}>
                                <Avatar.Icon
                                  size={52}
                                  icon={icon}
                                  color={accent.icon}
                                  style={{ backgroundColor: accent.media }}
                                />
                                <View style={styles.resourceDetailInfo}>
                                  <Text variant="labelSmall" style={styles.resourceDetailType}>
                                    {typeLabel}
                                  </Text>
                                  <Text variant="titleLarge" style={styles.resourceDetailTitle}>
                                    {resource?.title || `Resource ${index + 1}`}
                                  </Text>
                                </View>
                              </View>
                              {resource?.description && (
                                <View style={styles.resourceDescriptionContainer}>
                                  <Text variant="bodyLarge" style={styles.resourceDetailDescription}>
                                    {resource.description}
                                  </Text>
                                </View>
                              )}
                              {resource?.url && (
                                <Button
                                  mode="contained"
                                  icon="open-in-new"
                                  textColor="#fff"
                                  buttonColor={accent.action}
                                  style={styles.resourceDetailButton}
                                  contentStyle={styles.resourceButtonContent}
                                  labelStyle={styles.resourceButtonLabel}
                                  onPress={() => openResourceLink(resource.url)}>
                                  Open Resource
                                </Button>
                              )}
                            </Card.Content>
                          </Card>
                        );
                      })}
                    </View>
                  )}
              </ScrollView>
            </View>
          )}
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    opacity: 0.7,
  },
  appbarTitle: {
    fontWeight: '600',
    fontSize: 20,
  },
  appbarSubtitle: {
    fontSize: 13,
    opacity: 0.75,
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 20,
    paddingBottom: 40,
    gap: 20,
    alignItems: 'center',
  },
  contentWrapper: {
    width: '100%',
    gap: 20,
  },
  heroCard: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  heroContent: {
    gap: 20,
  },
  heroHeader: {
    borderRadius: 20,
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroText: {
    flex: 1,
    paddingRight: 12,
  },
  heroTitle: {
    color: '#fff',
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    marginTop: 6,
  },
  heroIcon: {
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  heroMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  heroMetaItem: {
    flexGrow: 1,
    minWidth: '44%',
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.03)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroMetaIcon: {
    margin: 0,
  },
  heroMetaLabel: {
    opacity: 0.6,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heroMetaValue: {
    fontWeight: '600',
  },
  classCodeCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  classCodeLabel: {
    opacity: 0.7,
    marginBottom: 4,
  },
  classCode: {
    fontFamily: 'monospace',
    fontWeight: '600',
    letterSpacing: 1,
  },
  shareButton: {
    margin: 0,
  },
  teacherCard: {
    borderRadius: 22,
  },
  cardContent: {
    gap: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontWeight: '600',
  },
  avatar: {
    backgroundColor: MD3Colors.primary50,
  },
  teacherName: {
    fontWeight: '600',
  },
  cardDivider: {
    marginVertical: 4,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  infoItem: {
    flexGrow: 1,
    minWidth: '45%',
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.03)',
  },
  infoLabel: {
    opacity: 0.65,
    marginBottom: 4,
  },
  infoValue: {
    fontWeight: '600',
  },
  enrollmentCard: {
    borderRadius: 22,
  },
  enrollmentText: {
    lineHeight: 20,
    opacity: 0.85,
  },
  enrollmentActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  materialsCard: {
    borderRadius: 22,
  },
  quizzesCard: {
    borderRadius: 22,
  },
  quizItem: {
    borderRadius: 16,
    marginVertical: 4,
  },
  quizMetaContainer: {
    marginTop: 8,
  },
  quizMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quizMetaChip: {
    margin: 0,
    height: 24,
  },
  quizMetaChipText: {
    fontSize: 11,
  },
  quizFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  emptyMaterialsContainer: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 12,
  },
  emptyIcon: {
    opacity: 0.4,
  },
  emptyText: {
    textAlign: 'center',
    opacity: 0.7,
    paddingHorizontal: 20,
  },
  materialsList: {
    gap: 12,
  },
  materialItem: {
    borderRadius: 16,
    marginVertical: 4,
  },
  materialContent: {
    gap: 8,
  },
  materialHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  materialTitleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  materialTitle: {
    flex: 1,
    fontWeight: '600',
  },
  durationChip: {
    margin: 0,
    height: 24,
  },
  durationChipText: {
    fontSize: 11,
  },
  materialObjectives: {
    opacity: 0.7,
    marginTop: 4,
  },
  resourcesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  resourceIcon: {
    margin: 0,
    opacity: 0.6,
  },
  resourcesText: {
    opacity: 0.6,
    fontSize: 12,
  },
  materialFooter: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.08)',
  },
  materialDate: {
    opacity: 0.5,
  },
  modalContainer: {
    margin: 16,
    borderRadius: 28,
    maxHeight: '92%',
    overflow: 'hidden',
  },
  modalContent: {
    flex: 1,
  },
  modalScrollView: {
    flex: 1,
  },
  modalScrollContent: {
    padding: 20,
    paddingBottom: 40,
    gap: 20,
  },
  materialHeroCard: {
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 4,
  },
  materialHeroContent: {
    padding: 0,
  },
  materialHeroHeader: {
    borderRadius: 20,
    padding: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 120,
  },
  materialHeroText: {
    flex: 1,
    paddingRight: 16,
    gap: 12,
  },
  materialHeroTitle: {
    color: '#fff',
    fontWeight: '700',
    lineHeight: 32,
    letterSpacing: 0.2,
  },
  materialHeroMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroMetaChip: {
    margin: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    height: 28,
  },
  heroMetaChipText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  materialHeroIcon: {
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
  },
  detailCard: {
    borderRadius: 20,
    marginBottom: 4,
  },
  detailCardContent: {
    padding: 20,
    gap: 16,
  },
  detailSectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  sectionIconContainer: {
    marginTop: 2,
  },
  sectionIconAvatar: {
    backgroundColor: MD3Colors.primary20,
  },
  aiIconAvatar: {
    backgroundColor: MD3Colors.secondary20,
  },
  sectionHeaderText: {
    flex: 1,
    gap: 4,
  },
  detailSectionTitle: {
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 28,
  },
  sectionSubtitle: {
    opacity: 0.6,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionContentWrapper: {
    marginTop: 4,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
  },
  detailSectionContent: {
    lineHeight: 26,
    opacity: 0.9,
    fontSize: 16,
  },
  aiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  aiChip: {
    margin: 0,
    height: 24,
  },
  aiChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  aiContentContainer: {
    marginTop: 8,
  },
  lessonPlan: {
    gap: 24,
  },
  lessonPlanText: {
    lineHeight: 26,
    opacity: 0.9,
    fontSize: 16,
  },
  lessonSection: {
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.06)',
  },
  lessonSectionLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  lessonSectionTitle: {
    fontWeight: '700',
    marginBottom: 8,
    opacity: 0.95,
    fontSize: 18,
    lineHeight: 26,
  },
  lessonBody: {
    gap: 10,
    paddingLeft: 12,
  },
  lessonBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    marginBottom: 4,
  },
  lessonBulletDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: MD3Colors.primary50,
    marginTop: 9,
    flexShrink: 0,
  },
  lessonBulletText: {
    flex: 1,
    lineHeight: 24,
    opacity: 0.88,
    fontSize: 15,
  },
  lessonParagraph: {
    lineHeight: 24,
    opacity: 0.88,
    fontSize: 15,
    marginBottom: 8,
  },
  resourcesSectionHeader: {
    marginTop: 8,
    marginBottom: 12,
    paddingVertical: 12,
  },
  resourcesHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  resourcesHeaderIcon: {
    backgroundColor: MD3Colors.primary20,
  },
  resourcesHeaderText: {
    flex: 1,
    gap: 4,
  },
  resourcesSectionTitle: {
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 28,
  },
  resourcesSectionSubtitle: {
    opacity: 0.6,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  resourcesList: {
    gap: 16,
  },
  resourceDetailCard: {
    borderRadius: 20,
    marginBottom: 0,
    borderWidth: 0,
  },
  resourceDetailContent: {
    gap: 16,
    padding: 20,
  },
  resourceDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  resourceDetailInfo: {
    flex: 1,
    gap: 6,
  },
  resourceDetailType: {
    opacity: 0.75,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontSize: 11,
    fontWeight: '600',
  },
  resourceDetailTitle: {
    fontWeight: '700',
    fontSize: 18,
    lineHeight: 24,
  },
  resourceDescriptionContainer: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
  },
  resourceDetailDescription: {
    opacity: 0.85,
    lineHeight: 24,
    fontSize: 15,
  },
  resourceDetailButton: {
    marginTop: 8,
    borderRadius: 12,
  },
  resourceButtonContent: {
    paddingVertical: 8,
  },
  resourceButtonLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
});

