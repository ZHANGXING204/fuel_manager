import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { saveProcessSheetPdf } from '@/lib/export-process-sheet';
import { getHistoryById } from '@/lib/history';
import { getSavedPdf, type SavedPdf } from '@/lib/pdf-store';
import { buildProcessSheet, type ProcessSheetDocument, type SheetBlock } from '@/lib/process-sheet';
import { sessionRecordId } from '@/lib/session-archive';
import { loadSession } from '@/lib/storage';
import { Colors } from '@/lib/theme';
import type { Session } from '@/lib/types';
import { loadVesselInfo, type VesselInfo } from '@/lib/vessel';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const INK = '#1C2430';
const MUTED = '#526170';
const LINE = '#C5CED6';
const HEAD = '#EEF3F7';

export default function ProcessSheetScreen() {
  const { showDialog } = useDialog();
  const { historyId } = useLocalSearchParams<{ historyId?: string }>();
  const [sheet, setSheet] = useState<ProcessSheetDocument | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [vessel, setVessel] = useState<VesselInfo | null>(null);
  const [completedAt, setCompletedAt] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [savedRecord, setSavedRecord] = useState<SavedPdf | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = async () => {
        const vesselInfo = await loadVesselInfo();
        if (historyId) {
          const record = await getHistoryById(historyId);
          const loaded = record?.session ?? (record
            ? {
                formulaParams: record.formulaParams,
                createdAt: record.startedAt,
                updatedAt: record.completedAt,
                completed: true,
              }
            : null);
          if (!active) return;
          if (!loaded) {
            if (router.canGoBack()) router.back();
            else router.replace('/');
            return;
          }
          setSession(loaded);
          setVessel(vesselInfo);
          setCompletedAt(record?.completedAt);
          setSavedRecord(await getSavedPdf(sessionRecordId(loaded)));
          setSheet(buildProcessSheet({
            session: loaded,
            vessel: vesselInfo,
            completedAt: record?.completedAt,
          }));
          return;
        }

        const current = await loadSession();
        if (!active) return;
        if (!current) {
          if (router.canGoBack()) router.back();
          else router.replace('/');
          return;
        }
        setSession(current);
        setVessel(vesselInfo);
        setCompletedAt(undefined);
        setSavedRecord(await getSavedPdf(sessionRecordId(current)));
        setSheet(buildProcessSheet({ session: current, vessel: vesselInfo }));
      };
      load();
      return () => {
        active = false;
      };
    }, [historyId]),
  );

  const alreadySaved = savedRecord != null;
  const canSave = !!sheet && !saving && !alreadySaved;

  const handleSave = async () => {
    if (!session || !canSave) return;
    setSaving(true);
    try {
      const result = await saveProcessSheetPdf({ session, vessel, completedAt });
      setSavedRecord(await getSavedPdf(sessionRecordId(session)));
      Haptics.notificationAsync(
        result.uploadStatus === 'uploaded'
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      );
      showDialog({
        title: result.uploadStatus === 'uploaded' ? '已保存并上传' : '已保存，未上传',
        message: result.uploadStatus === 'uploaded'
          ? `PDF 已保存到本机${result.locationLabel}：${result.fileName}，并已上传。`
          : `PDF 已保存到本机${result.locationLabel}：${result.fileName}。当前网络不可用或服务器未连通，本次记录已标记为未上传，网络恢复后会自动上传。`,
      });
    } catch {
      showDialog({
        title: '保存失败',
        message: 'PDF 未能写入本机下载目录，请稍后重试。',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title="换油流程记录" onExit={() => router.back()} />
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pt-2 pb-8"
        showsVerticalScrollIndicator={false}
      >
        <Text className="text-text-secondary text-sm leading-5 px-1 mb-3">
          {savedRecord
            ? `这份记录已保存为「${savedRecord.fileName}」，不会再次生成。${savedRecord.uploadStatus === 'uploaded' ? '文件已上传。' : '文件尚未上传，网络恢复后会自动补传。'}`
            : '下面是即将保存的记录表。燃油信息暂不列入。每条记录只保存一次，保存后直接写入「下载/船舶换油记录」，并自动上传。'}
        </Text>
        {sheet ? <Paper sheet={sheet} /> : null}
      </ScrollView>
      <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        <PressableScale
          className={`flex-row items-center justify-center gap-2 h-[56px] rounded-sm ${
            canSave ? 'bg-accent' : 'bg-surface-light'
          }`}
          disabled={!canSave}
          onPress={handleSave}
        >
          <Ionicons
            name={alreadySaved ? 'checkmark-circle-outline' : 'save-outline'}
            size={20}
            color={canSave ? Colors.background : Colors.textMuted}
          />
          <Text className={`font-display text-lg ${canSave ? 'text-background' : 'text-text-muted'}`}>
            {saving
              ? '正在保存并上传'
              : savedRecord?.uploadStatus === 'uploaded'
                ? '已保存并上传'
                : savedRecord
                  ? '已保存，未上传'
                  : '保存并上传'}
          </Text>
        </PressableScale>
      </View>
    </SafeAreaView>
  );
}

function Paper({ sheet }: { sheet: ProcessSheetDocument }) {
  return (
    <View className="bg-white px-4 py-5">
      <Text style={{ color: INK, fontSize: 20, fontWeight: '700' }}>{sheet.title}</Text>
      <Text style={{ color: MUTED, fontSize: 12, marginTop: 6, lineHeight: 18 }}>
        状态 {sheet.status} · 开始于 {sheet.startedAt} · 导出时间 {sheet.exportedAt}
      </Text>
      {sheet.blocks.map((block) => (
        <BlockView key={block.title + (block.note ?? '')} block={block} />
      ))}
      <Text style={{ color: '#6B7785', fontSize: 11, marginTop: 16, lineHeight: 16 }}>
        本表只收录已填写的换油过程记录。燃油信息暂不列入。
      </Text>
    </View>
  );
}

function BlockView({ block }: { block: SheetBlock }) {
  return (
    <View style={{ marginTop: 16 }}>
      <Text style={{ color: INK, fontSize: 14, fontWeight: '700', paddingBottom: 4, borderBottomWidth: 1.5, borderBottomColor: INK }}>
        {block.title}
      </Text>
      {block.note ? (
        <Text style={{ color: MUTED, fontSize: 12, marginTop: 6, lineHeight: 18 }}>{block.note}</Text>
      ) : null}
      {block.fields?.map((field) => (
        <View key={field.label} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: LINE }}>
          <Text style={{ width: '38%', color: '#3D4C5C', fontSize: 12, paddingVertical: 7, paddingRight: 8 }}>
            {field.label}
          </Text>
          <Text style={{ flex: 1, color: INK, fontSize: 12, paddingVertical: 7 }}>{field.value}</Text>
        </View>
      ))}
      {block.table ? (
        <View style={{ marginTop: 8, borderWidth: 1, borderColor: LINE }}>
          <View style={{ flexDirection: 'row', backgroundColor: HEAD }}>
            {block.table.columns.map((column) => (
              <Text
                key={column}
                style={{ flex: 1, color: INK, fontSize: 11, fontWeight: '600', padding: 6 }}
              >
                {column}
              </Text>
            ))}
          </View>
          {block.table.rows.map((row, rowIndex) => (
            <View key={`${block.title}-${rowIndex}`} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: LINE }}>
              {row.map((cell, cellIndex) => (
                <Text
                  key={`${rowIndex}-${cellIndex}`}
                  style={{ flex: 1, color: cell === '未记录' ? '#8B97A3' : INK, fontSize: 11, padding: 6, lineHeight: 16 }}
                >
                  {cell}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
