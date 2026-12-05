import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { Colors } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * 通用"未实现"占位页：
 *
 * 通过查询参数自定义文案：
 * - `title`：主标题，默认"板块建设中"
 * - `message`：副文本，默认引导文案
 *
 * 点击"返回首页"统一回到根路由。
 */
export default function NotImplementedScreen() {
  const { title, message } = useLocalSearchParams<{
    title?: string;
    message?: string;
  }>();

  const displayTitle = title || '板块建设中';
  const displayMessage =
    message ||
    '该功能模块正在建设中，敬请期待后续版本。';

  const goHome = () => {
    // 使用 replace 确保占位页不会残留在导航栈中
    router.replace('/');
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title="敬请期待" onExit={() => router.back()} />

      <View className="flex-1 items-center justify-center px-8">
        <View className="w-20 h-20 rounded-full items-center justify-center bg-surface border border-border-strong mb-6">
          <Ionicons
            name="construct-outline"
            size={36}
            color={Colors.textMuted}
          />
        </View>
        <Text
          className="text-text font-display-black text-center mb-3"
          style={{ fontSize: 22, letterSpacing: -0.3 }}
        >
          {displayTitle}
        </Text>
        <Text className="text-text-secondary text-sm text-center leading-6">
          {displayMessage}
        </Text>
      </View>

      <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        <PressableScale
          className="flex-row items-center justify-center gap-2 h-[56px] rounded-md bg-accent"
          onPress={goHome}
        >
          <Ionicons name="home" size={18} color={Colors.background} />
          <Text className="font-display text-lg text-background">返回首页</Text>
        </PressableScale>
      </View>
    </SafeAreaView>
  );
}
