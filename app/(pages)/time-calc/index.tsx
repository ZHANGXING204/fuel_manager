import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { calculateT, formatTime } from '@/lib/data';
import {
  deriveFuelSystemSelection,
  loadEquipmentCatalog,
  loadExtraFuelAnswers,
} from '@/lib/equipment-catalog';
import { getHistoryById } from '@/lib/history';
import { loadSession, saveSession } from '@/lib/storage';
import { Colors, Fonts } from '@/lib/theme';
import type { Session } from '@/lib/types';
import { useKeyboardVisible } from '@/lib/use-keyboard-visible';
import { isVesselInfoComplete, loadVesselInfo } from '@/lib/vessel';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

/** 自定义换油时间相对理论值的下限比例 */
const CUSTOM_T_MIN_RATIO = 0.8;

/** 校验是否为合法数字字面量（正的整数或小数，允许输入中间态 "12."） */
function isValidPositiveNumeric(text: string): boolean {
  if (text === '') return false;
  if (!/^\d+\.?\d*$/.test(text) && !/^\.\d+$/.test(text)) return false;
  const n = Number(text);
  return isFinite(n) && n > 0;
}

const S_LIMIT = 0.1;

interface ParamField {
  key: 'V' | 'C' | 'S_hs' | 'S_ls';
  base: string;
  sub?: string;
  unit: string;
  description: string;
}

const PARAMS: ParamField[] = [
  {
    key: 'V',
    base: 'V',
    unit: 't',
    description: '系统内高硫油总量（管路容积 + 日用舱余量）',
  },
  {
    key: 'C',
    base: 'C',
    unit: 't/h',
    description: '主机/发电机燃油消耗率',
  },
  {
    key: 'S_hs',
    base: 'S',
    sub: 'hs',
    unit: '%',
    description: '原高硫油的硫含量',
  },
  {
    key: 'S_ls',
    base: 'S',
    sub: 'ls',
    unit: '%',
    description: '新低硫油的硫含量',
  },
];

