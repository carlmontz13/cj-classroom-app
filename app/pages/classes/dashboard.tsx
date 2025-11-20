import { supabase } from '@/lib/supabase/client';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { DimensionValue } from 'react-native';
import { Alert, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import {
  Appbar,
  Avatar,
  Badge,
  Card,
  Chip,
  Divider,
  FAB,
  IconButton,
  List,
  MD3Colors,
  Menu,
  Text,
  useTheme,
} from 'react-native-paper';

interface UpcomingQuiz {
  id: string;
  title: string;
  class: string;
  classId: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  deadline: string | null;
  quizId: string;
}

interface ClassCardProps {
  classItem: {
    id: string;
    name: string;
    teacher: string;
    subject?: string | null;
    section?: string | null;
    room?: string | null;
    classCode: string;
    color: string;
    studentCount: number;
    upcomingAssignments: number;
  };
  onPress: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string, name: string) => void;
  theme: any;
  userRole?: 'teacher' | 'student' | null;
  cardWidth?: DimensionValue;
}

interface UserProfileInfo {
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  joinedAt?: string | null;
}

const ClassCard: React.FC<ClassCardProps> = ({ classItem, onPress, onEdit, onDelete, theme, userRole, cardWidth }) => {
  const [menuVisible, setMenuVisible] = useState(false);
  const isTeacher = userRole === 'teacher';

  return (
    <TouchableOpacity
      activeOpacity={0.95}
      onPress={onPress}
      style={[styles.classCardContainer, cardWidth ? { width: cardWidth } : null]}>
      <Card style={styles.classCard} mode="elevated" elevation={2}>
        <View style={[styles.classHeader, { backgroundColor: classItem.color }]}>
          <View style={styles.classHeaderOverlay} />
          <View style={styles.classHeaderContent}>
            <View style={styles.classNameContainer}>
              <Text variant="titleMedium" style={styles.className} numberOfLines={2}>
                {classItem.name}
              </Text>
            </View>
            {/* Only show menu for teachers */}
            {isTeacher && (
              <Menu
                visible={menuVisible}
                onDismiss={() => setMenuVisible(false)}
                anchor={
                  <IconButton
                    icon="dots-vertical"
                    iconColor="#FFFFFF"
                    size={18}
                    onPress={() => setMenuVisible(true)}
                    style={styles.menuButton}
                  />
                }
                contentStyle={styles.menuContent}>
                <Menu.Item
                  onPress={() => {
                    setMenuVisible(false);
                    onEdit(classItem.id);
                  }}
                  leadingIcon="pencil"
                  title="Edit class"
                />
                <Menu.Item
                  onPress={() => {
                    setMenuVisible(false);
                  }}
                  leadingIcon="archive"
                  title="Archive class"
                />
                <Divider />
                <Menu.Item
                  onPress={() => {
                    setMenuVisible(false);
                    onDelete(classItem.id, classItem.name);
                  }}
                  leadingIcon="delete"
                  title="Delete class"
                  titleStyle={{ color: MD3Colors.error50 }}
                />
              </Menu>
            )}
          </View>
        </View>
        <Card.Content style={styles.classContent}>
          <View style={styles.classContentTop}>
            <Text variant="bodyMedium" style={styles.teacherName} numberOfLines={1}>
              {classItem.teacher}
            </Text>
          {classItem.subject && (
            <Chip
              icon="book-open-variant"
              mode="flat"
              compact
              style={styles.subjectChip}
              textStyle={styles.subjectChipText}>
              {classItem.subject}
            </Chip>
          )}
          {classItem.section && (
            <Chip
              icon="account-group"
              mode="flat"
              compact
              style={styles.subjectChip}
              textStyle={styles.subjectChipText}>
              Section {classItem.section}
            </Chip>
          )}
          {classItem.room && (
            <Chip
              icon="door"
              mode="flat"
              compact
              style={styles.subjectChip}
              textStyle={styles.subjectChipText}>
              {classItem.room}
            </Chip>
          )}
          </View>
          <Divider style={styles.classDivider} />
          <View style={styles.classInfo}>
            <View style={styles.classInfoItem}>
              <Text variant="labelSmall" style={styles.classCodeLabel}>
                CLASS CODE
              </Text>
              <View style={styles.classCodeContainer}>
                <Text style={styles.classCodeText}>{classItem.classCode}</Text>
              </View>
            </View>
            <View style={styles.classInfoItem}>
              <Text variant="labelSmall" style={styles.studentCountLabel}>
                STUDENTS
              </Text>
              <View style={styles.studentCountContainer}>
                <Text variant="titleMedium" style={styles.studentCount}>
                  {classItem.studentCount}
                </Text>
              </View>
            </View>
          </View>
          {classItem.upcomingAssignments > 0 && (
            <View style={styles.assignmentsBadgeContainer}>
              <Badge
                visible={true}
                size={18}
                style={[styles.assignmentsBadge, { backgroundColor: MD3Colors.error50 }]}>
                {classItem.upcomingAssignments}
              </Badge>
              <Text style={styles.assignmentsText}>
                {classItem.upcomingAssignments === 1 ? 'assignment due' : 'assignments due'}
              </Text>
            </View>
          )}
        </Card.Content>
      </Card>
    </TouchableOpacity>
  );
};

