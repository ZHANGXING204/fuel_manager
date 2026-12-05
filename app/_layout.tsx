import { AppBlurTargetProvider } from '@/components/AppBlurTargetProvider';
import { DialogProvider } from '@/components/DialogProvider';
import PendingUploadSync from '@/components/PendingUploadSync';
import { Colors, Fonts } from '@/lib/theme';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Text, TextInput, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../global.css';

SplashScreen.preventAutoHideAsync().catch(() => {});

// 给 Text / TextInput 默认字体钩子，避免每个调用点重复 fontFamily。
// 仅在加载完成后注入一次；className 上指定的 font-* 仍会覆盖此默认。
function applyDefaultFonts() {
  const TextAny = Text as unknown as {
    defaultProps?: { style?: unknown };
  };
  const InputAny = TextInput as unknown as {
    defaultProps?: {
      style?: unknown;
      selectionColor?: string;
      cursorColor?: string;
    };
  };
  TextAny.defaultProps = TextAny.defaultProps || {};
  InputAny.defaultProps = {
    ...InputAny.defaultProps,
    selectionColor: Colors.accent,
    cursorColor: Colors.accent,
  };
  TextAny.defaultProps.style = [{ fontFamily: Fonts.body }, TextAny.defaultProps.style];
  InputAny.defaultProps.style = [{ fontFamily: Fonts.body }, InputAny.defaultProps.style];
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_700Bold,
  });

  useEffect(() => {
    if (loaded) {
      applyDefaultFonts();
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <AppBlurTargetProvider>
          <View className="flex-1 bg-background">
            <DialogProvider>
              <PendingUploadSync />
              <StatusBar style="light" />
              <Stack
                screenOptions={{
                  headerStyle: { backgroundColor: Colors.background },
                  headerShadowVisible: false,
                  headerTintColor: Colors.text,
                  headerTitleStyle: {
                    fontFamily: Fonts.display,
                    fontSize: 16,
                  },
                  contentStyle: { backgroundColor: Colors.background },
                }}
              >
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              </Stack>
            </DialogProvider>
          </View>
        </AppBlurTargetProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
