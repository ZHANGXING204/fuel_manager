import { useDialog } from '@/components/DialogProvider';
import PressableScale from '@/components/PressableScale';
import {
  canAccessNode,
  canAccessSetupStage,
  dateAfterHours,
  elapsedHours,
  getSetupStageBlockMessage,
  isNodeComplete,
  isSetupStageComplete,
  type SetupStage,
} from '@/lib/changeover-progress';
import { formatCountdown } from '@/lib/data';
import {
  assessNodeRiskDisplay,
  isInspectionComplete,
  isPreviousRiskAnswerMissing,
  type RiskRank,
} from '@/lib/equipment-check';
import { clearPhotoCache } from '@/lib/photos';
import { clearSession, loadSession } from '@/lib/storage';
import { Colors } from '@/lib/theme';
import type { Session } from '@/lib/types';
import { isVesselInfoComplete, loadVesselInfo } from '@/lib/vessel';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

interface ProgressStep {
  key: string;
  label: string;
  done: boolean;
  riskRank?: RiskRank | null;
}

const RISK_ROW_BG: Record<RiskRank, string> = {
  low: 'bg-[#1F8F5F]',
  medium: 'bg-[#F2C94C]',
  high: 'bg-[#C0392B]',
};
const RISK_LABEL: Record<RiskRank, string> = {
  low: 'text-white',
  medium: 'text-[#3F2F00]',
  high: 'text-white',
};
const RISK_SUBTEXT: Record<RiskRank, string> = {
  low: 'text-[#E4F5EC]',
  medium: 'text-[#5A4500]',
  high: 'text-[#FFE3DF]',
};
const RISK_ICON: Record<RiskRank, string> = {
  low: '#FFFFFF',
  medium: '#3F2F00',
  high: '#FFFFFF',
};

/**
 * 首页监控进度区：
 * - 流程未开始（无会话）：半透明遮罩 + "未开始换油流程" + 开始按钮
 * - 流程进行中：当前节点大按钮 + 下方纵向流程列表，整行可点击。
 *   有风险评估的节点使用绿/黄/红风险色，其余步骤保持状态色。
 */
