import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import {
  canAccessNode,
  canAccessSetupStage,
  dateAfterHours,
  elapsedHours,
  getNodeCompletedAt,
  getSetupStageBlockMessage,
  isNodeComplete,
  isSetupStageComplete,
  type SetupStage,
} from '@/lib/changeover-progress';
import { formatDateTimeShort, formatTime } from '@/lib/data';
import {
  assessNodeRisk,
  getLatestInspection,
  isInspectionComplete,
  RISK_RANK_LABEL,
} from '@/lib/equipment-check';
import { clearSession, loadSession } from '@/lib/storage';
import { getHistoryById } from '@/lib/history';
import { clearPhotoCache } from '@/lib/photos';
import { saveProcessSheetPdf } from '@/lib/export-process-sheet';
import { archiveSession, canArchiveSession, shouldAutoArchive } from '@/lib/session-archive';
import { parseOffsetHours, shiftIso } from '@/lib/ship-time';
import { loadVesselInfo } from '@/lib/vessel';
import { Colors } from '@/lib/theme';
import type { Session } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const SETUP_ITEMS: {
  key: SetupStage;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: '/time-calc' | '/key-nodes' | '/fuel-system';
}[] = [
  {
    key: 'formula',
    label: '换油时间设置',
    icon: 'timer-outline',
    route: '/time-calc',
  },
  {
    key: 'keyNodes',
    label: '关键节点设置',
    icon: 'git-branch-outline',
    route: '/key-nodes',
  },
  {
    key: 'fuelSystem',
    label: '燃油系统类型设置',
    icon: 'options-outline',
    route: '/fuel-system',
  },
];

