import { supabase } from '@/lib/supabase/client';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  Share,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  List,
  MD3Colors,
  Menu,
  Text,
  useTheme,
} from 'react-native-paper';

interface EnrolledStudent {
  id: string;
  enrollment_id: string;
  student_id: string;
  enrolled_at: string;
  profile: {
    id: string;
    full_name: string;
    role: string;
  };
}

export default function ClassManagementScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const classId = params.id;
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const [classData, setClassData] = useState<any>(null);
  const [students, setStudents] = useState<EnrolledStudent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCheckingAccess, setIsCheckingAccess] = useState(true);
  const [menuVisible, setMenuVisible] = useState<string | null>(null);

  const contentMaxWidth = 1100;
  const horizontalPadding = windowWidth >= 1280 ? 48 : windowWidth >= 960 ? 36 : windowWidth >= 720 ? 28 : 20;
  const stackWorkspaceActions = windowWidth < 520;
  const metaColumns = useMemo(() => {
    if (windowWidth >= 1000) return 3;
    if (windowWidth >= 680) return 2;
    return 1;
  }, [windowWidth]);

  useEffect(() => {
    if (classId) {
      checkAccessAndLoadData();
    }
  }, [classId]);

  // Refresh data when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      if (classId && classData) {
        loadEnrolledStudents(classId);
      }
    }, [classId, classData])
  );

  const checkAccessAndLoadData = async () => {
    try {
      setIsCheckingAccess(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'You must be logged in');
        router.back();
        return;
      }

      // Check if user is a teacher
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (profile?.role !== 'teacher') {
        Alert.alert('Access Denied', 'Only teachers can manage classes');
        router.back();
        return;
      }

      // Load class data
      const { data: classInfo, error: classError } = await supabase
        .from('classes')
        .select('*')
        .eq('id', classId)
        .eq('created_by', user.id)
        .single();

      if (classError || !classInfo) {
        Alert.alert('Error', 'Class not found or you do not have access');
        router.back();
        return;
      }

      setClassData(classInfo);
      await loadEnrolledStudents(classId);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to load class data');
      router.back();
    } finally {
      setIsCheckingAccess(false);
    }
  };

  const loadEnrolledStudents = async (classId: string) => {
    try {
      setIsLoading(true);
      
      // First, get all enrollments for this class
      const { data: enrollments, error: enrollmentsError } = await supabase
        .from('class_enrollments')
        .select('id, student_id, enrolled_at')
        .eq('class_id', classId)
        .order('enrolled_at', { ascending: false });

      if (enrollmentsError) throw enrollmentsError;

      if (!enrollments || enrollments.length === 0) {
        setStudents([]);
        return;
      }

      // Get all student IDs
      const studentIds = enrollments.map((e) => e.student_id);

      // Fetch profiles for all students
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .in('id', studentIds);

      if (profilesError) throw profilesError;

      // Create a map of student_id to profile for quick lookup
      const profileMap = new Map(
        (profiles || []).map((profile) => [profile.id, profile])
      );

      // Combine enrollment data with profile data
      const studentsData = enrollments.map((enrollment) => ({
        id: enrollment.id,
        enrollment_id: enrollment.id,
        student_id: enrollment.student_id,
        enrolled_at: enrollment.enrolled_at,
        profile: profileMap.get(enrollment.student_id) || {
          id: enrollment.student_id,
          full_name: 'Unknown Student',
          role: 'student',
        },
      }));

      setStudents(studentsData);
    } catch (error: any) {
      console.error('Error loading students:', error);
      Alert.alert('Error', `Failed to load students: ${error.message}`);
      setStudents([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveStudent = (studentId: string, studentName: string) => {
    Alert.alert(
      'Remove Student',
      `Are you sure you want to remove ${studentName} from this class?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('class_enrollments')
                .delete()
                .eq('class_id', classId)
                .eq('student_id', studentId);

              if (error) {
                Alert.alert('Error', `Failed to remove student: ${error.message}`);
                return;
              }

              Alert.alert('Success', `${studentName} has been removed from the class`);
              // Reload students
              await loadEnrolledStudents(classId!);
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to remove student');
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  const handleShareClassCode = async () => {
    if (!classData?.class_code) {
      return;
    }

    try {
      await Share.share({
        title: 'Share Class Code',
        message: `Join ${classData.name} with class code: ${classData.class_code}`,
      });
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Unable to share class code');
    }
  };

  const handleRefreshRoster = () => {
    if (classId) {
      loadEnrolledStudents(classId);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  if (isCheckingAccess || !classData) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Loading..." />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <Text>Loading class data...</Text>
        </View>
      </View>
    );
  }

  const metaData = [
    { label: 'Section', value: classData.section || 'Not set' },
    { label: 'Room', value: classData.room || 'Not assigned' },
    {
      label: 'Created',
      value: classData.created_at ? formatDate(classData.created_at) : '—',
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header elevated>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content
          title="Manage Class"
          titleStyle={styles.appbarTitle}
          subtitle={classData.name}
          subtitleStyle={styles.appbarSubtitle}
        />
        <Appbar.Action
          icon="folder-cog-outline"
          onPress={() => router.push(`/pages/classes/class-workspace?id=${classId}`)}
        />
        <Appbar.Action
          icon="pencil"
          onPress={() => router.push(`/pages/classes/class-form?id=${classId}`)}
        />
      </Appbar.Header>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.contentWrapper, { maxWidth: contentMaxWidth }]}>
          <Card style={styles.workspaceCard} mode="elevated" elevation={3}>
            <Card.Content style={styles.workspaceContent}>
              <View style={styles.workspaceHeader}>
                <View style={styles.workspaceHeaderText}>
                  <Text variant="titleMedium" style={styles.workspaceTitle}>
                    Instructional workspace
                  </Text>
                  <Text variant="bodyMedium" style={styles.workspaceSubtitle}>
                    Manage class materials, submissions, and analytics in one place.
                  </Text>
                </View>
                <Avatar.Icon size={48} icon="note-multiple-outline" style={styles.workspaceAvatar} />
              </View>
              <View
                style={[
                  styles.workspaceActions,
                  stackWorkspaceActions && styles.workspaceActionsStacked,
                ]}>
                <Button
                  mode="contained"
                  icon="folder-cog"
                  onPress={() => router.push(`/pages/classes/class-workspace?id=${classId}`)}
                  style={stackWorkspaceActions ? styles.blockButton : undefined}
                >
                  Open workspace
                </Button>
                <Button
                  mode="text"
                  icon="file-plus-outline"
                  onPress={() => router.push(`/pages/classes/class-workspace?id=${classId}`)}
                  style={stackWorkspaceActions ? styles.blockButton : undefined}
                >
                  Add material
                </Button>
              </View>
            </Card.Content>
          </Card>
          
          {/* Class Info Card */}
          <Card style={styles.classInfoCard} mode="elevated" elevation={3}>
            <Card.Content style={styles.classCardContent}>
              <View style={[styles.classHeader, { backgroundColor: classData.color || theme.colors.primary }]}>
                <View style={styles.classHeaderText}>
                  <Text variant="titleLarge" style={styles.className}>
                    {classData.name}
                  </Text>
                  <Text variant="bodyMedium" style={styles.classSubtitle}>
                    {classData.subject || 'Subject not set'}
                  </Text>
                </View>
                <Avatar.Icon
                  size={54}
                  icon="book-education-outline"
                  color="#FFFFFF"
                  style={styles.classIcon}
                />
              </View>

              <View style={styles.classChips}>
                <Chip icon="account-group" compact>
                  {students.length} {students.length === 1 ? 'Student' : 'Students'}
                </Chip>
                {classData.section ? (
                  <Chip icon="alpha-s-box" compact mode="outlined">
                    Section {classData.section}
                  </Chip>
                ) : null}
              </View>

              <View style={styles.metaGrid}>
                {metaData.map((item) => (
                  <View
                    key={item.label}
                    style={[
                      styles.metaItem,
                      metaColumns === 1
                        ? styles.metaItemFull
                        : metaColumns === 2
                        ? styles.metaItemHalf
                        : styles.metaItemThird,
                    ]}>
                    <Text variant="labelMedium" style={styles.metaLabel}>
                      {item.label}
                    </Text>
                    <Text variant="bodyLarge" style={styles.metaValue}>
                      {item.value}
                    </Text>
                  </View>
                ))}
              </View>

              <Divider style={styles.cardDivider} />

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
                  accessibilityLabel="Share class code"
                  onPress={handleShareClassCode}
                  style={styles.copyButton}
                />
              </View>
            </Card.Content>
          </Card>

          {/* Students List */}
          <View style={styles.studentsSection}>
            <View style={styles.sectionHeader}>
              <Text variant="headlineSmall" style={styles.sectionTitle}>
                Enrolled Students
              </Text>
              <Text variant="bodyMedium" style={styles.studentCount}>
                {students.length} {students.length === 1 ? 'student' : 'students'}
              </Text>
            </View>

            <Card style={styles.studentsCard} mode="elevated" elevation={3}>
              <Card.Content style={styles.studentsCardContent}>
                <View style={[styles.studentsCardHeader, stackWorkspaceActions && styles.studentsCardHeaderStacked]}>
                  <View style={styles.studentsCardHeaderText}>
                    <Text variant="titleMedium" style={styles.studentsCardTitle}>
                      Class roster
                    </Text>
                    <Text variant="bodySmall" style={styles.studentsCardSubtitle}>
                      Keep track of everyone enrolled in this class
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.studentsCardActions,
                      stackWorkspaceActions && styles.studentsCardActionsStacked,
                    ]}>
                    <Chip icon="account-group" compact mode="outlined">
                      {students.length} {students.length === 1 ? 'Student' : 'Students'}
                    </Chip>
                    <IconButton
                      icon="refresh"
                      onPress={handleRefreshRoster}
                      accessibilityLabel="Refresh roster"
                      disabled={isLoading}
                      style={styles.refreshButton}
                    />
                  </View>
                </View>

                {isLoading ? (
                  <View style={styles.stateContainer}>
                    <ActivityIndicator animating size="small" />
                    <Text variant="bodyMedium" style={styles.stateText}>
                      Loading roster...
                    </Text>
                  </View>
                ) : students.length === 0 ? (
                  <View style={styles.stateContainer}>
                    <Avatar.Icon
                      size={56}
                      icon="account-group-outline"
                      style={styles.stateIcon}
                      color={theme.colors.primary}
                    />
                    <Text variant="titleMedium" style={styles.emptyTitle}>
                      No Students Enrolled
                    </Text>
                    <Text variant="bodyMedium" style={styles.emptyText}>
                      Students can join this class using the class code: {classData.class_code}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.studentList}>
                    {students.map((student, index) => (
                      <View key={student.id}>
                        <List.Item
                          title={student.profile?.full_name || 'Unknown Student'}
                          description={() => (
                            <View style={styles.studentMeta}>
                              <Text style={styles.studentDescription}>
                                Enrolled {formatDate(student.enrolled_at)}
                              </Text>
                              <Chip compact mode="flat" style={styles.roleChip}>
                                {student.profile?.role === 'teacher' ? 'Teacher' : 'Student'}
                              </Chip>
                            </View>
                          )}
                          left={() => (
                            <Avatar.Text
                              size={48}
                              label={student.profile?.full_name
                                ?.split(' ')
                                .map((n) => n[0])
                                .join('')
                                .toUpperCase()
                                .slice(0, 2) || '??'}
                              style={styles.avatar}
                            />
                          )}
                          right={() => (
                            <Menu
                              visible={menuVisible === student.id}
                              onDismiss={() => setMenuVisible(null)}
                              anchor={
                                <IconButton
                                  icon="dots-vertical"
                                  onPress={() => setMenuVisible(student.id)}
                                />
                              }
                              contentStyle={styles.menuContent}>
                              <Menu.Item
                                onPress={() => {
                                  setMenuVisible(null);
                                  handleRemoveStudent(
                                    student.student_id,
                                    student.profile?.full_name || 'this student'
                                  );
                                }}
                                leadingIcon="account-remove"
                                title="Remove from class"
                                titleStyle={{ color: MD3Colors.error50 }}
                              />
                            </Menu>
                          )}
                          titleStyle={styles.studentName}
                          style={styles.studentListItem}
                        />
                        {index < students.length - 1 && <Divider style={styles.studentDivider} />}
                      </View>
                    ))}
                  </View>
                )}
              </Card.Content>
            </Card>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  classCardContent: {
    gap: 16,
  },
  appbarTitle: {
    fontWeight: '600',
    fontSize: 20,
  },
  appbarSubtitle: {
    fontSize: 13,
    opacity: 0.7,
    marginTop: 2,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 20,
    paddingBottom: 40,
    gap: 24,
    alignItems: 'center',
  },
  contentWrapper: {
    width: '100%',
    gap: 24,
  },
  workspaceCard: {
    borderRadius: 20,
  },
  workspaceContent: {
    gap: 16,
  },
  workspaceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  workspaceHeaderText: {
    flex: 1,
  },
  workspaceTitle: {
    fontWeight: '600',
  },
  workspaceSubtitle: {
    opacity: 0.7,
    marginTop: 4,
  },
  workspaceAvatar: {
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  workspaceActions: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  workspaceActionsStacked: {
    flexDirection: 'column',
  },
  blockButton: {
    flex: 1,
    alignSelf: 'stretch',
  },
  classInfoCard: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  classHeader: {
    padding: 20,
    borderRadius: 18,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  className: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 22,
  },
  classSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    marginTop: 6,
  },
  classHeaderText: {
    flex: 1,
    paddingRight: 12,
  },
  classIcon: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  classChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metaItem: {
    flexGrow: 1,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.03)',
  },
  metaItemFull: {
    width: '100%',
  },
  metaItemHalf: {
    width: '48%',
  },
  metaItemThird: {
    width: '31%',
  },
  metaLabel: {
    opacity: 0.6,
    marginBottom: 4,
  },
  metaValue: {
    fontWeight: '600',
  },
  classCode: {
    fontFamily: 'monospace',
    fontWeight: '600',
    letterSpacing: 1,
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
  copyButton: {
    margin: 0,
  },
  cardDivider: {
    marginVertical: 4,
  },
  studentsSection: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTitle: {
    fontWeight: '600',
    fontSize: 22,
    letterSpacing: 0.15,
  },
  studentCount: {
    opacity: 0.7,
    fontWeight: '500',
  },
  studentsCard: {
    borderRadius: 20,
    marginTop: 8,
  },
  studentsCardContent: {
    gap: 20,
  },
  studentsCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  studentsCardHeaderStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  studentsCardHeaderText: {
    flex: 1,
  },
  studentsCardTitle: {
    fontWeight: '600',
  },
  studentsCardSubtitle: {
    opacity: 0.7,
    marginTop: 2,
  },
  studentsCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  studentsCardActionsStacked: {
    width: '100%',
    justifyContent: 'flex-start',
    gap: 8,
    flexWrap: 'wrap',
  },
  refreshButton: {
    margin: 0,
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
  stateContainer: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 12,
  },
  stateText: {
    opacity: 0.8,
  },
  stateIcon: {
    backgroundColor: 'rgba(0,0,0,0.04)',
  },
  avatar: {
    backgroundColor: MD3Colors.primary50,
  },
  studentList: {
    gap: 4,
  },
  studentListItem: {
    borderRadius: 12,
    paddingHorizontal: 4,
  },
  studentMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  studentName: {
    fontWeight: '600',
    fontSize: 16,
  },
  studentDescription: {
    fontSize: 13,
    opacity: 0.7,
    marginTop: 4,
  },
  roleChip: {
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  studentDivider: {
    marginHorizontal: 12,
  },
  menuContent: {
    borderRadius: 16,
    elevation: 8,
  },
});

