import '@/global.css';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme as useNativewindColorScheme } from 'nativewind';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';
import 'react-native-reanimated';

// Use system fonts for better mobile typography
// iOS: SF Pro, Android: Roboto (default Material Design font)
const getSystemFont = () => {
  if (Platform.OS === 'ios') {
    return 'System'; // Uses SF Pro on iOS
  }
  return undefined; // Uses Roboto on Android (Material Design default)
};

const enhanceFonts = (fonts: typeof MD3LightTheme.fonts) =>
  Object.fromEntries(
    Object.entries(fonts).map(([variant, config]) => {
      const systemFont = getSystemFont();
      return [
        variant,
        {
          ...config,
          // Only override if system font is available, otherwise use Material Design defaults
          ...(systemFont ? { fontFamily: systemFont } : {}),
          // Ensure proper font weights
          fontWeight: config.fontWeight || '400',
        },
      ];
    })
  ) as typeof MD3LightTheme.fonts;

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const { colorScheme: nativewindColorScheme, setColorScheme } = useNativewindColorScheme();
  const [desiredColorScheme, setDesiredColorScheme] = useState<'light' | 'dark'>('light');
  const hasInitialized = useRef(false);
  
  // Initialize and maintain desired color scheme
  useEffect(() => {
    if (!hasInitialized.current) {
      // Force light mode on first render to avoid black screen
      setColorScheme('light');
      setDesiredColorScheme('light');
      hasInitialized.current = true;
    } else {
      // Always sync NativeWind with our desired color scheme
      if (nativewindColorScheme !== desiredColorScheme) {
        setColorScheme(desiredColorScheme);
      }
    }
  }, [desiredColorScheme, nativewindColorScheme, setColorScheme]);

  // Use our desired color scheme, not what NativeWind reports (which might be synced with system)
  const currentColorScheme = desiredColorScheme;

  const navigationTheme = currentColorScheme === 'dark' ? DarkTheme : DefaultTheme;
  const paperTheme = useMemo(() => {
    const baseTheme = currentColorScheme === 'dark' ? MD3DarkTheme : MD3LightTheme;
    return {
      ...baseTheme,
      fonts: enhanceFonts(baseTheme.fonts),
    };
  }, [currentColorScheme]);

  return (
    <PaperProvider theme={paperTheme}>
      <ThemeProvider value={navigationTheme}>
        <Stack>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="splash" options={{ headerShown: false }} />
          <Stack.Screen name="pages/auth/login" options={{ headerShown: false }} />
          <Stack.Screen name="pages/auth/register" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/dashboard" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/class-form" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/join-class" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/class-management" options={{ headerShown: false }} />
        <Stack.Screen
          name="pages/classes/student-class-management"
          options={{ headerShown: false }}
        />
          <Stack.Screen name="pages/classes/class-workspace" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/generate-quiz" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/view-quizzes" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/quiz-detail" options={{ headerShown: false }} />
          <Stack.Screen name="pages/classes/quiz-analysis" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    </PaperProvider>
  );
}
