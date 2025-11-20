import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

export default function SplashScreenComponent() {
  const [fadeAnim] = useState(new Animated.Value(0));
  const [scaleAnim] = useState(new Animated.Value(0.85));
  const [pulseAnim] = useState(new Animated.Value(0));
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const borderColor = colorScheme === 'dark' ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.08)';

  useEffect(() => {
    // Animate splash screen
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 900,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 45,
        friction: 6,
        useNativeDriver: true,
      }),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1600,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    // Hide native splash screen after animation
    const timer = setTimeout(async () => {
      await SplashScreen.hideAsync();
    }, 500);

    // Navigate to login after splash duration
    const navigationTimer = setTimeout(() => {
      router.replace('/pages/auth/login');
    }, 2500); // Show splash for 2.5 seconds

    return () => {
      clearTimeout(timer);
      clearTimeout(navigationTimer);
    };
  }, []);

  return (
    <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}>
        <Animated.View
          style={[
            styles.pulse,
            {
              borderColor: colorScheme === 'dark' ? borderColor : colors.tint,
              opacity: pulseAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.15, 0.4],
              }),
              transform: [
                {
                  scale: pulseAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.2],
                  }),
                },
              ],
            },
          ]}
        />
        <View style={[styles.logoContainer, { backgroundColor: colors.tint }]}>
          <ThemedText
            type="title"
            style={[styles.logoText, { color: colorScheme === 'dark' ? colors.text : '#fff' }]}>
            CJ
          </ThemedText>
          <ThemedText style={[styles.logoSubtext, { color: colorScheme === 'dark' ? colors.text : '#f4f4f4' }]}>
            Classroom
          </ThemedText>
        </View>
        <ThemedText type="title" style={styles.appName}>
          The Classroom App
        </ThemedText>
        <ThemedText style={styles.tagline}>
          Inspire learning, manage classes, and celebrate progress together.
        </ThemedText>
        <View style={styles.featureRow}>
          {['Plan lessons', 'Track mastery', 'Foster collaboration'].map(feature => (
            <View key={feature} style={[styles.featurePill, { borderColor }]}>
              <ThemedText style={styles.featureText}>{feature}</ThemedText>
            </View>
          ))}
        </View>
      </Animated.View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  pulse: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 2,
  },
  logoContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
  logoText: {
    fontSize: 48,
    fontWeight: 'bold',
  },
  logoSubtext: {
    fontSize: 14,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  appName: {
    marginTop: 8,
    marginBottom: 8,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 16,
    opacity: 0.7,
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 22,
  },
  featureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 24,
  },
  featurePill: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    marginHorizontal: 6,
    marginVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  featureText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

