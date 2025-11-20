import { supabase } from '@/lib/supabase/client';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/nativewindui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/nativewindui/Card';
import { Icon } from '@/components/nativewindui/Icon';
import { Input } from '@/components/nativewindui/Input';
import { Text } from '@/components/nativewindui/Text';
import { cn } from '@/lib/cn';

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'teacher' | 'student'>('student');
  const [isLoading, setIsLoading] = useState(false);

  const emailInvalid = email.length > 0 && !email.includes('@');
  const passwordMismatch = confirmPassword.length > 0 && confirmPassword !== password;
  const weakPassword = password.length > 0 && password.length < 6;

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password.trim() || !confirmPassword.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (emailInvalid) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    if (weakPassword) {
      Alert.alert('Error', 'Password must be at least 6 characters long');
      return;
    }

    if (passwordMismatch) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password: password.trim(),
        options: {
          data: {
            full_name: name.trim(),
            role: role,
          },
        },
      });

      if (error) {
        Alert.alert('Registration failed', error.message);
        return;
      }

      Alert.alert(
        'Verify your email',
        'We sent a confirmation link to your inbox. Confirm your email to finish setting up your account.'
      );
      router.replace('/pages/classes/dashboard');
    } catch (error) {
      Alert.alert('Unexpected error', 'Unable to sign up. Please try again.');
      console.error('Supabase signup error', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1">
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, paddingVertical: 24 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Card className="self-center w-full max-w-[440px] shadow-lg">
            <CardHeader className="pb-4">
              <CardTitle>
                <Text variant="title1" className="text-center">
                  Create Account
                </Text>
              </CardTitle>
              <CardDescription>
                <Text variant="body" color="tertiary" className="text-center">
                  Sign up to get started with your account
                </Text>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <View className="space-y-4">
                <Input
                  label="Full Name"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  placeholder="John Doe"
                />

                <Input
                  label="Email Address"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  error={emailInvalid}
                  errorMessage={emailInvalid ? 'Please enter a valid email address' : undefined}
                  helperText={!emailInvalid && email.length === 0 ? 'We will never share your email' : undefined}
                  placeholder="name@example.com"
                />

                <Input
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  error={weakPassword}
                  errorMessage={weakPassword ? 'Password must be at least 6 characters' : undefined}
                  helperText={!weakPassword && password.length === 0 ? 'Use at least 6 characters' : undefined}
                  placeholder="Create a strong password"
                />

                <Input
                  label="Confirm Password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  error={passwordMismatch}
                  errorMessage={passwordMismatch ? 'Passwords do not match' : undefined}
                  helperText={!passwordMismatch && confirmPassword.length === 0 ? 'Re-enter your password' : undefined}
                  placeholder="Confirm your password"
                />
              </View>

              <View className="mt-4 mb-2">
                <Text variant="subhead" className="mb-3 font-semibold">
                  Select Your Role
                </Text>
                <View className="flex-row gap-3 mb-2">
                  <Pressable
                    onPress={() => setRole('student')}
                    className={cn(
                      'flex-1 rounded-xl border-2 p-4 items-center justify-center transition-all',
                      role === 'student'
                        ? 'border-primary bg-primary/10 shadow-sm'
                        : 'border-border bg-card'
                    )}>
                    <View className="items-center gap-2">
                      <View
                        className={cn(
                          'w-10 h-10 rounded-full items-center justify-center mb-1',
                          role === 'student' ? 'bg-primary/20' : 'bg-muted'
                        )}>
                        <Icon
                          name="book"
                          size={20}
                          color={role === 'student' ? 'rgb(0, 123, 254)' : undefined}
                        />
                      </View>
                      <Text
                        variant="body"
                        className={cn(
                          role === 'student' ? 'text-primary font-semibold' : 'text-foreground'
                        )}>
                        Student
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => setRole('teacher')}
                    className={cn(
                      'flex-1 rounded-xl border-2 p-4 items-center justify-center transition-all',
                      role === 'teacher'
                        ? 'border-primary bg-primary/10 shadow-sm'
                        : 'border-border bg-card'
                    )}>
                    <View className="items-center gap-2">
                      <View
                        className={cn(
                          'w-10 h-10 rounded-full items-center justify-center mb-1',
                          role === 'teacher' ? 'bg-primary/20' : 'bg-muted'
                        )}>
                        <Icon
                          name="person.2"
                          size={20}
                          color={role === 'teacher' ? 'rgb(0, 123, 254)' : undefined}
                        />
                      </View>
                      <Text
                        variant="body"
                        className={cn(
                          role === 'teacher' ? 'text-primary font-semibold' : 'text-foreground'
                        )}>
                        Teacher
                      </Text>
                    </View>
                  </Pressable>
                </View>
                <Text variant="caption1" color="tertiary" className="mt-2 text-center">
                  {role === 'teacher'
                    ? 'Teachers can create and manage classes'
                    : 'Students can join classes using class codes'}
                </Text>
              </View>

              <Button
                variant="default"
                size="lg"
                onPress={handleRegister}
                loading={isLoading}
                disabled={isLoading}
                className="mt-6 w-full">
                {isLoading ? 'Creating account...' : 'Create Account'}
              </Button>

              <View className="relative my-6">
                <View className="absolute inset-0 flex-row items-center">
                  <View className="flex-1 h-px bg-border" />
                </View>
                <View className="relative flex-row justify-center">
                  <Text variant="caption1" color="tertiary" className="px-2 bg-card">
                    or
                  </Text>
                </View>
              </View>

              <View className="flex-row justify-center items-center gap-1">
                <Text variant="body" color="secondary">
                  Already have an account?
                </Text>
                <Button variant="link" onPress={() => router.back()} className="h-auto px-1 py-0">
                  <Text variant="body" className="text-primary font-semibold">
                    Sign In
                  </Text>
                </Button>
              </View>
            </CardContent>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}


