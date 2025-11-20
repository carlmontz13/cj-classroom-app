import { supabase } from '@/lib/supabase/client';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  Appbar,
  Button,
  Card,
  HelperText,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';

export default function JoinClassScreen() {
  const theme = useTheme();
  const [classCode, setClassCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingRole, setIsCheckingRole] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    checkUserRole();
  }, []);

  const checkUserRole = async () => {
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
        .select('role')
        .eq('id', user.id)
        .single();

      if (error) throw error;

      if (data?.role !== 'student') {
        Alert.alert(
          'Access Denied',
          'Only students can join classes. Teachers can create classes instead.',
          [{ text: 'OK', onPress: () => router.back() }]
        );
        return;
      }

      setUserRole(data.role);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to verify user role');
      router.back();
    } finally {
      setIsCheckingRole(false);
    }
  };

  const handleJoinClass = async () => {
    if (!classCode.trim()) {
      Alert.alert('Error', 'Please enter a class code');
      return;
    }

    setIsLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'You must be logged in to join a class');
        router.replace('/pages/auth/login');
        return;
      }

      // First, find the class by code
      const { data: classData, error: classError } = await supabase
        .from('classes')
        .select('id, name, teacher_name')
        .eq('class_code', classCode.trim().toUpperCase())
        .single();

      if (classError || !classData) {
        Alert.alert('Error', 'Class code not found. Please check the code and try again.');
        return;
      }

      // Check if already enrolled
      const { data: existingEnrollment } = await supabase
        .from('class_enrollments')
        .select('id')
        .eq('class_id', classData.id)
        .eq('student_id', user.id)
        .single();

      if (existingEnrollment) {
        Alert.alert('Already Enrolled', `You are already enrolled in ${classData.name}`);
        router.back();
        return;
      }

      // Enroll the student
      const { error: enrollError } = await supabase
        .from('class_enrollments')
        .insert([
          {
            class_id: classData.id,
            student_id: user.id,
          },
        ]);

      if (enrollError) throw enrollError;

      Alert.alert(
        'Success',
        `You have successfully joined ${classData.name} taught by ${classData.teacher_name}`,
        [{ text: 'OK', onPress: () => router.back() }]
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to join class');
    } finally {
      setIsLoading(false);
    }
  };

  if (isCheckingRole) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Loading..." />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <Text>Verifying permissions...</Text>
        </View>
      </View>
    );
  }

  if (userRole !== 'student') {
    return null; // Will redirect
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header elevated>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content
          title="Join Class"
          titleStyle={styles.appbarTitle}
        />
      </Appbar.Header>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          
          <Card style={styles.formCard} mode="elevated" elevation={2}>
            <Card.Content style={styles.formContent}>
              <Text variant="headlineSmall" style={styles.title}>
                Enter Class Code
              </Text>
              <Text variant="bodyMedium" style={styles.subtitle}>
                Ask your teacher for the class code to join their class
              </Text>

              <TextInput
                label="Class Code"
                value={classCode}
                onChangeText={(text) => setClassCode(text.toUpperCase())}
                mode="outlined"
                style={styles.input}
                placeholder="e.g., ABC123"
                maxLength={20}
                autoCapitalize="characters"
                autoFocus
              />
              <HelperText type="info" visible={true}>
                Enter the class code provided by your teacher
              </HelperText>
            </Card.Content>
          </Card>

          <View style={styles.buttonContainer}>
            <Button
              mode="contained"
              onPress={handleJoinClass}
              loading={isLoading}
              disabled={isLoading || !classCode.trim()}
              style={styles.joinButton}
              contentStyle={styles.buttonContent}>
              Join Class
            </Button>
            <Button
              mode="outlined"
              onPress={() => router.back()}
              disabled={isLoading}
              style={styles.cancelButton}
              contentStyle={styles.buttonContent}>
              Cancel
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  appbarTitle: {
    fontWeight: '600',
    fontSize: 20,
  },
  keyboardView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  formCard: {
    borderRadius: 20,
    marginBottom: 20,
  },
  formContent: {
    padding: 20,
    gap: 20,
  },
  title: {
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    opacity: 0.7,
    marginBottom: 24,
    textAlign: 'center',
  },
  input: {
    marginBottom: 8,
  },
  buttonContainer: {
    gap: 12,
    marginTop: 8,
  },
  joinButton: {
    borderRadius: 12,
  },
  cancelButton: {
    borderRadius: 12,
  },
  buttonContent: {
    paddingVertical: 8,
  },
});

