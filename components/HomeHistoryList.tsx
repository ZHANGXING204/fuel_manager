import { formatDateTimeShort, formatTime } from '@/lib/data';
import type { HistoryRecord } from '@/lib/history';
import type { UploadStatus } from '@/lib/pdf-store';
import { Colors } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

export default function HomeHistoryList({
  records,
  uploadStatus,
}: {
  records: HistoryRecord[];
  uploadStatus: Record<string, UploadStatus | undefined>;
}) {
  return (
    <View className="pt-8">
      <View className="flex-row items-end justify-between px-5 pb-3">
        <Text className="text-text font-mono-bold text-sm tracking-widest">历史记录</Text>
        <Text className="text-text-muted text-xs">共 {records.length} 条</Text>
      </View>

      {records.length === 0 ? (
        <View className="py-9 items-center">
          <Ionicons name="archive-outline" size={34} color={Colors.textMuted} />
          <Text className="text-text-muted text-sm mt-3">暂无已归档流程</Text>
        </View>
      ) : (
        <View className="mx-5 rounded-md border border-border bg-surface overflow-hidden">
          {records.map((record, index) => (
            <Pressable
              key={record.id}
              onPress={() => {
                Haptics.selectionAsync();
                router.push({
                  pathname: '/flow-detail',
                  params: { historyId: record.id },
                });
              }}
              className={`flex-row items-center px-4 py-4 ${
                index > 0 ? 'border-t border-hairline' : ''
              }`}
            >
              <View className="w-9 h-9 items-center justify-center mr-3">
                <Ionicons name="checkmark-circle" size={21} color={Colors.success} />
              </View>
              <View className="flex-1">
                <Text className="text-text font-display text-md">
                  {formatDateTimeShort(record.startedAt)}
                </Text>
                <Text className="text-text-muted text-xs mt-1">
                  结束于 {formatDateTimeShort(record.completedAt)}
                  {uploadStatus[record.id] === 'pending' ? ' · 未上传' : ''}
                  {uploadStatus[record.id] === 'uploaded' ? ' · 已上传' : ''}
                </Text>
              </View>
              <Text className="text-text-secondary text-xs ml-3">
                {formatTime(record.durationMs / 3600000)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