export default function FlowDetailScreen() {
  const { showDialog } = useDialog();
  const { historyId } = useLocalSearchParams<{ historyId?: string }>();
  const readOnly = !!historyId;
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(0);
  const [shipOffsetHours, setShipOffsetHours] = useState(0);
  const [archivedDurationMs, setArchivedDurationMs] = useState<number | null>(null);
  const autoArchiving = useRef(false);

  useFocusEffect(
    useCallback(() => {
      const load = async () => {
        let loaded: Session | null;
        let displayNow = Date.now();
        let durationMs: number | null = null;
        if (historyId) {
          const record = await getHistoryById(historyId);
          loaded = record?.session ?? (record
            ? {
                formulaParams: record.formulaParams,
                createdAt: record.startedAt,
                updatedAt: record.completedAt,
                completed: true,
              }
            : null);
          if (record) {
            displayNow = new Date(record.completedAt).getTime();
            durationMs = record.durationMs;
          }
        } else {
          loaded = await loadSession();
        }
        if (!loaded) {
          router.replace('/');
          return;
        }
        const vessel = await loadVesselInfo();
        setShipOffsetHours(parseOffsetHours(vessel?.shipTimeOffsetHours));
        setSession(loaded);
        setArchivedDurationMs(durationMs);
        setNow(displayNow);
      };
      load();
    }, [historyId]),
  );

  useEffect(() => {
    const timer = setInterval(() => {
      if (!readOnly) setNow(Date.now());
    }, 60000);
    return () => clearInterval(timer);
  }, [readOnly]);

  useEffect(() => {
    if (readOnly || !session || autoArchiving.current || !shouldAutoArchive(session, now)) return;
    autoArchiving.current = true;
    archiveSession(session)
      .then(() => router.replace('/'))
      .catch(() => {
        autoArchiving.current = false;
      });
  }, [now, readOnly, session]);

  if (!session) return null;

  const openSetup = (stage: (typeof SETUP_ITEMS)[number]) => {
    if (!readOnly && !canAccessSetupStage(session, stage.key)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showDialog({
        title: '暂时无法进入',
        message: getSetupStageBlockMessage(stage.key),
      });
      return;
    }
    Haptics.selectionAsync();
    router.push({
      pathname: stage.route,
      params: readOnly ? { historyId } : { edit: '1' },
    });
  };

  const openNode = (nodeIndex: number) => {
    if (!readOnly && !canAccessNode(session, nodeIndex)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      const previousName = session.keyNodes?.names[nodeIndex - 1];
      showDialog({
        title: '请按顺序填写',
        message: previousName
          ? `请先完成“${previousName}”节点的检查填写。`
          : '请先完成燃油系统类型设置。',
      });
      return;
    }
    Haptics.selectionAsync();
    router.push({
      pathname: '/steps',
      params: { nodeIndex: String(nodeIndex), ...(historyId ? { historyId } : {}) },
    });
  };

  const confirmCancelFlow = () => {
    showDialog({
      title: '取消当前流程？',
      message: '取消后当前流程填写进度将被删除，且无法恢复。',
      buttons: [
        { text: '继续流程', style: 'cancel' },
        {
          text: '确认取消',
          style: 'destructive',
          onPress: async () => {
            await clearSession();
            await clearPhotoCache();
            router.replace('/');
          },
        },
      ],
    });
  };

  const confirmFinishFlow = () => {
    if (!canArchiveSession(session)) return;
    showDialog({
      title: '结束并上传？',
      message: '全部节点已填写。结束后会保存记录表并上传，这条流程进入首页历史记录，且不能再修改。',
      buttons: [
        { text: '取消', style: 'cancel' },
        {
          text: '结束并上传',
          onPress: async () => {
            try {
              const vessel = await loadVesselInfo();
              await saveProcessSheetPdf({ session, vessel });
              await archiveSession(session);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              router.replace('/');
            } catch {
              showDialog({
                title: '结束失败',
                message: '记录未能保存或归档，当前流程仍保留，请稍后重试。',
              });
            }
          },
        },
      ],
    });
  };

  const openMenu = () => {
    Haptics.selectionAsync();
    showDialog({
      title: '流程菜单',
      message: '全部关键节点提交后，才能结束流程并上传。中途保存不会进入历史记录。',
      items: [
        {
          text: '结束并上传',
          icon: 'archive-outline',
          disabled: !canArchiveSession(session),
          onPress: confirmFinishFlow,
        },
        {
          text: '取消当前流程',
          icon: 'close-circle-outline',
          style: 'destructive',
          onPress: confirmCancelFlow,
        },
      ],
    });
  };

  const expectedAt = dateAfterHours(session.createdAt, session.formulaParams.T);
  const nodeNames = session.keyNodes?.names ?? [];
  const nodeTimes = session.keyNodes?.times ?? [];
  const nextNodeIndex = nodeNames.findIndex((_, index) => !isNodeComplete(session, index));
  const nextNodeName = nextNodeIndex >= 0 ? nodeNames[nextNodeIndex] : '';
  const nextNodeAt = nextNodeIndex >= 0
    ? dateAfterHours(session.createdAt, nodeTimes[nextNodeIndex] ?? 0)
    : null;
  const nextRemainHours = nextNodeAt ? (nextNodeAt.getTime() - now) / 3600000 : null;
  const shipClock = formatDateTimeShort(shiftIso(new Date(now).toISOString(), shipOffsetHours));
  const latestInspection = getLatestInspection(session);
  const latestAssessment = latestInspection
    && isInspectionComplete(
      latestInspection.inspection,
      !!session.bdnPhotoUri,
      (session.keyNodes?.names ?? [])[0] === latestInspection.nodeName,
    )
    ? assessNodeRisk(session, latestInspection.nodeName)
    : null;
  const currentRisk = latestAssessment?.rank ?? null;
  const currentRiskFactors = latestAssessment?.factors ?? [];
  const riskColor = currentRisk
    ? { low: Colors.success, medium: Colors.warning, high: Colors.error }[currentRisk]
    : Colors.textMuted;
  const riskLabel = currentRisk ? RISK_RANK_LABEL[currentRisk] : '待评估';

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader
        title={readOnly ? '历史换油记录' : '换油流程详情'}
        onExit={() => router.back()}
        onMenu={readOnly ? undefined : openMenu}
      />

      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-10"
        showsVerticalScrollIndicator={false}
      >
        <View className="px-5 pt-4 pb-3">
          <Text className="text-text font-display-black text-2xl">
            {readOnly ? '历史流程记录' : '换油流程监控'}
          </Text>
        </View>

        <View className="border-y border-border-strong bg-surface">
          <View className="flex-row">
            <View className="flex-1 px-5 py-4 border-r border-hairline">
              <Text className="text-text-muted text-xs">换油开始时间</Text>
              <Text className="text-text font-display text-md mt-2 leading-6">
                {formatDateTimeShort(session.createdAt)}
              </Text>
            </View>
            <View className="flex-1 px-5 py-4">
              <Text className="text-text-muted text-xs">预计换油时间</Text>
              <Text className="text-text font-display text-md mt-2 leading-6">
                预计 {formatTime(session.formulaParams.T)}
              </Text>
              <Text className="text-text-secondary font-display text-sm mt-1 leading-5">
                {formatDateTimeShort(shiftIso(expectedAt.toISOString(), shipOffsetHours))}
              </Text>
              <Text className="text-text-muted text-xs mt-2 leading-5">
                船时 {shipClock}
                {nextRemainHours == null
                  ? ''
                  : nextRemainHours >= 0
                    ? ` · 距${nextNodeName}还有 ${formatTime(nextRemainHours)}`
                    : ` · ${nextNodeName}已超过计划 ${formatTime(-nextRemainHours)}`}
              </Text>
            </View>
          </View>
          <View className="flex-row items-center justify-between min-h-[64px] px-5 py-3 border-t border-hairline bg-surface-light/60">
             <Text className="text-text-secondary text-sm">
               {readOnly ? '换油时长' : '当前已进行时长'}
             </Text>
             <Text className="text-accent font-display-black text-2xl leading-8">
               {readOnly && archivedDurationMs !== null
                 ? formatTime(archivedDurationMs / 3600000)
                 : <>
                     {elapsedHours(session.createdAt, now)}
                     <Text className="text-text-secondary font-display text-sm"> 小时</Text>
                   </>}
             </Text>
          </View>
        </View>

        <SectionTitle icon="document-text-outline" title="流程记录" />
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push({
              pathname: '/process-sheet',
              params: historyId ? { historyId } : undefined,
            });
          }}
          className="flex-row items-center min-h-[76px] px-5 border-y border-border-strong bg-surface"
        >
          <View className="w-9 h-9 items-center justify-center mr-3">
            <Ionicons name="document-text-outline" size={22} color={Colors.text} />
          </View>
          <View className="flex-1">
            <Text className="text-text font-display text-md">查看并保存记录表</Text>
            <Text className="text-text-muted text-xs mt-1">保存到本机后自动上传，燃油信息暂不列入</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </Pressable>

        <SectionTitle icon="shield-checkmark-outline" title="风险评估" />
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.push({
              pathname: '/risk-factors',
              params: historyId ? { historyId } : undefined,
            });
          }}
          className="flex-row items-center min-h-[76px] px-5 border-y border-border-strong bg-surface"
        >
          <View className="w-9 h-9 items-center justify-center mr-3">
            <Ionicons name="pulse-outline" size={22} color={riskColor} />
          </View>
          <View className="flex-1">
            <Text className="text-text font-display text-md">
              {readOnly ? '历史风险因素' : '当前风险因素'}
            </Text>
            <Text className="text-text-muted text-xs mt-1">
              {latestInspection
                ? `${riskLabel} · ${latestInspection.nodeName} · ${currentRiskFactors.length} 项风险因素`
                : '填写检查结果后显示'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </Pressable>

        <SectionTitle icon="settings-outline" title="流程设置" />
        <View className="border-y border-border-strong bg-surface">
          {SETUP_ITEMS.map((item, index) => {
            const done = isSetupStageComplete(session, item.key);
            const accessible = canAccessSetupStage(session, item.key);
            return (
              <Pressable
                key={item.key}
                onPress={() => openSetup(item)}
                className={`flex-row items-center px-5 py-4 min-h-[72px] ${
                  index > 0 ? 'border-t border-hairline' : ''
                } ${accessible ? '' : 'opacity-55'}`}
              >
                <View className="w-9 h-9 items-center justify-center mr-3">
                  <Ionicons name={item.icon} size={21} color={accessible ? Colors.text : Colors.textMuted} />
                </View>
                <View className="flex-1">
                  <Text className="text-text font-display text-md">{item.label}</Text>
                </View>
                {done ? (
                  <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
                ) : readOnly ? (
                  <Ionicons name="eye-outline" size={17} color={Colors.textMuted} />
                ) : accessible ? (
                  <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                ) : (
                  <Ionicons name="lock-closed" size={16} color={Colors.textMuted} />
                )}
              </Pressable>
            );
          })}
        </View>

        <SectionTitle icon="time-outline" title="关键时间节点" />
        {nodeNames.length > 0 ? (
          <View className="border-y border-border-strong bg-surface px-5">
            {nodeNames.map((name, nodeIndex) => {
              const done = isNodeComplete(session, nodeIndex);
              const accessible = canAccessNode(session, nodeIndex);
              const completedAt = getNodeCompletedAt(session, nodeIndex);
              const scheduledAt = dateAfterHours(
                session.createdAt,
                nodeTimes[nodeIndex] ?? 0,
              );
              return (
                <Pressable
                  key={name}
                  onPress={() => openNode(nodeIndex)}
                  className={`flex-row min-h-[92px] ${
                    nodeIndex > 0 ? 'border-t border-hairline' : ''
                  } ${accessible ? '' : 'opacity-55'}`}
                >
                  <View className="w-8 items-center">
                    {nodeIndex > 0 && <View className="absolute top-0 w-[1px] h-1/2 bg-border-strong" />}
                    {nodeIndex < nodeNames.length - 1 && <View className="absolute bottom-0 w-[1px] h-1/2 bg-border-strong" />}
                    <View
                      className={`z-10 w-5 h-5 rounded-full items-center justify-center mt-5 border ${
                        done
                          ? 'bg-success border-success'
                          : accessible
                            ? 'bg-accent-muted border-accent'
                            : 'bg-input-bg border-border'
                      }`}
                    >
                      {done ? (
                        <Ionicons name="checkmark" size={12} color={Colors.onAccent} />
                      ) : accessible ? (
                        <View className="w-1.5 h-1.5 rounded-full bg-accent" />
                      ) : (
                        <Ionicons name="lock-closed" size={9} color={Colors.textMuted} />
                      )}
                    </View>
                  </View>
                  <View className="flex-1 py-4 pl-2">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-text font-display text-md">{name}</Text>
                      <Text className="text-text-secondary font-display text-sm">
                        +{formatTime(nodeTimes[nodeIndex] ?? 0)}
                      </Text>
                    </View>
                    <Text className="text-text-secondary text-sm mt-1.5 leading-5">
                      计划时间 {formatDateTimeShort(scheduledAt)}
                    </Text>
                    <Text className={`text-sm mt-1 leading-5 ${done ? 'text-success' : 'text-text-muted'}`}>
                      {completedAt
                        ? `填写时间 ${formatDateTimeShort(completedAt)}`
                        : accessible
                          ? '等待填写'
                          : '完成前一节点后开放'}
                    </Text>
                    {done ? (
                      <NodeRiskLine session={session} nodeName={name} />
                    ) : null}
                  </View>
                  <View className="justify-center pl-3">
                  <Ionicons
                    name={readOnly ? 'eye-outline' : accessible ? 'chevron-forward' : 'lock-closed'}
                    size={readOnly ? 17 : accessible ? 18 : 15}
                      color={Colors.textMuted}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View className="mx-5 px-4 py-5 border border-border bg-surface rounded-sm">
            <Text className="text-text-muted text-sm text-center">完成关键节点设置后显示</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function NodeRiskLine({
  session,
  nodeName,
}: {
  session: Session;
  nodeName: string;
}) {
  const assessment = assessNodeRisk(session, nodeName);
  if (!assessment) return null;
  const color = { low: Colors.success, medium: Colors.warning, high: Colors.error }[assessment.rank];
  return (
    <Text className="text-sm mt-1 leading-5" style={{ color }}>
      {RISK_RANK_LABEL[assessment.rank]} · {assessment.safetyLevel}
    </Text>
  );
}

function SectionTitle({
  icon,
  title,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
}) {
  return (
    <View className="flex-row items-center px-5 pt-7 pb-3">
      <Ionicons name={icon} size={18} color={Colors.textMuted} />
      <Text className="text-text font-mono-bold text-sm tracking-widest ml-2">
        {title}
      </Text>
    </View>
  );
}
