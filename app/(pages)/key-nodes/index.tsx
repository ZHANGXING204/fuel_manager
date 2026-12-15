import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { canAccessSetupStage } from '@/lib/changeover-progress';
import { formatTime } from '@/lib/data';
import { getHistoryById } from '@/lib/history';
import { loadSession, saveSession } from '@/lib/storage';
import { Colors, Fonts } from '@/lib/theme';
import type { KeyNodeConfig } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** 节点数量下限 */
const MIN_NODES = 6;
/** 节点数量上限 */
const MAX_NODES = 12;
/** 时间步长（小时） */
const TIME_STEP = 0.5;
/** 时间上限（小时） */
const TIME_MAX = 72;

/** 前 3 个节点的固定名称 */
const FIRST_NAMES = ['换油前', '换油中', '换油后'];

function buildNames(count: number): string[] {
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    if (i < FIRST_NAMES.length) {
      names.push(FIRST_NAMES[i]);
    } else {
      names.push(`进江安全节点${i - FIRST_NAMES.length + 1}`);
    }
  }
  return names;
}

function formatHours(h: number): string {
  const rounded = Math.round(h * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}.0` : `${rounded}`;
}

function roundHours(h: number): number {
  return Math.round(h * 100) / 100;
}

/**
 * 前 3 个节点录入的是“持续时长”，存储和排期时换算成累计时间点：
 * 换油前 = d0，换油中 = d0 + d1，换油后 = d0 + d1 + d2。
 * 进江节点直接录入累计时间点。
 */
function displayFromStoredTimes(times: number[]): number[] {
  const t0 = times[0] ?? 0;
  const t1 = times[1] ?? 0;
  const t2 = times[2] ?? 0;
  return [
    t0,
    Math.max(0, t1 - t0),
    Math.max(0, t2 - t1),
    ...times.slice(3),
  ];
}

function storedTimesFromDisplay(values: number[]): number[] {
  const d0 = values[0] ?? 0;
  const d1 = values[1] ?? 0;
  const d2 = values[2] ?? 0;
  return [
    roundHours(d0),
    roundHours(d0 + d1),
    roundHours(d0 + d1 + d2),
    ...values.slice(3),
  ];
}

function buildDefaultDisplayTimes(count: number, theoryT: number): number[] {
  const total = Number.isFinite(theoryT) && theoryT > 0 ? roundHours(theoryT) : 6;
  const half = roundHours(total / 2);
  const rest = roundHours(total - half);
  return [0, half, rest, ...Array.from({ length: Math.max(0, count - 3) }, () => 0)];
}

/**
 * 关键时间节点设置页。
 *
 * 编排顺序：计算换油时间 → 设置关键时间节点 → 开始换油。
 * - 节点数量通过数字上下选择调整，最低 6 个，最多 12 个
 * - 前 3 个节点固定命名为换油前 / 换油中 / 换油后，
 *   后续节点命名为进江安全节点 1、2、……
 * - 前 3 项填写持续时长，建议换油时间 = 三项时长之和；
 *   后续进江节点填写从换油开始起的节点时间，默认 0
 */
export default function KeyNodesScreen() {
  const { showDialog } = useDialog();
  const { edit, historyId } = useLocalSearchParams<{ edit?: string; historyId?: string }>();
  const readonly = !!historyId;
  const editMode = edit === '1';
  const [count, setCount] = useState(MIN_NODES);
  const [times, setTimes] = useState<number[]>([]);
  const [timeInputs, setTimeInputs] = useState<string[]>([]);

  // 加载会话：前 3 项显示为持续时长，进江节点显示为累计节点时间。
  useEffect(() => {
    (async () => {
      const session = historyId
        ? (await getHistoryById(historyId))?.session ?? null
        : await loadSession();
      if (readonly && !session) {
        if (router.canGoBack()) router.back();
        else router.replace('/');
        return;
      }
      if (!readonly && !canAccessSetupStage(session, 'keyNodes')) {
        router.replace('/time-calc');
        showDialog({
          title: '请先完成前一步',
          message: '完成换油时间设置后，才能设置关键节点。',
        });
        return;
      }
      const t = session?.formulaParams?.T ?? 0;
      if (session?.keyNodes) {
        setCount(session.keyNodes.count);
        const display = displayFromStoredTimes(session.keyNodes.times);
        setTimes(display);
        setTimeInputs(display.map(formatHours));
      } else {
        setCount(MIN_NODES);
        const defaults = buildDefaultDisplayTimes(MIN_NODES, t);
        setTimes(defaults);
        setTimeInputs(defaults.map(formatHours));
      }
    })();
  }, [historyId, readonly, showDialog]);

  const names = buildNames(count);
  const timesValid = times.length === count
    && times.every((value) => Number.isFinite(value) && value >= 0 && value <= TIME_MAX);
  const suggestedTime = roundHours(
    (times[0] ?? 0) + (times[1] ?? 0) + (times[2] ?? 0),
  );

  // 调整第 idx 个值；前 3 项是持续时长，后面是累计时间点。
  const adjustTime = (idx: number, delta: number) => {
    if (readonly) return;
    Haptics.selectionAsync();
    setTimes((prev) => {
      const next = [...prev];
      const currentTime = Number.isFinite(next[idx]) ? next[idx] : 0;
      const clamped = Math.min(Math.max(0, roundHours(currentTime + delta)), TIME_MAX);
      next[idx] = clamped;
      setTimeInputs((prevInputs) => {
        const nextInputs = [...prevInputs];
        nextInputs[idx] = formatHours(clamped);
        return nextInputs;
      });
      return next;
    });
  };

  const updateTimeInput = (idx: number, text: string) => {
    if (readonly) return;
    if (!/^\d*\.?\d*$/.test(text)) return;
    setTimeInputs((prev) => {
      const next = [...prev];
      next[idx] = text;
      return next;
    });
    if (text !== '') {
      setTimes((prev) => {
        const next = [...prev];
        next[idx] = Number(text);
        return next;
      });
    } else {
      setTimes((prev) => {
        const next = [...prev];
        next[idx] = Number.NaN;
        return next;
      });
    }
  };

  const commitTimeInput = (idx: number) => {
    if (readonly) return;
    const entered = Number(timeInputs[idx]);
    setTimes((prev) => {
      const next = [...prev];
      const fallback = Number.isFinite(next[idx]) ? next[idx] : 0;
      const committed = Number.isFinite(entered)
        ? Math.min(Math.max(roundHours(entered), 0), TIME_MAX)
        : fallback;
      next[idx] = committed;
      setTimeInputs((prevInputs) => {
        const nextInputs = [...prevInputs];
        nextInputs[idx] = formatHours(committed);
        return nextInputs;
      });
      return next;
    });
  };

  // 增加节点：进江节点默认 0，由船员按计划填写。
  const increaseCount = () => {
    if (readonly) return;
    if (count >= MAX_NODES) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCount((c) => c + 1);
    setTimes((prev) => [...prev, 0]);
    setTimeInputs((prev) => [...prev, '0.0']);
  };

  // 减少节点：移除最后一个节点
  const decreaseCount = () => {
    if (readonly) return;
    if (count <= MIN_NODES) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCount((c) => c - 1);
    setTimes((prev) => prev.slice(0, -1));
    setTimeInputs((prev) => prev.slice(0, -1));
  };

  const handleContinue = async () => {
    if (readonly) return;
    if (count < MIN_NODES || !timesValid) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const session = await loadSession();
    if (!session) {
      router.replace('/time-calc');
      return;
    }
    const display = times.slice(0, count);
    const keyNodes: KeyNodeConfig = {
      count,
      names: buildNames(count),
      times: storedTimesFromDisplay(display),
    };
    const phaseTotal = roundHours(
      (display[0] ?? 0) + (display[1] ?? 0) + (display[2] ?? 0),
    );
    await saveSession({
      ...session,
      keyNodes,
      formulaParams: { ...session.formulaParams, T: phaseTotal },
    });
    if (editMode) {
      router.back();
    } else {
      router.replace('/steps');
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title={readonly ? '历史关键节点设置' : '新增填报记录'} onExit={() => router.back()} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-2 pb-8"
        keyboardShouldPersistTaps="handled"
      >
        <View className="py-2 mb-4">
          <Text
            className="text-text font-display-black"
            style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.5 }}
          >
            {readonly ? '历史关键节点设置' : '关键节点设置'}
          </Text>
          <Text className="text-text-secondary text-sm mt-1 leading-5">
            {readonly
              ? '查看本次换油记录的关键时间节点。'
              : '前 3 项填写换油前/换油中/换油后的持续时长，进江节点填写从换油开始起的节点时间。'}
          </Text>
        </View>
        <View className="border-t border-border-strong mb-6" />

        <View className="mb-5 rounded-sm border border-border bg-surface px-4 py-3">
          <Text className="text-text-secondary text-xs">建议换油时间</Text>
          <Text className="text-text font-display text-lg mt-1">
            {formatTime(suggestedTime)}
          </Text>
          <Text className="text-text-muted text-xs mt-1 leading-5">
            换油前 + 换油中 + 换油后 = {formatHours(times[0] ?? 0)} + {formatHours(times[1] ?? 0)} + {formatHours(times[2] ?? 0)} 小时
          </Text>
        </View>

        {/* 节点数量 */}
        <View className="flex-row items-center justify-between py-3 px-4 rounded-sm border border-border bg-input-bg mb-6 min-h-[58px]">
          <View className="flex-1">
            <Text className="text-text text-md font-semibold">节点数量</Text>
            <Text className="text-text-secondary text-xs mt-1">
              最低 {MIN_NODES} 个，最多 {MAX_NODES} 个
            </Text>
          </View>
            <Stepper
            value={count}
            display={`${count}`}
            onDecrease={decreaseCount}
            onIncrease={increaseCount}
              decreaseDisabled={readonly || count <= MIN_NODES}
              increaseDisabled={readonly || count >= MAX_NODES}
          />
        </View>

        {/* 节点列表 */}
        <Text className="text-text-secondary text-sm leading-5 mb-2">
           {readonly ? '前 3 项为持续时长，后续为节点时间，单位均为小时（h）。' : '前 3 项为持续时长；进江节点时间为从换油开始起的累计小时，默认 0。'}
        </Text>
        <View className="gap-2">
          {names.map((name, idx) => (
            <View
              key={name}
              className="flex-row items-center justify-between py-3 px-4 rounded-sm border border-border bg-input-bg min-h-[58px]"
            >
                <View className="flex-1 pr-3">
                <View className="flex-row items-center">
                  <View className="w-5 h-5 rounded-full bg-accent items-center justify-center mr-2">
                    <Text className="text-on-accent font-sans-bold text-[10px]">
                      {idx + 1}
                    </Text>
                  </View>
                  <Text className="text-text text-sm font-semibold">{name}</Text>
                  <Text className="text-text-muted text-[10px] ml-2">
                    {idx < 3 ? '持续时长' : '节点时间'}
                  </Text>
                  </View>
                </View>
              <Stepper
                value={times[idx] ?? 0}
                display={`${formatHours(times[idx] ?? 0)}h`}
                inputValue={timeInputs[idx] ?? formatHours(times[idx] ?? 0)}
                editable={!readonly}
                onChangeText={(text) => updateTimeInput(idx, text)}
                onBlur={() => commitTimeInput(idx)}
                onDecrease={() => adjustTime(idx, -TIME_STEP)}
                onIncrease={() => adjustTime(idx, TIME_STEP)}
                decreaseDisabled={readonly || (times[idx] ?? 0) <= 0}
                increaseDisabled={readonly || (times[idx] ?? 0) >= TIME_MAX}
              />
            </View>
          ))}
        </View>

        {/* 在进江安全节点后追加节点 */}
        {!readonly && (
          <Pressable
            onPress={increaseCount}
            disabled={count >= MAX_NODES}
            className={`flex-row items-center justify-center gap-2 mt-2 py-3 px-4 rounded-sm border border-dashed min-h-[52px] ${
              count >= MAX_NODES ? 'border-border bg-surface opacity-55' : 'border-accent bg-accent-muted'
            }`}
          >
            <Ionicons
              name="add-circle-outline"
              size={18}
              color={count >= MAX_NODES ? Colors.textMuted : Colors.accent}
            />
            <Text
              className={`text-sm ${count >= MAX_NODES ? 'text-text-muted' : 'text-accent font-semibold'}`}
            >
              {count >= MAX_NODES ? `最多 ${MAX_NODES} 个节点` : '添加进江安全节点'}
            </Text>
          </Pressable>
        )}

        {!timesValid && (
          <View className="flex-row items-center gap-2 mt-4">
            <Ionicons name="alert-circle" size={16} color={Colors.error} />
            <Text className="text-error text-sm">
              每个时长/节点时间都必须是不小于 0 且不超过 {TIME_MAX} 的小时数。
            </Text>
          </View>
        )}
      </ScrollView>

      {/* 底部继续按钮 */}
      {!readonly && <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        <PressableScale
          className={`flex-row items-center justify-center gap-2 h-[56px] rounded-md ${
            timesValid ? 'bg-accent' : 'bg-surface-light'
          }`}
          onPress={handleContinue}
          disabled={!timesValid}
        >
          <Text
            className={`font-display text-lg ${
              timesValid ? 'text-on-accent' : 'text-text-muted'
            }`}
          >
            {editMode ? '保存' : '继续'}
          </Text>
          <Ionicons
            name={editMode ? 'checkmark' : 'arrow-forward'}
            size={18}
            color={timesValid ? Colors.onAccent : Colors.textMuted}
          />
        </PressableScale>
      </View>}
    </SafeAreaView>
  );
}

interface StepperProps {
  value: number;
  display: string;
  inputValue?: string;
  editable?: boolean;
  onChangeText?: (text: string) => void;
  onBlur?: () => void;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseDisabled?: boolean;
  increaseDisabled?: boolean;
}

/**
 * 数字上下选择器：左右两个按钮 + 中间数值。
 */
function Stepper({
  display,
  inputValue,
  editable = false,
  onChangeText,
  onBlur,
  onDecrease,
  onIncrease,
  decreaseDisabled,
  increaseDisabled,
}: StepperProps) {
  return (
    <View className="flex-row items-center border border-border rounded-sm overflow-hidden">
      <Pressable
        onPress={onDecrease}
        disabled={decreaseDisabled}
        className="w-10 h-10 items-center justify-center bg-surface"
        hitSlop={4}
      >
        <Ionicons
          name="remove"
          size={18}
          color={decreaseDisabled ? Colors.textMuted : Colors.text}
        />
      </Pressable>
      {editable ? (
        <TextInput
          className="w-16 h-10 bg-input-bg border-x border-border px-1 text-center text-text font-display text-sm"
          style={{ fontFamily: Fonts.display }}
          value={inputValue}
          onChangeText={onChangeText}
          onBlur={onBlur}
          keyboardType="decimal-pad"
          selectionColor={Colors.accent}
          cursorColor={Colors.accent}
        />
      ) : (
        <View className="w-16 h-10 items-center justify-center bg-input-bg border-x border-border">
          <Text className="text-text font-display text-sm" style={{ fontFamily: Fonts.display }}>
            {display}
          </Text>
        </View>
      )}
      <Pressable
        onPress={onIncrease}
        disabled={increaseDisabled}
        className="w-10 h-10 items-center justify-center bg-surface"
        hitSlop={4}
      >
        <Ionicons
          name="add"
          size={18}
          color={increaseDisabled ? Colors.textMuted : Colors.text}
        />
      </Pressable>
    </View>
  );
}
