import { supabase } from '@/lib/supabase/client';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Card,
  Chip,
  IconButton,
  Menu,
  Switch,
  Text,
  useTheme
} from 'react-native-paper';

type QuizStatus = 'draft' | 'open' | 'closed';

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
  ai_model?: string | null;
  status?: QuizStatus;
}

interface Material {
  id: string;
  title: string;
}

export default function ViewQuizzesScreen() {
  const params = useLocalSearchParams<{ classId: string }>();
  const classId = params.classId;
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [materials, setMaterials] = useState<Record<string, Material>>({});
  const [menuVisible, setMenuVisible] = useState<Record<string, boolean>>({});
  const [updatingQuizId, setUpdatingQuizId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<'teacher' | 'student' | null>(null);
  const contentMaxWidth = 1100;
  const horizontalPadding = windowWidth >= 1280 ? 48 : windowWidth >= 900 ? 32 : 20;
  const stackStatusRow = windowWidth < 520;
  const chipLayout = useMemo(() => {
    if (windowWidth >= 720) return 'row';
    return 'column';
  }, [windowWidth]);

  const loadQuizzes = useCallback(async () => {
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

      // Fetch quizzes for this class
      // Students can only see open quizzes (enforced by RLS), teachers see all
      const { data: quizzesData, error: quizzesError } = await supabase
        .from('quizzes')
        .select('*')
        .eq('class_id', classId)
        .order('created_at', { ascending: false });

      if (quizzesError) throw quizzesError;
      setQuizzes(quizzesData || []);

      // Fetch materials to get titles
      const materialIds = [...new Set((quizzesData || []).map((q) => q.material_id))];
      if (materialIds.length > 0) {
        const { data: materialsData, error: materialsError } = await supabase
          .from('class_materials')
          .select('id, title')
          .in('id', materialIds);

        if (materialsError) throw materialsError;
        const materialsMap: Record<string, Material> = {};
        (materialsData || []).forEach((m) => {
          materialsMap[m.id] = m;
        });
        setMaterials(materialsMap);
      }
    } catch (error: any) {
      console.error('Error loading quizzes:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [classId]);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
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
      month: 'short',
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
    return quiz.number_of_questions * quiz.points_per_question;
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

  const handleStatusToggle = async (quiz: Quiz, newStatus: QuizStatus) => {
    setUpdatingQuizId(quiz.id);
    setMenuVisible({ ...menuVisible, [quiz.id]: false });

    try {
      const { error } = await supabase
        .from('quizzes')
        .update({ status: newStatus })
        .eq('id', quiz.id);

      if (error) throw error;

      // Update local state
      setQuizzes(quizzes.map((q) => 
        q.id === quiz.id ? { ...q, status: newStatus } : q
      ));
    } catch (error: any) {
      console.error('Error updating quiz status:', error);
      Alert.alert('Error', `Failed to update quiz status: ${error.message}`);
    } finally {
      setUpdatingQuizId(null);
    }
  };

  const handleQuickToggle = async (quiz: Quiz) => {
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

    await handleStatusToggle(quiz, newStatus);
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="View Quizzes" />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Loading quizzes...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="View Quizzes" />
        <Appbar.Action
          icon="refresh"
          onPress={loadQuizzes}
          disabled={isRefreshing}
        />
      </Appbar.Header>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={loadQuizzes} />
        }
      >
        <View style={[styles.contentWrapper, { maxWidth: contentMaxWidth }]}>
        {quizzes.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Avatar.Icon icon="file-question-outline" size={80} style={styles.emptyIcon} />
            <Text variant="headlineSmall" style={styles.emptyTitle}>
              No Quizzes Yet
            </Text>
            <Text variant="bodyMedium" style={styles.emptyText}>
              Generate your first quiz from the class workspace
            </Text>
          </View>
        ) : (
          quizzes.map((quiz) => (
            <Card
              key={quiz.id}
              style={styles.quizCard}
              mode="elevated"
              onPress={() => {
                router.push(`/pages/classes/quiz-detail?id=${quiz.id}&classId=${classId}`);
              }}
            >
              <Card.Title
                title={quiz.title}
                subtitle={materials[quiz.material_id]?.title || 'Unknown Material'}
                titleNumberOfLines={2}
                subtitleNumberOfLines={1}
                left={(props) => (
                  <Avatar.Icon
                    {...props}
                    icon="file-question"
                    size={48}
                    style={styles.quizIcon}
                  />
                )}
                right={(props) => (
                  <View style={styles.cardActions}>
                    {/* Only show management actions to teachers */}
                    {userRole === 'teacher' && (
                      <>
                        <IconButton
                          icon="chart-line"
                          size={24}
                          onPress={() => {
                            router.push(`/pages/classes/quiz-analysis?quizId=${quiz.id}&classId=${classId}`);
                          }}
                        />
                        <Menu
                          visible={menuVisible[quiz.id] || false}
                          onDismiss={() => setMenuVisible({ ...menuVisible, [quiz.id]: false })}
                          anchor={
                            <IconButton
                              {...props}
                              icon="dots-vertical"
                              size={24}
                              onPress={() => setMenuVisible({ ...menuVisible, [quiz.id]: true })}
                              disabled={updatingQuizId === quiz.id}
                            />
                          }
                          contentStyle={styles.menuContent}
                        >
                          <Menu.Item
                            onPress={() => handleStatusToggle(quiz, 'draft')}
                            leadingIcon="file-document-outline"
                            title="Set as Draft"
                            disabled={quiz.status === 'draft' || updatingQuizId === quiz.id}
                          />
                          <Menu.Item
                            onPress={() => handleStatusToggle(quiz, 'open')}
                            leadingIcon="lock-open"
                            title="Open Quiz"
                            disabled={quiz.status === 'open' || updatingQuizId === quiz.id}
                          />
                          <Menu.Item
                            onPress={() => handleStatusToggle(quiz, 'closed')}
                            leadingIcon="lock"
                            title="Close Quiz"
                            disabled={quiz.status === 'closed' || updatingQuizId === quiz.id}
                          />
                        </Menu>
                      </>
                    )}
                    <IconButton
                      icon="chevron-right"
                      size={24}
                      onPress={() => {
                        router.push(`/pages/classes/quiz-detail?id=${quiz.id}&classId=${classId}`);
                      }}
                    />
                  </View>
                )}
              />
              <Card.Content>
                  <View style={[styles.quizInfo, chipLayout === 'column' && styles.quizInfoColumn]}>
                    <Chip icon="file-question" style={[styles.infoChip, chipLayout === 'column' && styles.fullWidthChip]}>
                    {quiz.number_of_questions} Question{quiz.number_of_questions !== 1 ? 's' : ''}
                  </Chip>
                  <Chip
                    icon="star"
                      style={[
                        styles.infoChip,
                        styles.pointsChip,
                        chipLayout === 'column' && styles.fullWidthChip,
                      ]}
                  >
                    {totalPoints(quiz)} Points
                  </Chip>
                  <Chip
                    icon="gauge"
                    style={[
                      styles.infoChip,
                        chipLayout === 'column' && styles.fullWidthChip,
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
                          chipLayout === 'column' && styles.fullWidthChip,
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
                    <View style={[styles.statusToggleRow, stackStatusRow && styles.statusToggleRowStacked]}>
                      <Text variant="bodyMedium" style={styles.statusLabel}>
                        Status:
                      </Text>
                      <Switch
                        value={quiz.status === 'open'}
                        onValueChange={() => handleQuickToggle(quiz)}
                        disabled={updatingQuizId === quiz.id}
                      />
                      <Text variant="bodySmall" style={styles.statusText}>
                        {getStatusLabel(quiz.status)}
                      </Text>
                    </View>
                  </View>
                )}
                {quiz.description && (
                  <Text variant="bodyMedium" style={styles.description}>
                    {quiz.description}
                  </Text>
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
                      Model: {quiz.ai_model}
                    </Text>
                  )}
                </View>
              </Card.Content>
            </Card>
          ))
        )}
        </View>
      </ScrollView>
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
    paddingVertical: 20,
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
    gap: 16,
  },
  emptyIcon: {
    backgroundColor: '#E0E0E0',
  },
  emptyTitle: {
    marginTop: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    textAlign: 'center',
    color: 'rgba(0,0,0,0.6)',
  },
  quizCard: {
    borderRadius: 16,
    elevation: 3,
    marginBottom: 8,
  },
  quizIcon: {
    backgroundColor: '#0B57D0',
  },
  quizInfo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  quizInfoColumn: {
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
  description: {
    marginTop: 8,
    marginBottom: 8,
    color: 'rgba(0,0,0,0.7)',
  },
  deadlineContainer: {
    marginTop: 8,
    marginBottom: 8,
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
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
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
  },
  statusToggleRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 8,
  },
  statusLabel: {
    fontWeight: '600',
    flex: 1,
  },
  statusText: {
    color: 'rgba(0,0,0,0.7)',
    minWidth: 50,
  },
});

