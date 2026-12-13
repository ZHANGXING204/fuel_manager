import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { canAccessSetupStage } from '@/lib/changeover-progress';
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
const TIME_MAX = 24;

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

function buildDefaultTimes(count: number, theoryT: number): number[] {
  const end = Number.isFinite(theoryT) && theoryT > 0 ? theoryT : 6;
  return Array.from({ length: count }, (_, i) =>
    count === 1 ? end : Math.min((end * i) / (count - 1), TIME_MAX),
  );
}

function formatHours(h: number): string {
  const rounded = Math.round(h * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}.0` : `${rounded}`;
}

/**
 * 关键时间节点设置页。
 *
 * 编排顺序：计算换油时间 → 设置关键时间节点 → 选择燃油系统类型 → 开始换油。
 * - 节点数量通过数字上下选择调整，最低 6 个，最多 12 个
 * - 前 3 个节点固定命名为换油前 / 换油中 / 换油后，
 *   后续节点命名为进江安全节点 1、2、……
 * - 每个节点可独立调整发生时间（步长 0.5 小时），
 *   并保证前一节点时间不晚于后一节点时间
 */
export default function KeyNodesScreen() {
  const { showDialog } = useDialog();
  const { edit, historyId } = useLocalSearchParams<{ edit?: string; historyId?: string }>();
  const readonly = !!historyId;
  const editMode = edit === '1';
  const [count, setCount] = useState(MIN_NODES);
  const [times, setTimes] = useState<number[]>([]);
  const [timeInputs, setTimeInputs] = useState<string[]>([]);

  // 加载会话，取理论换油时间初始化节点时间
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
        setTimes([...session.keyNodes.times]);
        setTimeInputs(session.keyNodes.times.map(formatHours));
      } else {
        setCount(MIN_NODES);
        const defaults = buildDefaultTimes(MIN_NODES, t);
        setTimes(defaults);
        setTimeInputs(defaults.map(formatHours));
      }
    })();
  }, [historyId, readonly, showDialog]);

  const names = buildNames(count);
  const timeOrdered = times.every(
    (t, i) => i === 0 || times[i - 1] <= t,
  );

  // 调整第 idx 个节点时间，并夹紧到 [prev, next] 区间保证单调不减
  const adjustTime = (idx: number, delta: number) => {
    if (readonly) return;
    Haptics.selectionAsync();
    setTimes((prev) => {
      const next = [...prev];
      const prevTime = idx > 0 ? next[idx - 1] : 0;
      const nextTime = idx < next.length - 1 ? next[idx + 1] : TIME_MAX;
      const currentTime = Number.isFinite(next[idx]) ? next[idx] : prevTime;
      const clamped = Math.min(
        Math.max(prevTime, Math.round((currentTime + delta) * 10) / 10),
        nextTime,
      );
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
      const prevTime = idx > 0 && Number.isFinite(next[idx - 1]) ? next[idx - 1] : 0;
      const nextTime = idx < next.length - 1 && Number.isFinite(next[idx + 1])
        ? next[idx + 1]
        : TIME_MAX;
      const committed = Number.isFinite(entered)
        ? Math.min(Math.max(prevTime, entered), Math.min(nextTime, TIME_MAX))
        : prevTime;
      next[idx] = committed;
      setTimeInputs((prevInputs) => {
        const nextInputs = [...prevInputs];
        nextInputs[idx] = formatHours(committed);
        return nextInputs;
      });
      return next;
    });
  };

  // 增加节点：新节点时间继承最后一个节点的时间
  const increaseCount = () => {
    if (readonly) return;
    if (count >= MAX_NODES) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCount((c) => c + 1);
    setTimes((prev) => [...prev, prev[prev.length - 1]]);
    setTimeInputs((prev) => [...prev, prev[prev.length - 1] ?? '0.0']);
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
    if (count < MIN_NODES || !timeOrdered) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const session = await loadSession();
    if (!session) {
      router.replace('/time-calc');
      return;
    }
    const keyNodes: KeyNodeConfig = {
      count,
      names: buildNames(count),
      times: [...times],
    };
    await saveSession({ ...session, keyNodes });
    if (editMode) {
      router.back();
    } else {
      router.replace('/fuel-system');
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
            {readonly ? '查看本次换油记录的关键时间节点。' : '设置换油过程中的关键时间节点，节点时间需依次递增。'}
          </Text>
        </View>
        <View className="border-t border-border-strong mb-6" />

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
           {readonly ? '节点时间单位为小时（h）。' : '节点时间单位为小时（h），右侧数值可直接编辑，也可使用 - / + 调整。'}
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
                decreaseDisabled={readonly || (idx === 0 ? (times[idx] ?? 0) <= 0 : (times[idx] ?? 0) <= (times[idx - 1] ?? 0))}
                increaseDisabled={readonly || (idx === times.length - 1 ? (times[idx] ?? 0) >= TIME_MAX : (times[idx] ?? 0) >= (times[idx + 1] ?? 0))}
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

        {!timeOrdered && (
          <View className="flex-row items-center gap-2 mt-4">
            <Ionicons name="alert-circle" size={16} color={Colors.error} />
            <Text className="text-error text-sm">
              节点时间需依次递增，请检查设置。
            </Text>
          </View>
        )}
      </ScrollView>

      {/* 底部继续按钮 */}
      {!readonly && <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        <PressableScale
          className={`flex-row items-center justify-center gap-2 h-[56px] rounded-md ${
            timeOrdered ? 'bg-accent' : 'bg-surface-light'
          }`}
          onPress={handleContinue}
          disabled={!timeOrdered}
        >
          <Text
            className={`font-display text-lg ${
              timeOrdered ? 'text-on-accent' : 'text-text-muted'
            }`}
          >
            {editMode ? '保存' : '继续'}
          </Text>
          <Ionicons
            name={editMode ? 'checkmark' : 'arrow-forward'}
            size={18}
            color={timeOrdered ? Colors.onAccent : Colors.textMuted}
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
