import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { localizeCertificateImage } from '@/lib/certificate-image';
import { scanQualityCertificate, type CertificateField } from '@/lib/certificate-scan';
import { Colors } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * 拍摄或选入合格证，调用扫描接口，展示返回的字段。
 */
export default function CertificateScanScreen() {
  const { showDialog } = useDialog();
  const [scanning, setScanning] = useState(false);
  const [fields, setFields] = useState<CertificateField[] | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const recognize = async (uri: string) => {
    setScanning(true);
    setFields(null);
    try {
      const localUri = await localizeCertificateImage(uri);
      setPreviewUri(localUri);
      const response = await scanQualityCertificate(localUri);
      setFields(response.fields);
      if (response.fields.length === 0) {
        showDialog({
          title: '没有识别到检测项',
          message: '请让整张表格铺平，四角进入画面，避开反光和遮挡后重新拍摄。',
        });
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '识别未能完成，请稍后重试。';
      showDialog({ title: '识别失败', message });
    } finally {
      setScanning(false);
    }
  };

  const takePhoto = async () => {
    if (scanning) return;
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      showDialog({ title: '权限不足', message: '请允许应用使用相机以拍摄合格证' });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 1, allowsEditing: false });
    if (result.canceled || !result.assets?.[0]) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await recognize(result.assets[0].uri);
  };

  const pickPhoto = async () => {
    if (scanning) return;
    // Android 使用系统选图器，不需要存储权限。先申请权限会在 Android 13 及以上被拒绝，相册因此打不开。
    if (Platform.OS !== 'android') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        showDialog({ title: '权限不足', message: '请允许应用访问照片以选择合格证' });
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await recognize(result.assets[0].uri);
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title="拍照扫描" onExit={() => router.back()} />
      <ScrollView className="flex-1" contentContainerClassName="px-5 pb-10">
        <Text className="text-text-secondary text-sm leading-5 mb-4">
          拍摄合格证，或从相册选择已有照片。识别完成后只返回分析项目和检测结果。
        </Text>

        <View className="flex-row gap-3">
          <PressableScale
            className="flex-1 flex-row items-center justify-center gap-2 h-[52px] rounded-sm bg-accent"
            onPress={takePhoto}
            disabled={scanning}
          >
            <Ionicons name="camera" size={18} color={Colors.background} />
            <Text className="text-background font-display text-md">拍摄</Text>
          </PressableScale>
          <PressableScale
            className="flex-1 flex-row items-center justify-center gap-2 h-[52px] rounded-sm border border-border-strong bg-input-bg"
            onPress={pickPhoto}
            disabled={scanning}
          >
            <Ionicons name="image-outline" size={18} color={Colors.text} />
            <Text className="text-text text-md">相册</Text>
          </PressableScale>
        </View>

        {previewUri && (
          <Image
            source={{ uri: previewUri }}
            style={{ width: '100%', height: 180, marginTop: 16, borderRadius: 8 }}
            contentFit="contain"
            accessibilityLabel="当前识别的合格证照片"
          />
        )}

        {scanning && (
          <View className="flex-row items-center mt-6">
            <ActivityIndicator color={Colors.accent} />
            <Text className="text-text-secondary text-sm ml-3">正在识别表格…</Text>
          </View>
        )}

        {fields && fields.length > 0 && (
          <View className="mt-6">
            <Text className="text-text font-mono-bold text-sm tracking-widest mb-2">
              检测结果 · {fields.length} 项
            </Text>
            <View className="border-t border-hairline">
              {fields.map((field) => (
                <View
                  key={`${field.name}-${field.value}`}
                  className="flex-row items-start py-3 border-b border-hairline"
                >
                  <Text className="flex-1 text-text text-sm leading-5 pr-3">{field.name}</Text>
                  <Text className="text-accent font-mono text-sm">{field.value}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
