import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { canAccessSetupStage } from '@/lib/changeover-progress';
import { getHistoryById } from '@/lib/history';
import { loadSession, saveSession } from '@/lib/storage';
import { Colors } from '@/lib/theme';
import type { FuelSystemSelection } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** 自动化能力清单，每项"是"加 0.05，全"否"为 1.0 */
const CHECKLIST_ITEMS: { key: string; label: string }[] = [
  { key: 'autoChangeover', label: '是否有自动燃油转换控制系统' },
  { key: 'viscosityControl', label: '是否有燃油黏度控制' },
  { key: 'autoTempControl', label: '是否有自动温控' },
  { key: 'pressureMonitor', label: '是否有燃油压力监测' },
  { key: 'remoteAlarm', label: '是否有远程报警' },
  { key: 'autoSwitchBack', label: '是否可以自动切换回原燃油' },
];

/**
 * 燃油系统类别选择页。
 *
 * 通过 6 项自动化能力清单（是/否）评估燃油系统类别，
 * 后台评估系数 d1 = 1.0 + 0.05 × 是项数，仅随会话保存，不对用户展示。
 * 选择完成后进入步骤页。
 */
export default function FuelSystemScreen() {
  const { showDialog } = useDialog();
  const { edit, historyId } = useLocalSearchParams<{ edit?: string; historyId?: string }>();
  const readonly = !!historyId;
  const editMode = edit === '1';
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const load = historyId
      ? getHistoryById(historyId).then((record) => record?.session ?? null)
      : loadSession();
    load.then((session) => {
      if (readonly && !session) {
        if (router.canGoBack()) router.back();
        else router.replace('/');
        return;
      }
      if (!readonly && !canAccessSetupStage(session, 'fuelSystem')) {
        router.replace('/key-nodes');
        showDialog({
          title: '请先完成前一步',
          message: '完成关键节点设置后，才能设置燃油系统类型。',
        });
        return;
      }
      if (session?.fuelSystem) {
        setChecklist({ ...session.fuelSystem.checklist });
      }
    });
  }, [historyId, readonly, showDialog]);

  // 所有问题是否均已作答
  const checklistFilled = CHECKLIST_ITEMS.every(
    (item) => checklist[item.key] !== undefined,
  );

  const canContinue = checklistFilled;

  const buildSelection = (): FuelSystemSelection | null => {
    const yesCount = CHECKLIST_ITEMS.filter((item) => checklist[item.key]).length;
    const d1 = 1.0 + yesCount * 0.05;
    return { checklist: { ...checklist }, d1 };
  };

  const handleContinue = async () => {
    if (readonly) return;
    if (!canContinue) return;
    const selection = buildSelection();
    if (!selection) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const session = await loadSession();
    if (!session) {
      router.replace('/time-calc');
      return;
    }
    await saveSession({ ...session, fuelSystem: selection });
    if (editMode) {
      router.back();
    } else {
      router.replace('/steps');
    }
  };

  const setChecklistItem = (key: string, value: boolean) => {
    if (readonly) return;
    Haptics.selectionAsync();
    setChecklist((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title={readonly ? '历史燃油系统设置' : '新增填报记录'} onExit={() => router.back()} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-2 pb-8"
        keyboardShouldPersistTaps="handled"
      >
        {/* 工业风小标题 */}
        <View className="py-2 mb-4">
          <Text
            className="text-text font-display-black"
            style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.5 }}
          >
            {readonly ? '历史燃油系统类别' : '燃油系统类别'}
          </Text>
          <Text className="text-text-secondary text-sm mt-1 leading-5">
            {readonly ? '查看本次换油记录中的燃油系统能力配置。' : '请根据本船实际情况逐项作答，用于评估换油作业条件。'}
          </Text>
        </View>
        <View className="border-t border-border-strong mb-6" />

        <View>
          {CHECKLIST_ITEMS.map((item) => {
            const value = checklist[item.key];
            return (
              <View
                key={item.key}
                className="flex-row items-center py-4 border-b border-hairline min-h-[64px]"
              >
                <Text className="text-text text-sm flex-1 pr-3 leading-5">
                  {item.label}
                </Text>
                <View className="self-stretch pl-4 ml-1 justify-center">
                  <View className="flex-row items-center rounded-md border border-border bg-surface overflow-hidden">
                    <YesNoButton
                      label="是"
                      active={value === true}
                      onPress={() => setChecklistItem(item.key, true)}
                      disabled={readonly}
                    />
                    <YesNoButton
                      label="否"
                      active={value === false}
                      onPress={() => setChecklistItem(item.key, false)}
                      disabled={readonly}
                      separated
                    />
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* 底部继续按钮 */}
      {!readonly && <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        <PressableScale
          className={`flex-row items-center justify-center gap-2 h-[56px] rounded-md ${
            canContinue ? 'bg-accent' : 'bg-surface-light'
          }`}
          onPress={handleContinue}
          disabled={!canContinue}
        >
          <Text
            className={`font-display text-lg ${
              canContinue ? 'text-background' : 'text-text-muted'
            }`}
          >
            {editMode ? '保存' : '继续'}
          </Text>
          <Ionicons
            name={editMode ? 'checkmark' : 'arrow-forward'}
            size={18}
            color={canContinue ? Colors.background : Colors.textMuted}
          />
        </PressableScale>
      </View>}
    </SafeAreaView>
  );
}

interface YesNoButtonProps {
  label: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
  separated?: boolean;
}

function YesNoButton({ label, active, onPress, disabled = false, separated = false }: YesNoButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`min-w-[42px] items-center justify-center px-3 py-2 ${
        separated ? 'border-l border-border' : ''
      } ${active ? 'bg-accent' : 'bg-surface'} ${disabled ? 'opacity-80' : ''}`}
    >
      <Text className={`text-xs ${active ? 'text-background font-semibold' : 'text-text-secondary'}`}>
        {label}
      </Text>
    </Pressable>
  );
}
