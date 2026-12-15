import PageHeader from '@/components/PageHeader';
import { formatDateTimeShort } from '@/lib/data';
import {
  assessNodeRiskDisplay,
  getLatestInspection,
  isInspectionComplete,
  type CurrentRiskFactor,
  type RiskRank,
} from '@/lib/equipment-check';
import { getHistoryById } from '@/lib/history';
import { loadSession } from '@/lib/storage';
import { Colors } from '@/lib/theme';
import type { Session } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const RANK_CONTENT: Record<
  RiskRank,
  {
    label: string;
    description: string;
    color: string;
    foreground: string;
    secondary: string;
  }
> = {
  low: {
    label: '低风险',
    description: '系统运行稳定，无异常。',
    color: Colors.success,
    foreground: '#FFFFFF',
    secondary: 'rgba(255,255,255,0.78)',
  },
  medium: {
    label: '中风险',
    description: '出现轻微异常，需要加强监测。',
    color: Colors.warning,
    foreground: Colors.onAccent,
    secondary: 'rgba(255,255,255,0.78)',
  },
  high: {
    label: '高风险',
    description: '可能影响燃油供给、主机稳定运行或航行安全，需要按处置建议采取措施。',
    color: Colors.error,
    foreground: '#FFFFFF',
    secondary: 'rgba(255,255,255,0.78)',
  },
};

