import { supabase } from '@/lib/supabase/client';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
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

const CLASS_COLORS = [
  { label: 'Blue', value: '#4285F4' },
  { label: 'Green', value: '#34A853' },
  { label: 'Red', value: '#EA4335' },
  { label: 'Yellow', value: '#FBBC04' },
  { label: 'Purple', value: '#9C27B0' },
  { label: 'Orange', value: '#FF5722' },
  { label: 'Teal', value: '#00BCD4' },
  { label: 'Pink', value: '#E91E63' },
];

export default function ClassFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const isEditMode = !!params.id;
  const theme = useTheme();

  const [className, setClassName] = useState('');
  const [section, setSection] = useState('');
  const [subject, setSubject] = useState('');
  const [room, setRoom] = useState('');
  const [classCode, setClassCode] = useState('');
  const [selectedColor, setSelectedColor] = useState('#4285F4');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(isEditMode);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [isCheckingRole, setIsCheckingRole] = useState(true);
  const [teacherName, setTeacherName] = useState(''); // Auto-populated from profile

  // Check user role on mount
  useEffect(() => {
    checkUserRole();
  }, []);

  // Generate class code if creating new class
  useEffect(() => {
    if (!isEditMode && !classCode && userRole === 'teacher') {
      generateClassCode();
    }
  }, [userRole]);

  // Load class data if editing
  useEffect(() => {
    if (isEditMode && params.id && userRole === 'teacher') {
      loadClassData(params.id);
    }
  }, [isEditMode, params.id, userRole]);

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
        .select('role, full_name')
        .eq('id', user.id)
        .single();

      if (error) throw error;

      if (data?.role !== 'teacher') {
        Alert.alert(
          'Access Denied',
          'Only teachers can create or edit classes. Students can join classes using class codes.',
          [{ text: 'OK', onPress: () => router.back() }]
        );
        return;
      }

      setUserRole(data.role);
      // Auto-populate teacher name from profile
      if (data.full_name) {
        setTeacherName(data.full_name);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to verify user role');
      router.back();
    } finally {
      setIsCheckingRole(false);
    }
  };

  const generateClassCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setClassCode(code);
  };

  const loadClassData = async (classId: string) => {
    try {
      setIsLoadingData(true);
      const { data, error } = await supabase
        .from('classes')
        .select('*')
        .eq('id', classId)
        .single();

      if (error) throw error;

      if (data) {
        setClassName(data.name || '');
        // Teacher name is loaded from profile, not from class data
        setSection(data.section || '');
        setSubject(data.subject || '');
        setRoom(data.room || '');
        setClassCode(data.class_code || '');
        setSelectedColor(data.color || '#4285F4');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to load class data');
      router.back();
    } finally {
      setIsLoadingData(false);
    }
  };

  const validateForm = () => {
    if (!className.trim()) {
      Alert.alert('Validation Error', 'Class name is required');
      return false;
    }
    if (!teacherName.trim()) {
      Alert.alert('Validation Error', 'Teacher name not found. Please update your profile.');
      return false;
    }
    if (!classCode.trim()) {
      Alert.alert('Validation Error', 'Class code is required');
      return false;
    }
    if (classCode.length < 4) {
      Alert.alert('Validation Error', 'Class code must be at least 4 characters');
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    // Double-check user role before saving
    if (userRole !== 'teacher') {
      Alert.alert('Access Denied', 'Only teachers can create or edit classes');
      router.back();
      return;
    }

    setIsLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'You must be logged in to create a class');
        router.replace('/pages/auth/login');
        return;
      }

      // Verify role again from database
      const { data: profileData } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (profileData?.role !== 'teacher') {
        Alert.alert('Access Denied', 'Only teachers can create or edit classes');
        router.back();
        return;
      }

      const classData = {
        name: className.trim(),
        teacher_name: teacherName.trim(),
        section: section.trim() || null,
        subject: subject.trim() || null,
        room: room.trim() || null,
        class_code: classCode.trim().toUpperCase(),
        color: selectedColor,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };

      if (isEditMode && params.id) {
        // Update existing class
        const { error } = await supabase
          .from('classes')
          .update(classData)
          .eq('id', params.id)
          .eq('created_by', user.id); // Ensure user owns the class

        if (error) throw error;
        Alert.alert('Success', 'Class updated successfully', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } else {
        // Create new class
        const { error } = await supabase.from('classes').insert([classData]);

        if (error) throw error;
        Alert.alert('Success', 'Class created successfully', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to save class');
    } finally {
      setIsLoading(false);
    }
  };

  if (isCheckingRole || isLoadingData) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Appbar.Header>
          <Appbar.BackAction onPress={() => router.back()} />
          <Appbar.Content title="Loading..." />
        </Appbar.Header>
        <View style={styles.loadingContainer}>
          <Text>{isCheckingRole ? 'Verifying permissions...' : 'Loading class data...'}</Text>
        </View>
      </View>
    );
  }

  if (userRole !== 'teacher') {
    return null; // Will redirect
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header elevated>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content
          title={isEditMode ? 'Edit Class' : 'Create Class'}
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
              {/* Class Name */}
              <TextInput
                label="Class Name *"
                value={className}
                onChangeText={setClassName}
                mode="outlined"
                style={styles.input}
                placeholder="e.g., Mathematics 101"
                autoCapitalize="words"
              />

              {/* Section */}
              <TextInput
                label="Section"
                value={section}
                onChangeText={setSection}
                mode="outlined"
                style={styles.input}
                placeholder="e.g., A, B, Morning, Afternoon"
                autoCapitalize="words"
              />

              {/* Subject */}
              <TextInput
                label="Subject"
                value={subject}
                onChangeText={setSubject}
                mode="outlined"
                style={styles.input}
                placeholder="e.g., Mathematics, English, Science"
                autoCapitalize="words"
              />

              {/* Room */}
              <TextInput
                label="Room"
                value={room}
                onChangeText={setRoom}
                mode="outlined"
                style={styles.input}
                placeholder="e.g., Room 101, Lab 3, Online"
                autoCapitalize="words"
              />

              {/* Class Code */}
              <View style={styles.input}>
                <TextInput
                  label="Class Code *"
                  value={classCode}
                  onChangeText={(text) => setClassCode(text.toUpperCase())}
                  mode="outlined"
                  placeholder="e.g., ABC123"
                  maxLength={10}
                  autoCapitalize="characters"
                  right={
                    !isEditMode ? (
                      <TextInput.Icon
                        icon="refresh"
                        onPress={generateClassCode}
                        forceTextInputFocus={false}
                      />
                    ) : undefined
                  }
                />
                <HelperText type="info" visible={true}>
                  {isEditMode
                    ? 'Class code cannot be changed after creation'
                    : 'Click refresh to generate a new code'}
                </HelperText>
              </View>

              {/* Color Selection */}
              <View style={styles.input}>
                <Text variant="labelLarge" style={styles.label}>
                  Class Color *
                </Text>
                <View style={styles.colorContainer}>
                  {CLASS_COLORS.map((color) => (
                    <TouchableOpacity
                      key={color.value}
                      activeOpacity={0.8}
                      onPress={() => setSelectedColor(color.value)}
                      style={[
                        styles.colorOption,
                        {
                          backgroundColor: color.value,
                          borderWidth: selectedColor === color.value ? 3 : 1,
                          borderColor:
                            selectedColor === color.value
                              ? theme.colors.primary
                              : 'rgba(0, 0, 0, 0.2)',
                        },
                      ]}>
                      {selectedColor === color.value && (
                        <View style={styles.colorCheckmark}>
                          <Text style={styles.checkmarkText}>✓</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </Card.Content>
          </Card>

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <Button
              mode="contained"
              onPress={handleSave}
              loading={isLoading}
              disabled={isLoading}
              style={styles.saveButton}
              contentStyle={styles.buttonContent}>
              {isEditMode ? 'Update Class' : 'Create Class'}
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
  input: {
    marginBottom: 8,
  },
  label: {
    marginBottom: 12,
    fontWeight: '600',
  },
  colorContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
  },
  colorOption: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
  },
  colorCheckmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkmarkText: {
    color: '#000',
    fontWeight: 'bold',
    fontSize: 16,
  },
  buttonContainer: {
    gap: 12,
    marginTop: 8,
  },
  saveButton: {
    borderRadius: 12,
  },
  cancelButton: {
    borderRadius: 12,
  },
  buttonContent: {
    paddingVertical: 8,
  },
});