export default function HomeProgressMonitor() {
  const { showDialog } = useDialog();
  const [session, setSession] = useState<Session | null>(null);
  const [vesselFilled, setVesselFilled] = useState(false);
  const [now, setNow] = useState(0);

  useFocusEffect(
    useCallback(() => {
      loadSession().then(setSession);
      loadVesselInfo().then((v) => setVesselFilled(isVesselInfoComplete(v)));
      setNow(Date.now());
    }, []),
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const started = !!session;

  const handleStart = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!vesselFilled) {
      showDialog({
        title: '船舶信息未完善',
        message: '开始换油流程前，需要先完善船舶信息。是否立即前往填写？',
        buttons: [
          { text: '取消', style: 'cancel' },
          {
            text: '确定',
            onPress: () => router.push({
              pathname: '/vessel-info' as never,
              params: { edit: '1' },
            }),
          },
        ],
      });
      return;
    }
    await clearSession();
    await clearPhotoCache();
    setSession(null);
    router.push('/time-calc' as never);
  };

  const openStep = (step: ProgressStep) => {
    if (!session) return;
    Haptics.selectionAsync();

    if (step.key === 'vessel') {
      router.push('/vessel-info' as never);
      return;
    }

    const setupRoutes: Record<string, string> = {
      formula: '/time-calc',
      keyNodes: '/key-nodes',
    };
    if (step.key in setupRoutes) {
      const stage = step.key as SetupStage;
      if (!canAccessSetupStage(session, stage)) {
        showDialog({
          title: '暂时无法进入',
          message: getSetupStageBlockMessage(stage),
        });
        return;
      }
      router.push({
        pathname: setupRoutes[step.key] as never,
        params: { edit: '1' },
      });
      return;
    }

    const nodeIndex = (session.keyNodes?.names ?? []).findIndex(
      (name) => `node:${name}` === step.key,
    );
    if (nodeIndex < 0) return;
    if (!canAccessNode(session, nodeIndex)) {
      const previousName = session.keyNodes?.names[nodeIndex - 1];
      showDialog({
        title: '请按顺序填写',
        message: previousName
          ? `请先完成“${previousName}”节点的检查填写。`
          : '请先完成关键节点设置。',
      });
      return;
    }
    router.push({
      pathname: '/steps' as never,
      params: { nodeIndex: String(nodeIndex) },
    });
  };

  const continueCurrentStep = () => {
    if (!currentStep) return;
    if (currentStep.key === 'vessel') {
      Haptics.selectionAsync();
      router.push({
        pathname: '/vessel-info' as never,
        params: { edit: '1' },
      });
      return;
    }
    openStep(currentStep);
  };

  const isStepAccessible = (step: ProgressStep): boolean => {
    if (!session) return false;
    if (step.key === 'vessel') return true;
    if (step.key === 'formula' || step.key === 'keyNodes') {
      return canAccessSetupStage(session, step.key as SetupStage);
    }
    const nodeIndex = (session.keyNodes?.names ?? []).findIndex(
      (name) => `node:${name}` === step.key,
    );
    return nodeIndex >= 0 && canAccessNode(session, nodeIndex);
  };

  // 前置固定步骤
  const steps: ProgressStep[] = [
    { key: 'vessel', label: '船舶信息', done: vesselFilled },
    { key: 'formula', label: '换油时间计算', done: isSetupStageComplete(session, 'formula') },
    { key: 'keyNodes', label: '关键节点设置', done: isSetupStageComplete(session, 'keyNodes') },
  ];
  // 关键时间节点（在关键节点设置完成后显示）
  const nodeSteps: ProgressStep[] = (session?.keyNodes?.names ?? []).map(
    (name, nodeIndex) => {
      const inspection = session?.inspections?.[name];
      let riskRank: RiskRank | null = null;
      if (
        session
        && inspection
        && isInspectionComplete(inspection, !!session.bdnPhotoUri, nodeIndex === 0)
        && !isPreviousRiskAnswerMissing(session, name)
      ) {
        riskRank = assessNodeRiskDisplay(session, name)?.rank ?? null;
      }
      return {
      key: `node:${name}`,
      label: name,
      done: session ? isNodeComplete(session, nodeIndex) : false,
        riskRank,
      };
    },
  );
  const allSteps = [...steps, ...nodeSteps];
  // 当前进行中的节点：第一个未完成的步骤
  const currentStep = allSteps.find((s) => !s.done);
  const currentNodeIndex = session && isSetupStageComplete(session, 'keyNodes')
    ? (session.keyNodes?.names ?? []).findIndex((_, index) => !isNodeComplete(session, index))
    : -1;
  const currentNodeName = currentNodeIndex >= 0 ? session?.keyNodes?.names[currentNodeIndex] : undefined;
  const currentNodeAt =
    session && currentNodeIndex >= 0
      ? dateAfterHours(session.createdAt, session.keyNodes?.times[currentNodeIndex] ?? 0)
      : null;
  const expectedCurrentCompletionAt =
    session && isSetupStageComplete(session, 'keyNodes')
      ? dateAfterHours(
          session.createdAt,
          session.keyNodes?.times[
            currentNodeIndex >= 0
              ? currentNodeIndex
              : Math.max(0, (session.keyNodes?.times.length ?? 1) - 1)
          ] ?? 0,
        )
      : null;
  const remainingHours = expectedCurrentCompletionAt && now > 0
    ? (expectedCurrentCompletionAt.getTime() - now) / 3600000
    : null;
  const minutesUntilCurrentNode = currentNodeAt && now > 0
    ? Math.ceil((currentNodeAt.getTime() - now) / 60000)
    : null;
  const showNodeNotice =
    !!currentNodeName &&
    minutesUntilCurrentNode !== null &&
    minutesUntilCurrentNode <= 30;

  return (
    <View className="px-5 mt-5">
      <View className="flex-row items-center mb-3">
        <Text className="text-text font-mono-bold text-sm tracking-[0.12em]">
          当前进度
        </Text>
      </View>

      {showNodeNotice && session && currentNodeName && (
        <Pressable
          className="flex-row items-center mx-0 mb-3 px-4 py-3 rounded-md border"
          style={{
            backgroundColor: Colors.amberMuted,
            borderColor: Colors.amber,
          }}
          onPress={() => {
            Haptics.selectionAsync();
            router.push({
              pathname: '/steps' as never,
              params: { nodeIndex: String(currentNodeIndex) },
            });
          }}
        >
          <Ionicons name="warning-outline" size={18} color={Colors.amber} />
          <Text className="flex-1 text-warning text-sm leading-5 ml-3">
            {minutesUntilCurrentNode !== null && minutesUntilCurrentNode <= 0
              ? `已达到${currentNodeName}时间节点，请及时进行设备检查记录`
              : `还有${minutesUntilCurrentNode}分钟到达${currentNodeName}时间节点，请注意及时填写`}
          </Text>
          <Ionicons name="arrow-forward" size={18} color={Colors.amber} />
        </Pressable>
      )}

      <View className="border border-border rounded-md bg-surface overflow-hidden">
        {/* 当前节点 / 完成时间 / 已进行时长 */}
        <Pressable
          className="px-4 py-3 border-b border-hairline bg-surface-light/60"
          onPress={started ? () => router.push('/flow-detail' as never) : undefined}
        >
          <View className="flex-row items-center justify-between min-h-[32px]">
            <Text className="text-text-secondary text-sm">当前节点</Text>
            <Text className="text-accent font-display text-xl">
              {started ? (currentStep?.label ?? '全部完成') : '-'}
            </Text>
          </View>
          <View className="flex-row items-center justify-between min-h-[32px] mt-2">
            <Text className="text-text-secondary text-sm">倒计时</Text>
            <Text className="text-text font-display text-lg">
              {started && remainingHours !== null
                ? formatCountdown(remainingHours)
                : '-'}
            </Text>
          </View>
          <View className="flex-row items-center justify-between min-h-[32px] mt-2">
            <Text className="text-text-secondary text-sm">已进行时长</Text>
            <Text className="text-text font-display text-lg">
              {started ? `${elapsedHours(session.createdAt)} 小时` : '-'}
            </Text>
          </View>
        </Pressable>

        {started && currentStep ? (
          <View className="px-4 py-3">
            <PressableScale
              className="flex-row items-center justify-center gap-2 h-[64px] rounded-md bg-accent"
              onPress={continueCurrentStep}
              pressedOpacity={0.85}
              pressedScale={0.985}
            >
              <Ionicons name="play" size={18} color={Colors.onAccent} />
              <Text className="text-on-accent font-display text-lg">
                继续填写当前节点
              </Text>
            </PressableScale>
          </View>
        ) : null}

        {/* 未开始时直接遮盖进度卡片 */}
        {!started && (
          <View
            className="absolute inset-0 items-center justify-center"
            style={{ backgroundColor: 'rgba(243,245,248,0.92)' }}
          >
            <Ionicons name="time-outline" size={26} color={Colors.textMuted} />
            <Text className="text-text-secondary text-sm mt-2">未开始换油流程</Text>
            <PressableScale
              className="flex-row items-center justify-center gap-2 h-[44px] px-8 mt-4 rounded-md bg-accent"
              onPress={handleStart}
            >
              <Ionicons name="play" size={16} color={Colors.onAccent} />
              <Text className="text-on-accent font-display text-md">开始</Text>
            </PressableScale>
          </View>
        )}
      </View>

      {started ? (
        <>
          <View className="flex-row items-end justify-between mt-5 mb-2">
            <Text className="text-text font-mono-bold text-sm tracking-[0.12em]">
              全部流程
            </Text>
            <Text className="text-text-muted text-xs">共 {allSteps.length} 步</Text>
          </View>
          <View className="border border-border rounded-md bg-surface overflow-hidden">
            {allSteps.map((step, index) => {
              const isCurrent = !step.done && step.key === currentStep?.key;
              const accessible = isStepAccessible(step);
              const riskRank = step.riskRank ?? null;
              const statusText = step.done
                ? '已完成'
                : isCurrent
                  ? '进行中'
                  : accessible
                    ? '待填写'
                    : '未开放';
              const rowBg = riskRank
                ? RISK_ROW_BG[riskRank]
                : isCurrent
                  ? 'bg-accent-muted'
                  : 'bg-surface';
              const labelClass = riskRank
                ? RISK_LABEL[riskRank]
                : step.done
                  ? 'text-text'
                  : isCurrent
                    ? 'text-accent font-semibold'
                    : accessible
                      ? 'text-text-secondary'
                      : 'text-text-muted';
              const subClass = riskRank
                ? RISK_SUBTEXT[riskRank]
                : step.done
                  ? 'text-success'
                  : isCurrent
                    ? 'text-accent'
                    : 'text-text-muted';
              const iconColor = riskRank
                ? RISK_ICON[riskRank]
                : step.done
                  ? Colors.success
                  : isCurrent
                    ? Colors.accent
                    : Colors.textMuted;
              const chevronColor = riskRank
                ? RISK_ICON[riskRank]
                : isCurrent
                  ? Colors.accent
                  : Colors.textMuted;
              const rowClass = `flex-row items-center min-h-[72px] px-4 gap-3 ${rowBg} ${
                index > 0 ? 'border-t border-hairline' : ''
              }`;
              const content = (
                <>
                  {step.done ? (
                    <Ionicons name="checkmark-circle" size={24} color={iconColor} />
                  ) : isCurrent ? (
                    <Ionicons name="radio-button-on" size={24} color={iconColor} />
                  ) : accessible ? (
                    <Ionicons name="ellipse-outline" size={22} color={iconColor} />
                  ) : (
                    <Ionicons name="lock-closed" size={20} color={iconColor} />
                  )}
                  <Text className={`flex-1 text-base ${labelClass}`} numberOfLines={1}>
                    {step.label}
                  </Text>
                  <Text className={`text-sm ${subClass}`}>{statusText}</Text>
                  {accessible ? (
                    <Ionicons name="chevron-forward" size={20} color={chevronColor} />
                  ) : null}
                </>
              );
              return accessible ? (
                <PressableScale
                  key={step.key}
                  onPress={() => openStep(step)}
                  className={rowClass}
                  pressedOpacity={0.85}
                  pressedScale={0.985}
                >
                  {content}
                </PressableScale>
              ) : (
                <View key={step.key} className={rowClass}>
                  {content}
                </View>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}