export default function RiskFactorsScreen() {
  const { historyId } = useLocalSearchParams<{ historyId?: string }>();
  const readOnly = !!historyId;
  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [selectedNodeIndex, setSelectedNodeIndex] = useState(-1);
  const nodeScrollRef = useRef<ScrollView>(null);

  useFocusEffect(
    useCallback(() => {
      const load = historyId
        ? getHistoryById(historyId).then((record) => record?.session ?? (record
            ? {
                formulaParams: record.formulaParams,
                createdAt: record.startedAt,
                updatedAt: record.completedAt,
                completed: true,
              }
            : null))
        : loadSession();
      load.then((current) => {
        setSession(current);
        setSelectedNodeIndex(
          historyId ? (current?.keyNodes?.names.length ?? 0) - 1 : -1,
        );
        setLoaded(true);
      });
    }, [historyId]),
  );

  useEffect(() => {
    const lastNodeIndex = (session?.keyNodes?.names.length ?? 0) - 1;
    if (!readOnly || !loaded || selectedNodeIndex !== lastNodeIndex) return;
    const frame = requestAnimationFrame(() => {
      nodeScrollRef.current?.scrollToEnd({ animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [loaded, readOnly, selectedNodeIndex, session]);

  if (!loaded) return null;

  const latest = session ? getLatestInspection(session) : null;
  const nodeNames = session?.keyNodes?.names ?? [];
  const selectedNodeName = readOnly
    ? nodeNames[selectedNodeIndex]
    : latest?.nodeName;
  const selectedInspection = selectedNodeName
    ? session?.inspections?.[selectedNodeName]
    : undefined;
  const selected = selectedInspection && selectedNodeName
    ? { nodeName: selectedNodeName, inspection: selectedInspection }
    : null;
  const ready = !!(
    selected
    && session
    && isInspectionComplete(
      selected.inspection,
      !!session.bdnPhotoUri,
      (session.keyNodes?.names ?? [])[0] === selected.nodeName,
    )
  );
  const assessment = ready && session && selected
    ? assessNodeRiskDisplay(session, selected.nodeName)
    : null;
  const factors = selected ? (assessment?.factors ?? []) : [];
  const rank = assessment?.rank ?? null;
  const rankContent = rank ? RANK_CONTENT[rank] : null;
  const recordedAt = selected
    ? session?.inspectionCompletedAt?.[selected.nodeName] ?? session?.updatedAt
    : null;
  const resolved = assessment?.resolved === true;
  const summary = resolved
    ? `该节点原风险已由后续节点「${assessment?.resolvedBy ?? ''}」确认解除。`
    : readOnly
      ? `该节点的检查结果记录了 ${factors.length} 项风险因素。`
      : `最近填写的检查结果记录了 ${factors.length} 项风险因素。`;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title={readOnly ? '历史风险评估' : '当前风险因素'} onExit={() => router.back()} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-10"
        showsVerticalScrollIndicator={false}
      >
        {readOnly && nodeNames.length > 0 ? (
          <View className="pt-4 pb-2">
            <Text className="text-text-secondary text-xs px-5 mb-2">查看检查节点</Text>
            <ScrollView
              ref={nodeScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="px-5 gap-2"
            >
              {nodeNames.map((nodeName, index) => {
                const active = index === selectedNodeIndex;
                const hasResult = !!session?.inspections?.[nodeName];
                return (
                  <Pressable
                    key={nodeName}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelectedNodeIndex(index);
                    }}
                    className={`px-3 py-2 rounded-sm border ${
                      active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
                    }`}
                  >
                    <View className="flex-row items-center gap-1.5">
                      <Text
                        className={`text-xs ${active ? 'text-accent font-semibold' : 'text-text-secondary'}`}
                      >
                        {nodeName}
                      </Text>
                      <Ionicons
                        name={hasResult ? 'checkmark-circle' : 'ellipse-outline'}
                        size={13}
                        color={hasResult ? Colors.success : Colors.textMuted}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
        {selected && rankContent ? (
          <>
            <View
              className="px-5 pt-5 pb-5 mt-2"
              style={{ backgroundColor: rankContent.color }}
            >
              <Text
                className="font-display-black text-2xl"
                style={{ color: rankContent.foreground }}
              >
                {resolved ? '已解除' : rankContent.label}
              </Text>
              {assessment ? (
                <Text className="text-sm mt-1" style={{ color: rankContent.secondary }}>
                  安全评价：{assessment.safetyLevel} · 风险{assessment.closed}
                </Text>
              ) : null}
              <Text
                className="text-sm leading-6 mt-2"
                style={{ color: rankContent.secondary }}
              >
                {resolved ? '该节点原风险已由后续节点确认解除。' : rankContent.description}
              </Text>
              <Text
                className="text-sm leading-6"
                style={{ color: rankContent.secondary }}
              >
                {summary}
              </Text>

              <View
                className="mt-5 pt-4"
                style={{ borderTopWidth: 1, borderTopColor: rankContent.secondary }}
              >
                <View className="flex-row items-center">
                  <Text
                    className="font-display text-md flex-1"
                    style={{ color: rankContent.foreground }}
                  >
                    {selected?.nodeName}
                  </Text>
                </View>
                {recordedAt ? (
                  <Text
                    className="font-body text-xs mt-1.5"
                    style={{ color: rankContent.secondary }}
                  >
                    最近更新 {formatDateTimeShort(recordedAt)}
                  </Text>
                ) : null}
              </View>
            </View>

            <View className="flex-row items-end justify-between px-5 pt-3 pb-3">
              <Text className="text-text font-mono-bold text-sm tracking-widest">
                当前风险因素
              </Text>
              <Text className="text-text-muted text-xs">共 {factors.length} 项</Text>
            </View>

            {factors.length > 0 ? (
              <View className="border-y border-border-strong px-5">
                {factors.map((factor, index) => (
                  <RiskFactorRow
                    key={String(factor.key)}
                    factor={factor}
                    divided={index > 0}
                  />
                ))}
              </View>
            ) : (
              <View className="border-t border-border-strong px-5 py-10 items-center">
                <Ionicons name="checkmark-circle-outline" size={64} color={Colors.success} />
                <Text className="text-text font-display text-lg mt-4">未发现风险因素</Text>
                <Text className="text-text-muted text-sm text-center mt-2 leading-5">
                  {resolved
                    ? '该节点原风险已在后续节点确认解除。'
                    : '最近填写节点的各项检查结果均未触发异常条件。'}
                </Text>
              </View>
            )}
          </>
        ) : (
          <View className="px-5 pt-5">
            <Text className="text-text-muted font-display-black text-3xl">
              {selected ? '风险等级待生成' : readOnly ? '该节点暂无风险结果' : '暂无风险结果'}
            </Text>
            <Text className="text-text-secondary text-sm mt-3 leading-6">
              {selected
                ? '完成本节点检查后，系统给出风险等级。'
                : readOnly
                  ? '该节点尚未保存设备检查记录。'
                  : '完成任一关键节点的检查填写后，当前风险因素将在此更新'}
            </Text>
            <View className="border-t border-border-strong mt-6" />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function RiskFactorRow({
  factor,
  divided,
}: {
  factor: CurrentRiskFactor;
  divided: boolean;
}) {
  return (
    <View className={`flex-row py-4 ${divided ? 'border-t border-hairline' : ''}`}>
      <View className="w-3 pt-1.5 mr-2">
        <View className="w-2 h-2 rounded-full bg-text-muted" />
      </View>
      <View className="flex-1">
        <Text className="text-text-secondary font-mono-bold text-[12px] tracking-widest">
          {factor.equipment}
        </Text>
        <Text className="text-text font-display text-md mt-1.5">{factor.title}</Text>
        <Text className="text-text-secondary text-sm mt-1 leading-5">{factor.detail}</Text>
        {factor.advice ? (
          <Text className="text-text-secondary text-sm mt-1 leading-5">{factor.advice}</Text>
        ) : null}
      </View>
    </View>
  );
}
