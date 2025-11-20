import { supabase } from '@/lib/supabase/client';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Card,
  Chip,
  Text,
  useTheme
} from 'react-native-paper';

interface QuizSubmission {
  id: string;
  quiz_id: string;
  student_id: string;
  class_id: string;
  answers: any[];
  score: number;
  total_points: number;
  percentage: number;
  submitted_at: string;
  time_taken_seconds?: number | null;
  is_graded: boolean;
  student_name?: string;
}

interface Quiz {
  id: string;
  title: string;
  description?: string | null;
  number_of_questions: number;
  difficulty: 'easy' | 'medium' | 'hard';
  points_per_question: number;
  questions: any[];
  status?: string;
}

interface StudentStats {
  student_id: string;
  student_name: string;
  submissions: QuizSubmission[];
  averageScore: number;
  totalQuizzes: number;
  completedQuizzes: number;
}

export default function QuizAnalysisScreen() {
  const params = useLocalSearchParams<{ quizId?: string; classId: string }>();
  const quizId = params.quizId;
  const classId = params.classId;
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [submissions, setSubmissions] = useState<QuizSubmission[]>([]);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [viewMode, setViewMode] = useState<'quiz' | 'class'>('quiz');
  const contentMaxWidth = 1100;
  const horizontalPadding = windowWidth >= 1280 ? 48 : windowWidth >= 900 ? 32 : 20;
  const statsPerRow = windowWidth >= 960 ? 4 : windowWidth >= 720 ? 2 : 1;

  const loadData = useCallback(async () => {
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

      // Determine view mode
      const mode = quizId ? 'quiz' : 'class';
      setViewMode(mode);

      if (quizId) {
        // Load specific quiz analysis
        const { data: quizData, error: quizError } = await supabase
          .from('quizzes')
          .select('*')
          .eq('id', quizId)
          .single();

        if (quizError) throw quizError;
        setQuiz(quizData as Quiz);

        // Load submissions for this quiz
        const { data: submissionsData, error: submissionsError } = await supabase
          .from('quiz_submissions')
          .select('*')
          .eq('quiz_id', quizId)
          .order('submitted_at', { ascending: false });

        if (submissionsError) throw submissionsError;

        // Fetch student names
        const studentIds = [...new Set((submissionsData || []).map((s) => s.student_id))];
        if (studentIds.length > 0) {
          const { data: profilesData, error: profilesError } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', studentIds);

          if (profilesError) throw profilesError;

          const profilesMap: Record<string, string> = {};
          (profilesData || []).forEach((p) => {
            profilesMap[p.id] = p.full_name;
          });

          const enrichedSubmissions = (submissionsData || []).map((s) => ({
            ...s,
            student_name: profilesMap[s.student_id] || 'Unknown Student',
          }));

          setSubmissions(enrichedSubmissions);
        } else {
          setSubmissions([]);
        }
      } else {
        // Load all quizzes for the class and their submissions
        const { data: quizzesData, error: quizzesError } = await supabase
          .from('quizzes')
          .select('*')
          .eq('class_id', classId)
          .order('created_at', { ascending: false });

        if (quizzesError) throw quizzesError;

        // Load all submissions for quizzes in this class
        const quizIds = (quizzesData || []).map((q) => q.id);
        if (quizIds.length > 0) {
          const { data: submissionsData, error: submissionsError } = await supabase
            .from('quiz_submissions')
            .select('*')
            .in('quiz_id', quizIds)
            .order('submitted_at', { ascending: false });

          if (submissionsError) throw submissionsError;

          // Fetch student names
          const studentIds = [...new Set((submissionsData || []).map((s) => s.student_id))];
          if (studentIds.length > 0) {
            const { data: profilesData, error: profilesError } = await supabase
              .from('profiles')
              .select('id, full_name')
              .in('id', studentIds);

            if (profilesError) throw profilesError;

            const profilesMap: Record<string, string> = {};
            (profilesData || []).forEach((p) => {
              profilesMap[p.id] = p.full_name;
            });

            const enrichedSubmissions = (submissionsData || []).map((s) => ({
              ...s,
              student_name: profilesMap[s.student_id] || 'Unknown Student',
            }));

            setSubmissions(enrichedSubmissions);
          } else {
            setSubmissions([]);
          }
        } else {
          setSubmissions([]);
        }
      }
    } catch (error: any) {
      console.error('Error loading quiz analysis:', error);
      Alert.alert('Error', error.message || 'Unable to load quiz analysis.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [quizId, classId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatTime = (seconds?: number | null) => {
    if (!seconds) return '—';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const getGradeColor = (percentage: number) => {
    if (percentage >= 90) return '#4CAF50';
    if (percentage >= 80) return '#8BC34A';
    if (percentage >= 70) return '#FFC107';
    if (percentage >= 60) return '#FF9800';
    return '#F44336';
  };

  const getGradeLabel = (percentage: number) => {
    if (percentage >= 90) return 'A';
    if (percentage >= 80) return 'B';
    if (percentage >= 70) return 'C';
    if (percentage >= 60) return 'D';
    return 'F';
  };

  // Calculate statistics
  const statistics = useMemo(() => {
    if (submissions.length === 0) {
      return {
        totalSubmissions: 0,
        averageScore: 0,
        averagePercentage: 0,
        highestScore: 0,
        lowestScore: 0,
        completionRate: 0,
      };
    }

    const scores = submissions.map((s) => s.score);
    const percentages = submissions.map((s) => s.percentage);
    const totalPoints = submissions[0]?.total_points || 0;

    // Get enrolled students count
    const enrolledCount = submissions.length; // This is approximate, should fetch from enrollments

    return {
      totalSubmissions: submissions.length,
      averageScore: scores.reduce((a, b) => a + b, 0) / scores.length,
      averagePercentage: percentages.reduce((a, b) => a + b, 0) / percentages.length,
      highestScore: Math.max(...scores),
      lowestScore: Math.min(...scores),
      completionRate: quiz
        ? (submissions.length / (quiz.number_of_questions > 0 ? 1 : 1)) * 100
        : 0, // Simplified, should use actual enrollment count
    };
  }, [submissions, quiz]);

  // Group submissions by student for class view
  const studentStats = useMemo(() => {
    if (viewMode === 'quiz') return [];

    const grouped: Record<string, StudentStats> = {};

    submissions.forEach((submission) => {
      if (!grouped[submission.student_id]) {
        grouped[submission.student_id] = {
          student_id: submission.student_id,
          student_name: submission.student_name || 'Unknown',
          submissions: [],
          averageScore: 0,
          totalQuizzes: 0,
          completedQuizzes: 0,
        };
      }
      grouped[submission.student_id].submissions.push(submission);
    });

    // Calculate averages
    Object.values(grouped).forEach((stats) => {
      if (stats.submissions.length > 0) {
        const percentages = stats.submissions.map((s) => s.percentage);
        stats.averageScore = percentages.reduce((a, b) => a + b, 0) / percentages.length;
        stats.completedQuizzes = stats.submissions.length;
      }
    });

    return Object.values(grouped).sort((a, b) => b.averageScore - a.averageScore);
  }, [submissions, viewMode]);

  const renderQuizAnalysis = () => {
    if (!quiz) return null;

    return (
      <View>
        <Card style={styles.headerCard} mode="elevated">
          <Card.Title
            title={quiz.title}
            subtitle={quiz.description || 'Quiz Analysis'}
            left={(props) => (
              <Avatar.Icon {...props} icon="chart-line" size={56} style={styles.headerIcon} />
            )}
          />
          <Card.Content>
            <View style={styles.statsGrid}>
              <View style={[styles.statCard, statsPerRow <= 2 && styles.statCardHalf, statsPerRow === 1 && styles.statCardFull]}>
                <Text variant="labelSmall" style={styles.statLabel}>
                  Total Submissions
                </Text>
                <Text variant="headlineMedium" style={styles.statValue}>
                  {statistics.totalSubmissions}
                </Text>
              </View>
              <View style={[styles.statCard, statsPerRow <= 2 && styles.statCardHalf, statsPerRow === 1 && styles.statCardFull]}>
                <Text variant="labelSmall" style={styles.statLabel}>
                  Average Score
                </Text>
                <Text variant="headlineMedium" style={[styles.statValue, { color: getGradeColor(statistics.averagePercentage) }]}>
                  {statistics.averagePercentage.toFixed(1)}%
                </Text>
              </View>
              <View style={[styles.statCard, statsPerRow <= 2 && styles.statCardHalf, statsPerRow === 1 && styles.statCardFull]}>
                <Text variant="labelSmall" style={styles.statLabel}>
                  Highest Score
                </Text>
                <Text variant="headlineMedium" style={[styles.statValue, { color: '#4CAF50' }]}>
                  {statistics.highestScore.toFixed(1)}
                </Text>
              </View>
              <View style={[styles.statCard, statsPerRow <= 2 && styles.statCardHalf, statsPerRow === 1 && styles.statCardFull]}>
                <Text variant="labelSmall" style={styles.statLabel}>
                  Lowest Score
                </Text>
                <Text variant="headlineMedium" style={[styles.statValue, { color: '#F44336' }]}>
                  {statistics.lowestScore.toFixed(1)}
                </Text>
              </View>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.submissionsCard} mode="elevated">
          <Card.Title
            title="Student Submissions"
            subtitle={`${submissions.length} ${submissions.length === 1 ? 'submission' : 'submissions'}`}
            left={(props) => (
              <Avatar.Icon {...props} icon="file-document-edit" size={40} style={styles.submissionsIcon} />
            )}
          />
          <Card.Content style={styles.submissionsContent}>
            {submissions.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="file-question-outline" size={64} color="rgba(0,0,0,0.3)" />
                <Text variant="titleMedium" style={styles.emptyTitle}>
                  No submissions yet
                </Text>
                <Text variant="bodyMedium" style={styles.emptySubtext}>
                  Students haven't submitted this quiz yet.
                </Text>
              </View>
            ) : (
              <View style={styles.submissionList}>
                {submissions.map((submission) => {
                  const gradeColor = getGradeColor(submission.percentage);
                  const maxPercentage = Math.max(...submissions.map(s => s.percentage));
                  const isTopScore = submission.percentage === maxPercentage;
                  
                  return (
                    <Card
                      key={submission.id}
                      style={[
                        styles.submissionCard,
                        isTopScore && styles.topScoreCard,
                        { borderLeftColor: gradeColor }
                      ]}
                      mode="outlined"
                    >
                      <Card.Content style={styles.submissionCardContent}>
                        <View style={styles.submissionHeader}>
                          <View style={styles.submissionStudentInfo}>
                            <Avatar.Text
                              size={48}
                              label={submission.student_name?.charAt(0).toUpperCase() || '?'}
                              style={[styles.submissionAvatar, { backgroundColor: gradeColor }]}
                            />
                            <View style={styles.submissionStudentDetails}>
                              <View style={styles.submissionNameRow}>
                                <Text variant="titleMedium" style={styles.submissionNameText} numberOfLines={1}>
                                  {submission.student_name || 'Unknown Student'}
                                </Text>
                                {isTopScore && (
                                  <MaterialCommunityIcons
                                    name="medal"
                                    size={20}
                                    color="#FFD700"
                                    style={styles.medalIcon}
                                  />
                                )}
                              </View>
                              <View style={styles.submissionMeta}>
                                <View style={styles.metaItem}>
                                  <MaterialCommunityIcons
                                    name="clock-outline"
                                    size={14}
                                    color="rgba(0,0,0,0.6)"
                                    style={styles.metaIcon}
                                  />
                                  <Text variant="bodySmall" style={styles.metaText}>
                                    {formatDate(submission.submitted_at)}
                                  </Text>
                                </View>
                                {submission.time_taken_seconds && (
                                  <View style={styles.metaItem}>
                                    <MaterialCommunityIcons
                                      name="timer-outline"
                                      size={14}
                                      color="rgba(0,0,0,0.6)"
                                      style={styles.metaIcon}
                                    />
                                    <Text variant="bodySmall" style={styles.metaText}>
                                      {formatTime(submission.time_taken_seconds)}
                                    </Text>
                                  </View>
                                )}
                              </View>
                            </View>
                          </View>
                          <View style={styles.submissionGradeBadge}>
                            <Chip
                              style={[styles.submissionGradeChip, { backgroundColor: gradeColor + '15' }]}
                              textStyle={{ color: gradeColor, fontWeight: '700', fontSize: 14 }}
                            >
                              {getGradeLabel(submission.percentage)}
                            </Chip>
                          </View>
                        </View>

                        <View style={styles.submissionScoreSection}>
                          <View style={styles.scoreRow}>
                            <View style={styles.scoreInfo}>
                              <View style={styles.submissionScoreHeader}>
                                <MaterialCommunityIcons
                                  name="check-circle"
                                  size={18}
                                  color={gradeColor}
                                  style={styles.submissionScoreIcon}
                                />
                                <Text variant="labelMedium" style={styles.submissionScoreLabel}>
                                  Score
                                </Text>
                              </View>
                              <Text variant="headlineSmall" style={[styles.submissionScoreValue, { color: gradeColor }]}>
                                {submission.percentage.toFixed(1)}%
                              </Text>
                            </View>
                            <View style={styles.pointsInfo}>
                              <Text variant="bodySmall" style={styles.pointsLabel}>
                                Points
                              </Text>
                              <Text variant="titleMedium" style={styles.pointsValue}>
                                {submission.score.toFixed(1)} / {submission.total_points.toFixed(1)}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.submissionProgressSection}>
                            <View style={styles.progressBarContainer}>
                              <View
                                style={[
                                  styles.progressBar,
                                  {
                                    width: `${Math.min(submission.percentage, 100)}%`,
                                    backgroundColor: gradeColor,
                                  },
                                ]}
                              />
                            </View>
                            <View style={styles.submissionStatus}>
                              <MaterialCommunityIcons
                                name={submission.is_graded ? "check-circle" : "clock-alert-outline"}
                                size={14}
                                color={submission.is_graded ? gradeColor : "rgba(0,0,0,0.5)"}
                                style={styles.statusIcon}
                              />
                              <Text variant="labelSmall" style={[
                                styles.statusText,
                                { color: submission.is_graded ? gradeColor : "rgba(0,0,0,0.6)" }
                              ]}>
                                {submission.is_graded ? 'Graded' : 'Pending'}
                              </Text>
                            </View>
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
      </View>
    );
  };

  const renderClassAnalysis = () => {
    return (
      <View>
        <Card style={styles.headerCard} mode="elevated">
          <Card.Title
            title="Class Quiz Analysis"
            subtitle="Overall performance across all quizzes"
            left={(props) => (
              <Avatar.Icon {...props} icon="chart-bar" size={56} style={styles.headerIcon} />
            )}
          />
          <Card.Content>
            <View style={styles.statsGrid}>
              <View style={styles.statCard}>
                <Text variant="labelSmall" style={styles.statLabel}>
                  Total Submissions
                </Text>
                <Text variant="headlineMedium" style={styles.statValue}>
                  {statistics.totalSubmissions}
                </Text>
              </View>
              <View style={styles.statCard}>
                <Text variant="labelSmall" style={styles.statLabel}>
                  Average Score
                </Text>
                <Text variant="headlineMedium" style={[styles.statValue, { color: getGradeColor(statistics.averagePercentage) }]}>
                  {statistics.averagePercentage.toFixed(1)}%
                </Text>
              </View>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.performanceCard} mode="elevated">
          <Card.Title
            title="Student Performance"
            subtitle={`${studentStats.length} ${studentStats.length === 1 ? 'student' : 'students'}`}
            left={(props) => (
              <Avatar.Icon {...props} icon="account-group" size={40} style={styles.performanceIcon} />
            )}
          />
          <Card.Content style={styles.performanceContent}>
            {studentStats.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons name="clipboard-text-outline" size={64} color="rgba(0,0,0,0.3)" />
                <Text variant="titleMedium" style={styles.emptyTitle}>
                  No submissions yet
                </Text>
                <Text variant="bodyMedium" style={styles.emptySubtext}>
                  Students haven't submitted any quizzes yet.
                </Text>
              </View>
            ) : (
              <View style={styles.studentList}>
                {studentStats.map((stats, index) => {
                  const gradeColor = getGradeColor(stats.averageScore);
                  const isTopPerformer = index === 0;
                  
                  return (
                    <Card
                      key={stats.student_id}
                      style={[
                        styles.studentCard,
                        isTopPerformer && styles.topPerformerCard,
                        { borderLeftColor: gradeColor }
                      ]}
                      mode="outlined"
                    >
                      <Card.Content style={styles.studentCardContent}>
                        <View style={styles.studentHeader}>
                          <View style={styles.studentInfo}>
                            <Avatar.Text
                              size={48}
                              label={stats.student_name.charAt(0).toUpperCase()}
                              style={[styles.studentAvatar, { backgroundColor: gradeColor }]}
                            />
                            <View style={styles.studentDetails}>
                              <View style={styles.studentNameRow}>
                                <Text variant="titleMedium" style={styles.studentNameText} numberOfLines={1}>
                                  {stats.student_name}
                                </Text>
                                {isTopPerformer && (
                                  <MaterialCommunityIcons
                                    name="trophy"
                                    size={20}
                                    color="#FFD700"
                                    style={styles.trophyIcon}
                                  />
                                )}
                              </View>
                              <Text variant="bodySmall" style={styles.studentSubtext}>
                                {stats.completedQuizzes} {stats.completedQuizzes === 1 ? 'quiz' : 'quizzes'} completed
                              </Text>
                            </View>
                          </View>
                          <View style={styles.gradeBadge}>
                            <Chip
                              style={[styles.gradeChipEnhanced, { backgroundColor: gradeColor + '15' }]}
                              textStyle={{ color: gradeColor, fontWeight: '700', fontSize: 14 }}
                            >
                              {getGradeLabel(stats.averageScore)}
                            </Chip>
                          </View>
                        </View>

                        <View style={styles.performanceMetrics}>
                          <View style={styles.scoreSection}>
                            <View style={styles.scoreHeader}>
                              <MaterialCommunityIcons
                                name="chart-line"
                                size={16}
                                color={gradeColor}
                                style={styles.metricIcon}
                              />
                              <Text variant="labelSmall" style={styles.metricLabel}>
                                Average Score
                              </Text>
                            </View>
                            <Text variant="headlineSmall" style={[styles.scoreValue, { color: gradeColor }]}>
                              {stats.averageScore.toFixed(1)}%
                            </Text>
                          </View>

                          <View style={styles.progressSection}>
                            <View style={styles.progressBarContainer}>
                              <View
                                style={[
                                  styles.progressBar,
                                  {
                                    width: `${Math.min(stats.averageScore, 100)}%`,
                                    backgroundColor: gradeColor,
                                  },
                                ]}
                              />
                            </View>
                            <View style={styles.progressInfo}>
                              <MaterialCommunityIcons
                                name="check-circle"
                                size={14}
                                color={gradeColor}
                                style={styles.checkIcon}
                              />
                              <Text variant="labelSmall" style={[styles.progressText, { color: gradeColor }]}>
                                {stats.averageScore >= 70 ? 'On Track' : stats.averageScore >= 60 ? 'Needs Improvement' : 'At Risk'}
                              </Text>
                            </View>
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
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Quiz Analysis" />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Loading analysis...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title={viewMode === 'quiz' ? 'Quiz Analysis' : 'Class Analysis'} />
        <Appbar.Action icon="refresh" onPress={loadData} disabled={isRefreshing} />
      </Appbar.Header>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadData} />}
      >
        <View style={[styles.contentWrapper, { maxWidth: contentMaxWidth }]}>
          {viewMode === 'quiz' ? renderQuizAnalysis() : renderClassAnalysis()}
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
  headerCard: {
    borderRadius: 16,
    backgroundColor: '#F0F7FF',
    borderWidth: 2,
    borderColor: '#0B57D0',
  },
  headerIcon: {
    backgroundColor: '#0B57D0',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  statCard: {
    flex: 1,
    minWidth: 160,
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    alignItems: 'center',
  },
  statCardHalf: {
    minWidth: '48%',
  },
  statCardFull: {
    width: '100%',
  },
  statLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    opacity: 0.7,
    marginBottom: 4,
  },
  statValue: {
    fontWeight: '700',
  },
  tableCard: {
    borderRadius: 16,
    marginTop: 8,
  },
  submissionsCard: {
    borderRadius: 20,
    marginTop: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  submissionsIcon: {
    backgroundColor: '#0B57D0',
  },
  submissionsContent: {
    paddingTop: 8,
  },
  submissionList: {
    gap: 12,
  },
  submissionCard: {
    borderRadius: 16,
    marginBottom: 4,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
    backgroundColor: '#FFFFFF',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  topScoreCard: {
    borderColor: '#FFD700',
    borderWidth: 2,
    backgroundColor: '#FFFEF7',
    elevation: 4,
    shadowOpacity: 0.15,
  },
  submissionCardContent: {
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  submissionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  submissionStudentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  submissionStudentDetails: {
    flex: 1,
    marginLeft: 12,
  },
  submissionNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  submissionNameText: {
    fontWeight: '600',
    flex: 1,
  },
  medalIcon: {
    marginLeft: 4,
  },
  submissionMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 2,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaIcon: {
    marginRight: 2,
  },
  metaText: {
    color: 'rgba(0,0,0,0.6)',
  },
  submissionGradeBadge: {
    alignItems: 'flex-end',
  },
  submissionGradeChip: {
    height: 32,
    borderRadius: 16,
  },
  submissionAvatar: {
    marginRight: 0,
  },
  submissionScoreSection: {
    gap: 12,
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 8,
  },
  scoreInfo: {
    flex: 1,
  },
  submissionScoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  submissionScoreIcon: {
    marginRight: 2,
  },
  submissionScoreLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: 'rgba(0,0,0,0.6)',
    fontWeight: '600',
  },
  submissionScoreValue: {
    fontWeight: '700',
    marginLeft: 24,
  },
  pointsInfo: {
    alignItems: 'flex-end',
  },
  pointsLabel: {
    color: 'rgba(0,0,0,0.6)',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontSize: 10,
  },
  pointsValue: {
    fontWeight: '600',
    color: 'rgba(0,0,0,0.8)',
  },
  submissionProgressSection: {
    gap: 8,
  },
  submissionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  statusIcon: {
    marginRight: 2,
  },
  statusText: {
    fontWeight: '600',
    fontSize: 12,
  },
  performanceCard: {
    borderRadius: 20,
    marginTop: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  performanceIcon: {
    backgroundColor: '#0B57D0',
  },
  performanceContent: {
    paddingTop: 8,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 48,
    gap: 12,
  },
  emptyTitle: {
    marginTop: 8,
    fontWeight: '600',
  },
  emptySubtext: {
    color: 'rgba(0,0,0,0.6)',
    textAlign: 'center',
    marginTop: 4,
  },
  studentList: {
    gap: 12,
  },
  studentCard: {
    borderRadius: 16,
    marginBottom: 4,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
    backgroundColor: '#FFFFFF',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  topPerformerCard: {
    borderColor: '#FFD700',
    borderWidth: 2,
    backgroundColor: '#FFFEF7',
    elevation: 4,
    shadowOpacity: 0.15,
  },
  studentCardContent: {
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  studentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  studentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  studentDetails: {
    flex: 1,
    marginLeft: 12,
  },
  studentNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  studentNameText: {
    fontWeight: '600',
    flex: 1,
  },
  trophyIcon: {
    marginLeft: 4,
  },
  studentSubtext: {
    color: 'rgba(0,0,0,0.6)',
    marginTop: 2,
  },
  studentAvatar: {
    marginRight: 0,
  },
  gradeBadge: {
    alignItems: 'flex-end',
  },
  gradeChipEnhanced: {
    height: 32,
    borderRadius: 16,
  },
  performanceMetrics: {
    gap: 12,
  },
  scoreSection: {
    marginBottom: 4,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  metricIcon: {
    marginRight: 2,
  },
  metricLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: 'rgba(0,0,0,0.6)',
    fontWeight: '600',
  },
  scoreValue: {
    fontWeight: '700',
    marginLeft: 22,
  },
  progressSection: {
    gap: 8,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: 'rgba(0,0,0,0.08)',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
  },
  progressInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  checkIcon: {
    marginRight: 2,
  },
  progressText: {
    fontWeight: '600',
    fontSize: 12,
  },
  studentCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatar: {
    backgroundColor: '#0B57D0',
  },
  studentName: {
    flex: 1,
  },
  gradeChip: {
    height: 28,
  },
  timeText: {
    color: 'rgba(0,0,0,0.5)',
    marginTop: 2,
  },
});

