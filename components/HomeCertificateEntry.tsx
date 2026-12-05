import { Colors } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

/**
 * 首页入口，与「当前进度」同一套分区标题和卡片。
 */
export default function HomeCertificateEntry() {
  const openScan = () => {
    Haptics.selectionAsync();
    router.push('/certificate-scan' as never);
  };

  return (
    <View className="px-5 mt-5">
      <Text className="text-text font-mono-bold text-sm tracking-[0.12em] mb-3">
        拍照扫描
      </Text>
      <Pressable
        onPress={openScan}
        className="flex-row items-center px-4 py-4 rounded-md border border-border bg-surface active:bg-surface-light"
        accessibilityRole="button"
        accessibilityLabel="拍照扫描"
      >
        <Ionicons name="camera-outline" size={20} color={Colors.accent} />
        <View className="flex-1 ml-3">
          <Text className="text-text text-md">拍照扫描</Text>
          <Text className="text-text-secondary text-sm mt-1">识别分析项目与检测结果</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </Pressable>
    </View>
  );
}