export default function DashboardScreen() {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [menuVisible, setMenuVisible] = useState(false);
  const [userRole, setUserRole] = useState<'teacher' | 'student' | null>(null);
  const [isLoadingRole, setIsLoadingRole] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfileInfo | null>(null);
  const [classes, setClasses] = useState<any[]>([]);
  const [isLoadingClasses, setIsLoadingClasses] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [upcomingQuizzes, setUpcomingQuizzes] = useState<UpcomingQuiz[]>([]);
  const [isLoadingQuizzes, setIsLoadingQuizzes] = useState(false);

  const contentMaxWidth = 1240;
  const contentHorizontalPadding = windowWidth >= 1280 ? 48 : windowWidth >= 900 ? 32 : 20;
  const columnCount = useMemo(() => {
    if (windowWidth >= 1280) return 4;
    if (windowWidth >= 1024) return 3;
    if (windowWidth >= 720) return 2;
    return 1;
  }, [windowWidth]);
  const gridGap = 16;
  const boundedWidth = Math.min(windowWidth, contentMaxWidth);
  const gridWidth = Math.max(boundedWidth - contentHorizontalPadding * 2, 0);
  const computedCardWidth =
    columnCount === 1 ? gridWidth : Math.max(260, (gridWidth - gridGap * (columnCount - 1)) / columnCount);
  const classCardWidth: DimensionValue = columnCount === 1 ? '100%' : computedCardWidth;

  useEffect(() => {
    loadUserRole();
  }, []);

  useEffect(() => {
    if (userRole) {
      loadClasses();
      if (userRole === 'student') {
        loadUpcomingQuizzes();
      }
    }
  }, [userRole]);

  // Refresh classes when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      if (userRole) {
        loadClasses();
        if (userRole === 'student') {
          loadUpcomingQuizzes();
        }
      }
    }, [userRole])
  );

  const getInitials = (name?: string | null) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  };

  const formatDate = (dateString?: string | null) => {
    if (!dateString) return '—';
    try {
      return new Date(dateString).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  const loadUserRole = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/pages/auth/login');
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('role, full_name')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      setUserRole(data?.role as 'teacher' | 'student');
      setUserProfile({
        fullName: data?.full_name || user.user_metadata?.full_name || user.email || 'User',
        email: user.email || '—',
        avatarUrl: user.user_metadata?.avatar_url || null,
        joinedAt: user.created_at || null,
      });
    } catch (error: any) {
      console.error('Error loading user role:', error);
    } finally {
      setIsLoadingRole(false);
    }
  };

  const loadClasses = async () => {
    try {
      setIsLoadingClasses(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      if (userRole === 'teacher') {
        // Load classes created by teacher
        const { data, error } = await supabase
          .from('classes')
          .select('id, name, teacher_name, section, subject, room, class_code, color, created_at, updated_at')
          .eq('created_by', user.id)
          .order('created_at', { ascending: false });

        if (error) {
          console.error('Error loading classes:', error);
          Alert.alert('Error', `Failed to load classes: ${error.message}`);
          throw error;
        }
        
        console.log('Loaded classes for teacher:', data);
        console.log('User ID:', user.id);
        console.log('Number of classes:', data?.length || 0);
        setClasses(data || []);
      } else if (userRole === 'student') {
        // Load classes student is enrolled in
        const { data, error } = await supabase
          .from('class_enrollments')
          .select(
            `
            class_id,
            enrolled_at,
            classes (
              id,
              name,
              teacher_name,
              section,
              subject,
              room,
              class_code,
              color,
              created_at
            )
          `
          )
          .eq('student_id', user.id)
          .order('enrolled_at', { ascending: false });

        if (error) throw error;
        // Transform the data to match the expected format
        const enrolledClasses = (data || []).map((enrollment: any) => ({
          ...enrollment.classes,
          enrollment_id: enrollment.class_id,
        }));
        setClasses(enrolledClasses);
      }
    } catch (error: any) {
      console.error('Error loading classes:', error);
      Alert.alert('Error', `Failed to load classes: ${error.message || 'Unknown error'}`);
      setClasses([]); // Set empty array on error
    } finally {
      setIsLoadingClasses(false);
    }
  };

  const loadUpcomingQuizzes = async () => {
    try {
      setIsLoadingQuizzes(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      // First, get all enrolled class IDs
      const { data: enrollmentsData, error: enrollmentsError } = await supabase
        .from('class_enrollments')
        .select('class_id')
        .eq('student_id', user.id);

      if (enrollmentsError) {
        console.error('Error loading enrollments:', enrollmentsError);
        setUpcomingQuizzes([]);
        return;
      }

      if (!enrollmentsData || enrollmentsData.length === 0) {
        setUpcomingQuizzes([]);
        return;
      }

      const enrolledClassIds = new Set(enrollmentsData.map((e) => e.class_id));

      // Get all open quizzes from classes the student is enrolled in
      const { data: quizzesData, error: quizzesError } = await supabase
        .from('quizzes')
        .select(
          `
          id,
          title,
          deadline,
          created_at,
          classes (
            id,
            name
          )
        `
        )
        .eq('status', 'open')
        .in('class_id', Array.from(enrolledClassIds))
        .order('deadline', { ascending: true, nullsFirst: false });

      if (quizzesError) {
        console.error('Error loading quizzes:', quizzesError);
        throw quizzesError;
      }

      // Get all quiz submissions to filter out already submitted quizzes
      const { data: submissionsData, error: submissionsError } = await supabase
        .from('quiz_submissions')
        .select('quiz_id')
        .eq('student_id', user.id);

      if (submissionsError) {
        console.error('Error loading submissions:', submissionsError);
        // Continue even if submissions fail to load
      }

      const submittedQuizIds = new Set((submissionsData || []).map((s) => s.quiz_id));

      // Filter quizzes: only show quizzes that haven't been submitted
      const upcomingQuizzesList: UpcomingQuiz[] = (quizzesData || [])
        .filter((quiz: any) => {
          return !submittedQuizIds.has(quiz.id);
        })
        .map((quiz: any) => {
          const deadline = quiz.deadline ? new Date(quiz.deadline) : null;
          const now = new Date();
          let dueDate = 'No deadline';
          let priority: 'high' | 'medium' | 'low' = 'low';

          if (deadline) {
            const diffTime = deadline.getTime() - now.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            if (diffDays < 0) {
              dueDate = 'Overdue';
              priority = 'high';
            } else if (diffDays === 0) {
              dueDate = 'Due today';
              priority = 'high';
            } else if (diffDays === 1) {
              dueDate = 'Due tomorrow';
              priority = 'high';
            } else if (diffDays <= 3) {
              dueDate = `Due in ${diffDays} days`;
              priority = 'high';
            } else if (diffDays <= 7) {
              dueDate = `Due in ${diffDays} days`;
              priority = 'medium';
            } else {
              dueDate = `Due in ${diffDays} days`;
              priority = 'low';
            }
          }

          return {
            id: quiz.id,
            quizId: quiz.id,
            title: quiz.title,
            class: quiz.classes?.name || 'Unknown Class',
            classId: quiz.classes?.id || '',
            dueDate,
            priority,
            deadline: quiz.deadline,
          };
        })
        .slice(0, 10); // Limit to 10 most urgent quizzes

      setUpcomingQuizzes(upcomingQuizzesList);
    } catch (error: any) {
      console.error('Error loading upcoming quizzes:', error);
      setUpcomingQuizzes([]);
    } finally {
      setIsLoadingQuizzes(false);
    }
  };

  const handleClassPress = (classId: string) => {
    if (userRole === 'teacher') {
      router.push(`/pages/classes/class-management?id=${classId}`);
    } else if (userRole === 'student') {
      router.push(`/pages/classes/student-class-management?id=${classId}`);
    }
  };

  const handleCreateClass = () => {
    // Navigate to create class page
    router.push('/pages/classes/class-form');
  };

  const handleJoinClass = () => {
    // Navigate to join class page
    router.push('/pages/classes/join-class');
  };

  const handleDeleteClass = (classId: string, className: string) => {
    Alert.alert(
      'Delete Class',
      `Are you sure you want to delete "${className}"? This action cannot be undone and will remove all associated data including student enrollments.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const {
                data: { user },
              } = await supabase.auth.getUser();
              if (!user) {
                Alert.alert('Error', 'You must be logged in to delete a class');
                return;
              }

              // Delete the class (cascade will handle enrollments)
              const { error } = await supabase
                .from('classes')
                .delete()
                .eq('id', classId)
                .eq('created_by', user.id); // Ensure user owns the class

              if (error) {
                Alert.alert('Error', `Failed to delete class: ${error.message}`);
                return;
              }

              Alert.alert('Success', 'Class deleted successfully');
              // Reload classes
              await loadClasses();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to delete class');
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  const roleThemeTokens =
    userRole === 'teacher'
      ? {
          surface: theme.colors.primaryContainer,
          border: theme.colors.primary,
          text: theme.colors.onPrimaryContainer,
          subtleText: theme.colors.onPrimaryContainer,
          metaLabel: theme.colors.onPrimaryContainer,
          chipBg: theme.colors.primary,
          chipText: theme.colors.onPrimary,
        }
      : userRole === 'student'
      ? {
          surface: theme.colors.tertiaryContainer,
          border: theme.colors.tertiary,
          text: theme.colors.onTertiaryContainer,
          subtleText: theme.colors.onTertiaryContainer,
          metaLabel: theme.colors.onTertiaryContainer,
          chipBg: theme.colors.tertiary,
          chipText: theme.colors.onTertiary,
        }
      : {
          surface: theme.colors.primaryContainer,
          border: theme.colors.primary,
          text: theme.colors.onPrimaryContainer,
          subtleText: theme.colors.onPrimaryContainer,
          metaLabel: theme.colors.onPrimaryContainer,
          chipBg: theme.colors.primary,
          chipText: theme.colors.onPrimary,
        };

  const roleSurfaceColor = roleThemeTokens.surface;
  const roleSurfaceTint = roleThemeTokens.border;

  const fabThemeTokens =
    userRole === 'teacher'
      ? {
          background: theme.colors.primary,
          text: theme.colors.onPrimary,
          icon: theme.colors.onPrimary,
          shadow: theme.colors.shadow,
        }
      : userRole === 'student'
      ? {
          background: theme.colors.tertiary,
          text: theme.colors.onTertiary,
          icon: theme.colors.onTertiary,
          shadow: theme.colors.shadow,
        }
      : {
          background: theme.colors.primary,
          text: theme.colors.onPrimary,
          icon: theme.colors.onPrimary,
          shadow: theme.colors.shadow,
        };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      {/* Appbar Header */}
      <Appbar.Header elevated style={styles.appbar}>
        <Appbar.Content
          title="The Classroom App"
          titleStyle={styles.appbarTitle}
          subtitle={
            isLoadingClasses
              ? 'Loading...'
              : `${classes.length} class${classes.length !== 1 ? 'es' : ''}`
          }
          subtitleStyle={styles.appbarSubtitle}
        />
        <Menu
          visible={menuVisible}
          onDismiss={() => setMenuVisible(false)}
          anchor={
            <Appbar.Action
              icon="account-circle"
              onPress={() => setMenuVisible(true)}
            />
          }
          contentStyle={styles.menuContent}>
          <Menu.Item
            onPress={() => {
              setMenuVisible(false);
              router.replace('/pages/auth/login');
            }}
            leadingIcon="logout"
            title="Logout"
            titleStyle={{ color: MD3Colors.error50 }}
          />
        </Menu>
      </Appbar.Header>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: contentHorizontalPadding,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              if (userRole) {
                await loadClasses();
                if (userRole === 'student') {
                  await loadUpcomingQuizzes();
                }
              }
              setRefreshing(false);
            }}
          />
        }>
        
        <View style={[styles.contentWrapper, { maxWidth: contentMaxWidth }]}>
          {/* Profile Card */}
          {!isLoadingRole && userProfile && (
            <Card style={styles.profileCard} mode="elevated" elevation={3}>
              <Card.Content style={styles.profileCardContentWrapper}>
                <View
                  style={[
                    styles.profileSurface,
                    { backgroundColor: roleSurfaceColor, borderColor: roleSurfaceTint },
                  ]}>
                  <View style={styles.profileCardContent}>
                    {userProfile.avatarUrl ? (
                      <Avatar.Image
                        size={70}
                        source={{ uri: userProfile.avatarUrl }}
                        style={[styles.profileAvatar, { backgroundColor: roleThemeTokens.chipBg }]}
                      />
                    ) : (
                      <Avatar.Text
                        size={70}
                        label={getInitials(userProfile.fullName)}
                        style={[styles.profileAvatar, { backgroundColor: roleThemeTokens.chipBg }]}
                      />
                    )}
                    <View style={styles.profileDetails}>
                      <Text variant="titleLarge" style={[styles.profileName, { color: roleThemeTokens.text }]}>
                        {userProfile.fullName}
                      </Text>
                      <Text variant="bodyMedium" style={[styles.profileEmail, { color: roleThemeTokens.subtleText }]}>
                        {userProfile.email}
                      </Text>
                      {userRole && (
                        <Chip
                          icon={userRole === 'teacher' ? 'account-tie' : 'school-outline'}
                          compact
                          selectedColor={roleThemeTokens.chipText}
                          style={[styles.roleChip, { backgroundColor: roleThemeTokens.chipBg }]}
                          textStyle={[styles.roleChipText, { color: roleThemeTokens.chipText }]}>
                          {userRole === 'teacher' ? 'Teacher' : 'Student'}
                        </Chip>
                      )}
                    </View>
                  </View>
                  <View style={[styles.profileMetaRow, { borderTopColor: roleSurfaceTint }]}>
                    <View style={styles.profileMetaItem}>
                      <Text
                        variant="labelSmall"
                        style={[styles.profileMetaLabel, { color: roleThemeTokens.metaLabel }]}>
                        Email
                      </Text>
                      <Text
                        variant="bodyMedium"
                        style={[styles.profileMetaValue, { color: roleThemeTokens.text }]}>
                        {userProfile.email}
                      </Text>
                    </View>
                    <View style={styles.profileMetaItem}>
                      <Text
                        variant="labelSmall"
                        style={[styles.profileMetaLabel, { color: roleThemeTokens.metaLabel }]}>
                        Member Since
                      </Text>
                      <Text
                        variant="bodyMedium"
                        style={[styles.profileMetaValue, { color: roleThemeTokens.text }]}>
                        {formatDate(userProfile.joinedAt)}
                      </Text>
                    </View>
                  </View>
                </View>
              </Card.Content>
            </Card>
          )}

          {/* To-do Section - Only for Students */}
          {userRole === 'student' && !isLoadingQuizzes && upcomingQuizzes.length > 0 && (
            <View style={styles.todoSection}>
              <View style={styles.sectionHeader}>
                <Text variant="headlineSmall" style={styles.sectionTitle}>
                  Upcoming Quizzes
                </Text>
              </View>
              <Card style={styles.todoCard} mode="elevated" elevation={2}>
                {upcomingQuizzes.map((quiz, index) => (
                  <TouchableOpacity
                    key={quiz.id}
                    activeOpacity={0.7}
                    onPress={() => {
                      router.push(`/pages/classes/quiz-detail?id=${quiz.quizId}&classId=${quiz.classId}`);
                    }}>
                    <View>
                      <List.Item
                        title={quiz.title}
                        description={`${quiz.class} • ${quiz.dueDate}`}
                        titleStyle={styles.todoTitle}
                        descriptionStyle={styles.todoDescription}
                        style={styles.todoItem}
                        left={(props) => (
                          <View style={styles.todoIconContainer}>
                            <List.Icon
                              {...props}
                              icon="clipboard-check"
                              color={quiz.priority === 'high' ? MD3Colors.error50 : MD3Colors.tertiary50}
                            />
                          </View>
                        )}
                        right={(props) => (
                          <Chip
                            mode="flat"
                            compact
                            style={[
                              styles.priorityChip,
                              {
                                backgroundColor:
                                  quiz.priority === 'high'
                                    ? MD3Colors.error20
                                    : quiz.priority === 'medium'
                                    ? MD3Colors.tertiary20
                                    : MD3Colors.primary20,
                              },
                            ]}
                            textStyle={[
                              styles.priorityChipText,
                              {
                                color:
                                  quiz.priority === 'high'
                                    ? MD3Colors.error80
                                    : quiz.priority === 'medium'
                                    ? MD3Colors.tertiary80
                                    : MD3Colors.primary80,
                              },
                            ]}>
                            {quiz.priority === 'high' ? 'High' : quiz.priority === 'medium' ? 'Medium' : 'Low'}
                          </Chip>
                        )}
                        titleNumberOfLines={2}
                        descriptionNumberOfLines={2}
                      />
                      {index < upcomingQuizzes.length - 1 && <Divider style={styles.todoDivider} />}
                    </View>
                  </TouchableOpacity>
                ))}
              </Card>
            </View>
          )}

          {/* Classes Section */}
          <View style={styles.classesSection}>
            <View style={styles.sectionHeader}>
              <Text variant="headlineSmall" style={styles.sectionTitle}>
                Your Classes
              </Text>
            </View>
            {isLoadingClasses ? (
              <View style={styles.loadingContainer}>
                <Text>Loading classes...</Text>
              </View>
            ) : classes.length === 0 ? (
              <Card style={styles.emptyCard} mode="elevated" elevation={1}>
                <Card.Content style={styles.emptyContent}>
                  <Text variant="titleMedium" style={styles.emptyTitle}>
                    {userRole === 'teacher'
                      ? 'No classes yet'
                      : 'Not enrolled in any classes'}
                  </Text>
                  <Text variant="bodyMedium" style={styles.emptyText}>
                    {userRole === 'teacher'
                      ? 'Create your first class to get started'
                      : 'Join a class using a class code from your teacher'}
                  </Text>
                </Card.Content>
              </Card>
            ) : (
              <View style={styles.classesGrid}>
                {classes.map((classItem) => (
                  <ClassCard
                    key={classItem.id}
                    classItem={{
                      id: classItem.id,
                      name: classItem.name,
                      teacher: classItem.teacher_name,
                      section: classItem.section,
                      subject: classItem.subject,
                      room: classItem.room,
                      classCode: classItem.class_code,
                      color: classItem.color,
                      studentCount: 0, // TODO: Load actual count
                      upcomingAssignments: 0, // TODO: Load actual count
                    }}
                    onPress={() => handleClassPress(classItem.id)}
                    onEdit={(id) => router.push(`/pages/classes/class-form?id=${id}`)}
                    onDelete={handleDeleteClass}
                    theme={theme}
                    userRole={userRole}
                    cardWidth={classCardWidth}
                  />
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Floating Action Button */}
      {!isLoadingRole && userRole && (
        <FAB
          icon={userRole === 'teacher' ? 'plus' : 'account-plus'}
          mode="elevated"
          style={[
            styles.fab,
            {
              backgroundColor: fabThemeTokens.background,
              shadowColor: fabThemeTokens.shadow,
            },
          ]}
          color={fabThemeTokens.icon}
          onPress={userRole === 'teacher' ? handleCreateClass : handleJoinClass}
          label={userRole === 'teacher' ? 'Create Class' : 'Join Class'}
          size="medium"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  appbar: {
    elevation: 0,
  },
  appbarTitle: {
    fontWeight: '600',
    fontSize: 22,
    letterSpacing: 0.15,
  },
  appbarSubtitle: {
    fontSize: 13,
    opacity: 0.7,
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 20,
    paddingBottom: 100,
    alignItems: 'center',
  },
  contentWrapper: {
    width: '100%',
    gap: 28,
  },
  profileCard: {
    borderRadius: 24,
  },
  profileCardContentWrapper: {
    padding: 0,
    borderRadius: 24,
    overflow: 'hidden',
  },
  profileSurface: {
    padding: 20,
    borderRadius: 24,
    borderWidth: 1,
  },
  profileCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  profileAvatar: {
    backgroundColor: 'rgba(0, 0, 0, 0.12)',
  },
  profileDetails: {
    flex: 1,
  },
  profileName: {
    fontWeight: '600',
    marginBottom: 4,
  },
  profileEmail: {
    marginBottom: 10,
  },
  roleChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
  },
  roleChipText: {
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  profileMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
    gap: 12,
  },
  profileMetaItem: {
    flex: 1,
  },
  profileMetaLabel: {
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  profileMetaValue: {
    fontWeight: '600',
  },
  todoSection: {
    marginBottom: 4,
  },
  todoCard: {
    borderRadius: 20,
    marginTop: 12,
    overflow: 'hidden',
  },
  todoItem: {
    paddingVertical: 4,
  },
  todoIconContainer: {
    marginRight: 8,
  },
  todoDivider: {
    marginHorizontal: 16,
  },
  priorityChip: {
    marginRight: 8,
    height: 28,
  },
  priorityChipText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  todoTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    letterSpacing: 0.1,
  },
  todoDescription: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.65,
    marginTop: 2,
  },
  classesSection: {
    marginTop: 4,
  },
  sectionHeader: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontWeight: '600',
    fontSize: 22,
    letterSpacing: 0.15,
  },
  classesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    gap: 16,
    justifyContent: 'flex-start',
  },
  classCardContainer: {
    flexGrow: 1,
  },
  classCard: {
    borderRadius: 20,
    overflow: 'hidden',
    height: 240,
    borderWidth: 0,
  },
  classHeader: {
    padding: 20,
    minHeight: 100,
    justifyContent: 'flex-end',
    position: 'relative',
  },
  classHeaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  classHeaderContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 8,
    zIndex: 1,
  },
  classNameContainer: {
    flex: 1,
    paddingRight: 8,
  },
  className: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 24,
    letterSpacing: 0.15,
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  menuButton: {
    margin: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  menuContent: {
    borderRadius: 16,
    elevation: 8,
  },
  classContent: {
    padding: 20,
    flex: 1,
    justifyContent: 'space-between',
  },
  classContentTop: {
    marginBottom: 4,
  },
  teacherName: {
    fontWeight: '600',
    marginBottom: 10,
    fontSize: 15,
    letterSpacing: 0.1,
  },
  subjectChip: {
    alignSelf: 'flex-start',
    height: 28,
  },
  subjectChipText: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  classDivider: {
    marginVertical: 16,
    opacity: 0.12,
  },
  classInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
  },
  classInfoItem: {
    flex: 1,
  },
  classCodeLabel: {
    opacity: 0.6,
    marginBottom: 8,
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.8,
  },
  classCodeContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.08)',
  },
  classCodeText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1,
    fontFamily: 'System',
  },
  studentCountLabel: {
    opacity: 0.6,
    marginBottom: 8,
    fontSize: 10,
    fontWeight: '500',
    textAlign: 'right',
    letterSpacing: 0.8,
  },
  studentCountContainer: {
    alignItems: 'flex-end',
  },
  studentCount: {
    fontWeight: '700',
    fontSize: 18,
    letterSpacing: 0.15,
  },
  assignmentsBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
  },
  assignmentsBadge: {
    marginRight: 0,
  },
  assignmentsText: {
    fontSize: 11,
    fontWeight: '500',
    opacity: 0.7,
    letterSpacing: 0.2,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    borderRadius: 24,
    elevation: 0,
    paddingHorizontal: 10,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyCard: {
    borderRadius: 20,
    marginTop: 12,
  },
  emptyContent: {
    padding: 40,
    alignItems: 'center',
  },
  emptyTitle: {
    marginBottom: 8,
    textAlign: 'center',
    fontWeight: '600',
  },
  emptyText: {
    textAlign: 'center',
    opacity: 0.7,
  },
});

