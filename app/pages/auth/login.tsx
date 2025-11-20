import { supabase } from '@/lib/supabase/client';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { Button } from '@/components/nativewindui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/nativewindui/Card';
import { Input } from '@/components/nativewindui/Input';
import { Text } from '@/components/nativewindui/Text';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const hasEmailError = email.length > 0 && !email.includes('@');

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (hasEmailError) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password.trim(),
      });

      if (error) {
        Alert.alert('Sign in failed', error.message);
        return;
      }

      router.replace('/pages/classes/dashboard');
    } catch (error) {
      Alert.alert('Unexpected error', 'Unable to sign in. Please try again.');
      console.error('Supabase login error', error);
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
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Card className="self-center w-full max-w-[440px] shadow-lg">
            <CardHeader className="pb-4">
              <CardTitle>
                <Text variant="title1" className="text-center">
                  Welcome Back
                </Text>
              </CardTitle>
              <CardDescription>
                <Text variant="body" color="tertiary" className="text-center">
                  Sign in to your account to continue
                </Text>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <View className="space-y-4">
                <Input
                  label="Email Address"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  error={hasEmailError}
                  errorMessage={hasEmailError ? 'Please enter a valid email address' : undefined}
                  helperText={!hasEmailError && email.length === 0 ? 'Enter your registered email' : undefined}
                  placeholder="name@example.com"
                />

                <Input
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder="Enter your password"
                />
              </View>

              <Button
                variant="default"
                size="lg"
                onPress={handleLogin}
                loading={isLoading}
                disabled={isLoading}
                className="mt-6 w-full">
                {isLoading ? 'Signing in...' : 'Sign In'}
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
                  Don't have an account?
                </Text>
                <Button
                  variant="link"
                  onPress={() => router.push('/pages/auth/register')}
                  className="h-auto px-1 py-0">
                  <Text variant="body" className="text-primary font-semibold">
                    Sign Up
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