export default function TimeCalcScreen() {
  const { showDialog } = useDialog();
  const keyboardVisible = useKeyboardVisible();
  const { historyId, edit } = useLocalSearchParams<{ historyId?: string; edit?: string }>();
  const readonly = !!historyId;
  const editMode = edit === '1';

  const [values, setValues] = useState<Record<string, string>>({
    V: '',
    C: '',
    S_hs: '',
    S_ls: '',
  });
  // 历史回看时由记录提供的理论 T（避免反推精度误差）
  const [historyT, setHistoryT] = useState<number | null>(null);
  // 是否已通过"计算换油时间"的一次显式校验；修改任一参数后自动失效
  const [calcShown, setCalcShown] = useState(false);
  // 自定义换油时间折叠/展开状态
  const [customExpanded, setCustomExpanded] = useState(false);
  const [customHoursInput, setCustomHoursInput] = useState('');

  // 历史查看时读取历史记录；正常进入时校验船舶信息并回填当前会话参数。
  useEffect(() => {
    (async () => {
      if (historyId) {
        const rec = await getHistoryById(historyId);
        if (!rec) {
          if (router.canGoBack()) router.back();
          else router.replace('/');
          return;
        }
        const fp = rec.formulaParams;
        setValues({
          V: String(fp.V),
          C: String(fp.C),
          S_hs: String(fp.S_hs),
          S_ls: String(fp.S_ls),
        });
        setHistoryT(fp.T);
        return;
      }

      const vessel = await loadVesselInfo();
      if (!isVesselInfoComplete(vessel)) {
        router.replace('/vessel-info');
        showDialog({
          title: '船舶信息未完善',
          message: '请先完善船舶信息，再进行换油时间设置。',
        });
        return;
      }

      const current = await loadSession();
      if (!current) return;
      const fp = current.formulaParams;
      setValues({
        V: String(fp.V),
        C: String(fp.C),
        S_hs: String(fp.S_hs),
        S_ls: String(fp.S_ls),
      });
      setCustomHoursInput(fp.T.toFixed(3));
    })();
  }, [historyId, showDialog]);

  const setValue = (key: string, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    // 任一参数变化即使先前的计算结果失效，折叠自定义区域
    if (calcShown) {
      setCalcShown(false);
      setCustomExpanded(false);
      setCustomHoursInput('');
    }
  };

  const allFilled = PARAMS.every(
    (p) => values[p.key].trim() !== '' && !isNaN(Number(values[p.key])),
  );

  const nums = {
    V: Number(values.V),
    C: Number(values.C),
    S_hs: Number(values.S_hs),
    S_ls: Number(values.S_ls),
  };

  // 仅在新建模式下用于校验/弹窗；只读模式直接采用历史记录中的 T
  const computedT = allFilled ? calculateT(nums.V, nums.C, nums.S_hs, nums.S_ls) : NaN;
  const T = readonly && historyT !== null ? historyT : computedT;

  // 真正提交：把校验通过的参数写入会话并进入关键节点设置页
  const beginSession = async (validT: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    const now = new Date().toISOString();
    const [existing, equipment, extra] = await Promise.all([
      loadSession(),
      loadEquipmentCatalog(),
      loadExtraFuelAnswers(),
    ]);
    const fuelSystem = deriveFuelSystemSelection(equipment, extra);
    const session: Session = existing
      ? {
          ...existing,
          formulaParams: { ...nums, T: validT },
          fuelSystem,
          completed: false,
        }
      : {
          formulaParams: { ...nums, T: validT },
          fuelSystem,
          createdAt: now,
          updatedAt: now,
          completed: false,
        };
    await saveSession(session);
    if (editMode) {
      router.back();
    } else {
      router.replace('/key-nodes');
    }
  };

  // 自定义换油时间相关的派生状态
  const minCustomT = calcShown ? computedT * CUSTOM_T_MIN_RATIO : 0;
  const customHoursNumValid = isValidPositiveNumeric(customHoursInput);
  const customHoursNum = customHoursNumValid ? Number(customHoursInput) : NaN;
  const customHoursBelowMin = customHoursNumValid && customHoursNum < minCustomT;
  const customErrorText = customHoursInput === ''
    ? ''
    : !customHoursNumValid
      ? '请输入合法的小时数'
      : customHoursBelowMin
        ? `不能少于理论值的 ${Math.round(CUSTOM_T_MIN_RATIO * 100)}%（约 ${formatTime(minCustomT)}）`
        : '';

  // 单击"计算换油时间"：仅做校验与确认，将计算结果内联到页面
  const handleCalculate = () => {
    if (!allFilled) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showDialog({
        title: '参数尚未填全',
        message: '请填写下方 4 项基础参数后再进行计算。',
      });
      return;
    }
    if (!(nums.S_ls >= 0 && nums.S_ls <= S_LIMIT)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showDialog({
        title: '硫含量不符合要求',
        message: `新低硫油硫含量必须在 0 到 ${S_LIMIT}% 之间（含 ${S_LIMIT}%），当前填的是 ${values.S_ls || 0}%。`,
      });
      return;
    }
    if (!(nums.S_hs > nums.S_ls)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showDialog({
        title: '硫含量填反了',
        message: `原高硫油硫含量（${values.S_hs || 0}%）应高于新低硫油（${values.S_ls || 0}%）。`,
      });
      return;
    }
    if (!isFinite(computedT) || computedT <= 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showDialog({
        title: '参数无效',
        body: (
          <View>
            <Text className="text-text text-sm leading-6">
              S
              <Text style={{ fontFamily: Fonts.mono, fontSize: 13 }}>hs</Text>{' '}
              需大于 S
              <Text style={{ fontFamily: Fonts.mono, fontSize: 13 }}>ls</Text>；
              S
              <Text style={{ fontFamily: Fonts.mono, fontSize: 13 }}>ls</Text>{' '}
              可为 {S_LIMIT}%。
            </Text>
          </View>
        ),
      });
      return;
    }
    Haptics.selectionAsync();
    setCalcShown(true);
  };

  // "返回修改"：回到参数录入界面；保留已填写的参数值，仅重置计算/自定义相关状态
  const handleReturnToEdit = () => {
    Haptics.selectionAsync();
    setCalcShown(false);
    setCustomExpanded(false);
    setCustomHoursInput('');
  };

  // 单击"开始换油操作"：按生效 T 启动会话；若展开了自定义时间则优先采用自定义值
  const handleBegin = () => {
    if (customExpanded && customHoursInput !== '') {
      if (!customHoursNumValid) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        showDialog({ title: '自定义时间无效', message: '请输入大于 0 的小时数。' });
        return;
      }
      if (customHoursBelowMin) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        showDialog({
          title: '自定义时间过短',
          message: `自定义换油时间不能少于理论值的 ${Math.round(CUSTOM_T_MIN_RATIO * 100)}%（约 ${formatTime(minCustomT)}）。`,
        });
        return;
      }
      void beginSession(customHoursNum);
      return;
    }
    void beginSession(computedT);
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Stack.Screen
        options={{ title: '换油参数计算', headerBackTitle: '返回', headerShown: false }}
      />
      <PageHeader title={readonly ? '查看填报记录' : '新填报记录'} onExit={() => router.back()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          className="flex-1"
          contentContainerClassName="py-2"
          keyboardShouldPersistTaps="handled"
        >
          <View className="pb-2">
            {/* 工业风头部标题 */}
            <View className="px-4 py-2 flex-row items-center justify-between">
              <View className="flex-1 pr-4">
                <Text className="text-text font-mono-bold text-sm tracking-widest mb-1">参数配置</Text>
                <Text
                  className="text-text font-display-black"
                  style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.5 }}
                >
                  换油时间计算
                </Text>
              </View>
              <View className="items-center justify-center pl-4 py-1 min-w-[60px]">
                <Text className="text-accent font-mono-bold text-sm mb-1">目标限值</Text>
                <Text className="text-accent font-display text-xl">{S_LIMIT}%</Text>
              </View>
            </View>
          </View>
          <View className="mx-5 border-t border-border-strong mb-6" />

          <View className="px-4 pb-8">
            {/* === 计算结果 / 填写提示 === */}
            {readonly || calcShown ? (
              <View className="mb-8">
                <View className="border border-[rgba(63,181,126,0.4)] bg-[rgba(63,181,126,0.08)] rounded-md p-4">
                  <View className="flex-row items-center justify-between mb-2">
                    <Text className="text-success text-sm">建议换油时间</Text>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={Colors.success}
                    />
                  </View>
                  <Text
                    className="text-text font-display-black"
                    style={{ fontSize: 36, letterSpacing: -0.5, lineHeight: 44 }}
                  >
                    {formatTime(readonly ? T : computedT)}
                  </Text>
                </View>

                {/* 仅新建模式允许展开自定义换油时间 */}
                {!readonly && (
                  <>
                    <Pressable
                      className="flex-row items-center justify-between mt-3 px-1 py-2"
                      onPress={() => {
                        Haptics.selectionAsync();
                        setCustomExpanded((v) => !v);
                      }}
                      hitSlop={6}
                    >
                      <View className="flex-row items-center gap-2">
                        <Ionicons
                          name={customExpanded ? 'chevron-down' : 'chevron-forward'}
                          size={16}
                          color={Colors.textMuted}
                        />
                        <Text className="text-text-secondary font-display text-sm">
                          自定义换油时间
                        </Text>
                      </View>
                      <Text className="text-text-muted font-mono text-[11px] tracking-wide">
                        不少于理论值 {Math.round(CUSTOM_T_MIN_RATIO * 100)}%
                      </Text>
                    </Pressable>

                    {customExpanded && (
                      <View className="mt-1">
                        <View
                          className={`flex-row items-stretch border rounded-md overflow-hidden ${customErrorText ? 'border-error' : 'border-border'}`}
                        >
                          <TextInput
                            className="flex-1 h-[58px] bg-input-bg px-4 text-text"
                            style={{ fontFamily: Fonts.display, fontSize: 22 }}
                            value={customHoursInput}
                            onChangeText={setCustomHoursInput}
                            keyboardType="decimal-pad"
                            placeholder={`≥ ${minCustomT.toFixed(2)}`}
                            placeholderTextColor={Colors.textMuted}
                          />
                          <View className="px-4 items-center justify-center bg-surface border-l border-border min-w-[60px]">
                            <Text className="text-text-secondary text-md">小时</Text>
                          </View>
                        </View>
                        <View className="mt-2">
                          {customErrorText ? (
                            <View className="flex-row items-center gap-1.5">
                              <Ionicons
                                name="alert-circle"
                                size={16}
                                color={Colors.error}
                              />
                              <Text className="text-error font-mono text-sm leading-5">
                                {customErrorText}
                              </Text>
                            </View>
                          ) : (
                            <Text className="text-text-secondary text-sm leading-5">
                              最低允许值 {formatTime(minCustomT)}
                              {customHoursNumValid && !customHoursBelowMin && (
                                <Text className="text-success">
                                  {'  ·  '}
                                  将以 {formatTime(customHoursNum)} 启动
                                </Text>
                              )}
                            </Text>
                          )}
                        </View>
                      </View>
                    )}
                  </>
                )}
              </View>
            ) : (
              <View className="border border-hairline bg-surface rounded-md p-4 mb-8">
                <View className="flex-row items-center justify-between mb-2">
                  <Text className="text-text-muted text-sm">填写提示</Text>
                  <Ionicons
                    name="information-circle-outline"
                    size={18}
                    color={Colors.textMuted}
                  />
                </View>
                <Text className="text-text-secondary text-sm leading-5">
                  请填写下方 4 项基础参数，单击 “计算换油时间” 以计算硫含量降至 {S_LIMIT}% 所需理论时间。
                </Text>
              </View>
            )}

          {/* === 参数输入：计算完成后（非历史）隐藏，以结果为主视图 === */}
          {(!calcShown || readonly) && (
            <>
              <View className="flex-row items-center mb-4 opacity-80">
                <Ionicons name="options" size={16} color={Colors.textMuted} />
                <Text className="text-text-secondary font-mono-bold text-sm tracking-widest ml-2">基础参数录入</Text>
              </View>
              {PARAMS.map((p) => (
                <View key={p.key} className="mb-5">
                  <View className="flex-row items-center mb-2 gap-3">
                    <Text className="text-accent font-mono-bold text-lg">
                      {p.base}
                      {p.sub && (
                        <Text style={{ fontFamily: Fonts.mono, fontSize: 14 }}>
                          {p.sub}
                        </Text>
                      )}
                    </Text>
                    <Text className="flex-1 text-text text-sm">
                      {p.description}
                    </Text>
                  </View>
                  <View className="flex-row items-stretch border border-border rounded-md overflow-hidden">
                    <TextInput
                      className="flex-1 h-[58px] bg-input-bg px-4 text-text"
                       style={{ fontFamily: Fonts.display, fontSize: 22 }}
                      value={values[p.key]}
                      onChangeText={(t) => setValue(p.key, t)}
                      keyboardType="decimal-pad"
                      placeholder={readonly ? '—' : '请输入'}
                      placeholderTextColor={Colors.textMuted}
                      editable={!readonly}
                    />
                    <View className="px-4 items-center justify-center bg-surface border-l border-border min-w-[60px]">
                      <Text className="text-text-secondary text-md">{p.unit}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </>
          )}

          </View>
        </ScrollView>

        {/* === 底部按钮区：仅在新建模式下展示；计算前单按钮，计算后双按钮 === */}
        {!readonly && !keyboardVisible && (
          <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
            {calcShown ? (
              <View className="flex-row gap-2">
                <PressableScale
                  className="flex-row items-center justify-center gap-2 h-[56px] rounded-md border border-border-strong bg-surface px-4"
                  onPress={handleReturnToEdit}
                >
                  <Ionicons name="arrow-back" size={18} color={Colors.text} />
                  <Text className="font-display text-lg text-text">返回修改</Text>
                </PressableScale>
                <PressableScale
                  className="flex-1 flex-row items-center justify-center gap-2 h-[56px] rounded-md bg-accent"
                  onPress={handleBegin}
                >
                  <Ionicons name={editMode ? 'checkmark' : 'play'} size={18} color={Colors.onAccent} />
                  <Text className="font-display text-lg text-on-accent">
                    {editMode ? '保存' : '开始换油操作'}
                  </Text>
                </PressableScale>
              </View>
            ) : (
              <PressableScale
                className="flex-row items-center justify-center gap-2 h-[56px] rounded-md bg-accent"
                onPress={handleCalculate}
              >
                <Ionicons name="calculator" size={18} color={Colors.onAccent} />
                <Text className="font-display text-lg text-on-accent">
                  计算换油时间
                </Text>
              </PressableScale>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
