import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import {
  canAccessNode,
  getFirstIncompleteNodeIndex,
  isSetupStageComplete,
} from '@/lib/changeover-progress';
import { formatTime } from '@/lib/data';
import {
  EQUIPMENT_CHECK_ITEMS,
  isInspectionComplete,
  type EquipmentCheckItem,
} from '@/lib/equipment-check';
import { loadSession, saveSession } from '@/lib/storage';
import { getHistoryById } from '@/lib/history';
import { Colors, Fonts } from '@/lib/theme';
import type { EquipmentInspection, Session } from '@/lib/types';
import { persistPhoto } from '@/lib/photos';
import { resolveUri } from '@/lib/vfs';
import { addTimestampWatermark } from '@/lib/watermark';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** 设备分组顺序 */
const EQUIPMENT_ORDER = [
  '燃油舱',
  '沉淀柜',
  '分油机',
  '日用柜',
  '三通阀',
  '滤器',
  '供应泵',
  '循环泵',
  '加热器',
  '精滤器',
  '高压泵',
  '主机',
] as const;

export default function StepsScreen() {
  const { showDialog } = useDialog();
  const { nodeIndex, historyId } = useLocalSearchParams<{
    nodeIndex?: string;
    historyId?: string;
  }>();
  const readOnly = !!historyId;
  const [session, setSession] = useState<Session | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [displayPhotoUri, setDisplayPhotoUri] = useState<string>();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleExitRef = useRef<() => void>(() => {});

  // 加载会话
  useFocusEffect(
    useCallback(() => {
      const load = historyId
        ? getHistoryById(historyId).then((record) =>
            record?.session ?? (record
              ? {
                  formulaParams: record.formulaParams,
                  createdAt: record.startedAt,
                  updatedAt: record.completedAt,
                  completed: true,
                }
              : null),
          )
        : loadSession();
      load.then((s) => {
        if (!s) {
          if (router.canGoBack()) router.back();
          else router.replace('/');
          return;
        }
        if (!readOnly && !isSetupStageComplete(s, 'fuelSystem')) {
          const route = !isSetupStageComplete(s, 'keyNodes')
            ? '/key-nodes'
            : '/fuel-system';
          router.replace(route);
          showDialog({
            title: '请先完成前一步',
            message: route === '/key-nodes'
              ? '请先完成关键节点设置。'
              : '请先完成燃油系统类型设置。',
          });
          return;
        }

        setSession(s);
        const requestedIndex = Number(nodeIndex);
        const maxIndex = (s.keyNodes?.names.length ?? 1) - 1;
        const firstIncomplete = readOnly ? 0 : getFirstIncompleteNodeIndex(s);
        const fallbackIndex = Math.min(firstIncomplete, Math.max(0, maxIndex));
        if (Number.isInteger(requestedIndex) && requestedIndex >= 0) {
          const targetIndex = Math.min(requestedIndex, Math.max(0, maxIndex));
          if (canAccessNode(s, targetIndex)) {
            setCurrentIdx(targetIndex);
          } else {
            setCurrentIdx(fallbackIndex);
            showDialog({
              title: '请按顺序填写',
              message: '完成前一个关键时间节点后，才能进入该节点。',
            });
          }
        } else {
          setCurrentIdx(fallbackIndex);
        }
      });
    }, [historyId, nodeIndex, readOnly, showDialog]),
  );

  useEffect(() => {
    let active = true;
    const uri = session?.bdnPhotoUri;
    const resolution = uri
      ? resolveUri(uri).catch(() => uri)
      : Promise.resolve(undefined);
    resolution.then((resolved) => {
      if (active) setDisplayPhotoUri(resolved);
    });
    return () => {
      active = false;
    };
  }, [session?.bdnPhotoUri]);

  // 处理返回按钮
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        handleExitRef.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const persistSession = (updated: Session) => {
    const draft = { ...updated, completed: false };
    setSession(draft);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveSession(draft);
    }, 300);
  };

  // 处理返回/退出
  const handleExit = () => {
    if (!session) return;
    if (readOnly) {
      if (router.canGoBack()) router.back();
      else router.replace('/');
      return;
    }
    const activeNodeName = session.keyNodes?.names[currentIdx];
    if (activeNodeName && session.inspectionCompletedAt?.[activeNodeName]) {
      if (router.canGoBack()) router.back();
      else router.replace('/');
      return;
    }
    saveSession(session);
    showDialog({
      title: '填写进度已保存',
      message: '你可以稍后继续填写。',
      buttons: [
        { text: '继续填写', style: 'cancel' },
        {
          text: '稍后填写',
          onPress: () => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          },
        },
      ],
    });
  };
  useEffect(() => {
    handleExitRef.current = handleExit;
  });

  if (!session) return null;

  const nodeNames = session.keyNodes?.names ?? [];
  const totalNodes = nodeNames.length;

  const currentNodeName = nodeNames[currentIdx] ?? `节点${currentIdx + 1}`;
  const inspection = session.inspections?.[currentNodeName];
  const bdnFilled = !!session.bdnPhotoUri;
  const submitted = !!session.inspectionCompletedAt?.[currentNodeName];
  const photoLocked = Object.keys(session.inspectionCompletedAt ?? {}).length > 0;

  const updateInspection = (patch: Partial<EquipmentInspection>) => {
    if (readOnly || submitted) return;
    const updated: Session = {
      ...session,
      inspections: {
        ...session.inspections,
        [currentNodeName]: {
          b1: inspection?.b1 ?? true,
          b2: inspection?.b2 ?? true,
          a2: inspection?.a2 ?? false,
          a3: inspection?.a3 ?? false,
          a4: inspection?.a4 ?? false,
          a5: inspection?.a5 ?? false,
          a6: inspection?.a6 ?? false,
          a7: inspection?.a7 ?? false,
          a8: inspection?.a8 ?? false,
          a9: inspection?.a9 ?? false,
          a10: inspection?.a10 ?? false,
          a11: inspection?.a11 ?? false,
          a12: inspection?.a12 ?? false,
          a20: inspection?.a20 ?? true,
          a21: inspection?.a21 ?? false,
          a22: inspection?.a22 ?? true,
          numericValues: { ...(inspection?.numericValues ?? {}) },
          choiceValues: { ...(inspection?.choiceValues ?? {}) },
          ...patch,
        },
      },
    };
    persistSession(updated);
  };

  // BDN 拍照（全程一次）
  const handleTakeBdnPhoto = async () => {
    if (readOnly || photoLocked) return;
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      showDialog({ title: '权限不足', message: '请允许应用访问相机以拍照' });
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const rawUri = result.assets[0].uri;
    const stamped = await addTimestampWatermark(rawUri);
    try {
      const stored = await persistPhoto(stamped, 'active/bdn-photo');
      persistSession({ ...session, bdnPhotoUri: stored });
      const resolved = await resolveUri(stored);
      setDisplayPhotoUri(resolved);
    } catch {
      showDialog({ title: '照片保存失败', message: '照片未能保存，请稍后重试。' });
    }
  };

  // 更新 choice 项
  const handleChoiceChange = (item: EquipmentCheckItem, option: string) => {
    if (readOnly || submitted) return;
    Haptics.selectionAsync();
    const withChoice = (patch: Partial<EquipmentInspection>) => ({
      ...patch,
      choiceValues: { ...(inspection?.choiceValues ?? {}), [item.key]: option },
    } as Partial<EquipmentInspection>);
    switch (item.key) {
      case 'b1':
        updateInspection(withChoice({ b1: option === '满足要求' }));
        break;
      case 'b2':
        updateInspection(withChoice({ b2: option === '无' }));
        break;
      case 'a20':
        updateInspection(withChoice({ a20: option === '是' }));
        break;
      case 'a21':
        updateInspection(withChoice({ a21: option === '较快' }));
        break;
      case 'a22':
        updateInspection(withChoice({ a22: option === '是' }));
        break;
      case 'a6':
        updateInspection(withChoice({ a6: option !== '正常' }));
        break;
      default: {
        // 选项含"正常"且选中 → 正常；选项含"否"且选中 → 无异常；其余视为异常
        const value =
          (option === '正常' && item.options?.includes('正常')) ||
          (option === '否' && item.options?.includes('否'))
            ? false
            : true;
        updateInspection(withChoice({ [item.key]: value } as Partial<EquipmentInspection>));
      }
    }
  };

  const choiceValueOf = (item: EquipmentCheckItem): string | undefined => {
    if (!inspection) return undefined;
    // 未实际选择时不返回默认值，避免所有控件初始状态错误高亮。
    return inspection.choiceValues?.[item.key];
  };

  // 更新数值项
  const handleNumericChange = (key: string, text: string) => {
    if (readOnly || submitted) return;
    updateInspection({
      numericValues: { ...(inspection?.numericValues ?? {}), [key]: text },
    } as Partial<EquipmentInspection>);
  };

  const handleDeviatedChange = (key: string, deviated: boolean) => {
    if (readOnly || submitted) return;
    Haptics.selectionAsync();
    updateInspection({
      [key]: deviated,
      choiceValues: {
        ...(inspection?.choiceValues ?? {}),
        [key]: deviated ? '偏离' : '正常',
      },
    } as Partial<EquipmentInspection>);
  };

  const submitInspection = async () => {
    if (readOnly || submitted) return;
    const completedAt = new Date().toISOString();
    const updated: Session = {
      ...session,
      inspectionCompletedAt: {
        ...session.inspectionCompletedAt,
        [currentNodeName]: completedAt,
      },
      completed: currentIdx === totalNodes - 1,
    };
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSession(updated);
    await saveSession(updated);
    showDialog({
      title: '提交成功',
      message: '当前节点的设备检查记录已提交，提交后不能修改。',
      buttons: [
        {
          text: '返回',
          onPress: () => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          },
        },
      ],
    });
  };

  const handleSubmit = () => {
    if (submitted) return;
    if (!isInspectionComplete(inspection, bdnFilled)) {
      showDialog({
        title: '检查项目未完成',
        message: '请完整填写当前节点的所有检查项目后再提交。',
      });
      return;
    }
    showDialog({
      title: '确认提交？',
      message: '提交后当前节点的设备检查记录将不能修改。',
      buttons: [
        { text: '取消', style: 'cancel' },
        { text: '确认提交', onPress: submitInspection },
      ],
    });
  };

  const currentComplete = isInspectionComplete(inspection, bdnFilled);

  // 按设备分组渲染
  const grouped = EQUIPMENT_ORDER.map((equipment) => ({
    equipment,
    items: EQUIPMENT_CHECK_ITEMS.filter((i) => i.equipment === equipment),
  })).filter((g) => g.items.length > 0);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title={readOnly ? '历史设备检查记录' : '设备检查记录'} onExit={handleExit} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-3 pb-8"
        keyboardShouldPersistTaps="handled"
      >
        {/* 当前节点头部 */}
        <View className="py-2 mb-3">
          <Text
            className="text-text font-display-black"
            style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.5 }}
          >
            {currentNodeName}
          </Text>
          <Text className="text-text-secondary text-sm mt-1 leading-5">
            节点时间：{formatTime(session.keyNodes?.times[currentIdx] ?? 0)}
          </Text>
          {(submitted || readOnly) && (
            <View className="flex-row items-center mt-2">
              <Ionicons name="lock-closed" size={14} color={Colors.success} />
              <Text className="text-success text-xs ml-1.5">已提交，仅供查看</Text>
            </View>
          )}
        </View>
        <View className="border-t border-border-strong mb-4" />

        {/* 设备检查表 */}
        {grouped.map((group) => (
          <View key={group.equipment} className="mb-5">
            <View className="flex-row items-center mb-2">
              <Ionicons name="hardware-chip-outline" size={15} color={Colors.textMuted} />
              <Text className="text-text-secondary font-mono-bold text-sm tracking-widest ml-2">
                {group.equipment}
              </Text>
              <View className="h-[1px] flex-1 bg-border-strong ml-3" />
            </View>
            {group.items.map((item) => (
              <View key={item.key} className="mb-3">
                <View className="flex-row items-start mb-1.5">
                  <Text className="flex-1 text-text text-sm leading-5">
                    {item.item}
                  </Text>
                  {item.note && (
                    <Text className="text-text-muted font-mono text-[10px] ml-2">
                      {item.note}
                    </Text>
                  )}
                </View>
                {renderItem(item)}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>

      {/* 底部按钮 */}
      <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        <PressableScale
          className={`flex-row items-center justify-center gap-2 h-[56px] rounded-sm ${
            readOnly || submitted
              ? 'bg-surface-light'
              : currentComplete
                ? 'bg-accent'
                : 'bg-surface-light'
          }`}
          onPress={handleSubmit}
          disabled={readOnly || submitted || !currentComplete}
        >
          <Text className={`font-display text-lg ${
            readOnly || submitted || !currentComplete ? 'text-text-muted' : 'text-background'
          }`}>
            {readOnly || submitted ? '已提交' : '提交'}
          </Text>
          <Ionicons
            name={readOnly || submitted ? 'lock-closed' : 'checkmark'}
            size={20}
            color={readOnly || submitted || !currentComplete ? Colors.textMuted : Colors.background}
          />
        </PressableScale>
      </View>
    </SafeAreaView>
  );

  function renderItem(item: EquipmentCheckItem) {
    if (item.inputType === 'photo') {
      return renderBdnPhoto();
    }
    if (item.inputType === 'numeric') {
      return renderNumeric(item);
    }
    return renderChoice(item);
  }

  function renderBdnPhoto() {
    return (
      <View>
        <View className="flex-row items-center gap-3">
          {bdnFilled ? (
            <>
              <Pressable
                onPress={() => {
                  if (!session?.bdnPhotoUri) return;
                   router.push({
                     pathname: '/image-viewer' as never,
                     params: historyId
                       ? { historyId }
                       : { uri: session.bdnPhotoUri },
                   });
                }}
                accessibilityLabel="查看 BDN 燃油信息照片"
              >
                <Image
                   source={{ uri: displayPhotoUri }}
                  style={{ width: 72, height: 72, borderRadius: 6 }}
                  contentFit="cover"
                />
              </Pressable>
              {!photoLocked && !readOnly && (
                <Pressable
                  onPress={handleTakeBdnPhoto}
                  className="flex-row items-center gap-1.5 px-3 py-2 rounded-sm border border-border bg-surface"
                >
                  <Ionicons name="refresh" size={14} color={Colors.textSecondary} />
                  <Text className="text-text-secondary text-xs">重新拍摄</Text>
                </Pressable>
              )}
            </>
          ) : readOnly ? (
            <View className="flex-row items-center h-[52px] px-4 rounded-sm border border-border bg-surface">
              <Ionicons name="image-outline" size={18} color={Colors.textMuted} />
              <Text className="text-text-muted text-sm ml-2">未上传 BDN 燃油信息照片</Text>
            </View>
          ) : (
            <PressableScale
              className="flex-row items-center justify-center gap-2 h-[52px] flex-1 rounded-sm border border-border-strong bg-input-bg"
              onPress={handleTakeBdnPhoto}
            >
              <Ionicons name="camera" size={18} color={Colors.accent} />
              <Text className="text-text text-sm">拍摄 BDN 燃油信息</Text>
            </PressableScale>
          )}
        </View>
      </View>
    );
  }

  function renderChoice(item: EquipmentCheckItem) {
    const current = choiceValueOf(item);
    return (
      <View className="gap-2">
        {item.options?.map((opt) => {
          const active = current === opt;
          return (
            <Pressable
              key={opt}
              onPress={() => handleChoiceChange(item, opt)}
              disabled={readOnly || submitted}
              className={`w-full flex-row items-center px-4 py-3 rounded-sm border ${
                active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
              } ${submitted ? 'opacity-80' : ''}`}
            >
              <Ionicons
                name={active ? 'radio-button-on' : 'radio-button-off'}
                size={19}
                color={active ? Colors.accent : Colors.textMuted}
              />
              <Text
                className={`text-sm ml-3 ${
                  active ? 'text-accent font-semibold' : 'text-text-secondary'
                }`}
              >
                {opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  function renderNumeric(item: EquipmentCheckItem) {
    const value = inspection?.numericValues?.[item.key] ?? '';
    const deviationChoice = inspection?.choiceValues?.[item.key];
    return (
      <View>
        <View className="flex-row items-stretch border border-border rounded-sm overflow-hidden">
          <TextInput
            className="flex-1 h-[50px] bg-input-bg px-4 text-text"
            style={{ fontFamily: Fonts.display, fontSize: 18 }}
            value={value}
            onChangeText={(t) => handleNumericChange(item.key, t)}
            editable={!readOnly && !submitted}
            keyboardType="decimal-pad"
            placeholder="请输入"
            placeholderTextColor={Colors.textMuted}
          />
          {item.unit && (
            <View className="px-3 items-center justify-center bg-surface border-l border-border min-w-[56px]">
              <Text className="text-text-secondary text-sm">{item.unit}</Text>
            </View>
          )}
        </View>
        <View className="mt-2 gap-2">
          <Text className="text-text-muted text-xs">是否偏离正常值</Text>
          {(['正常', '偏离'] as const).map((opt) => {
            const active = deviationChoice === opt;
            return (
              <Pressable
                key={opt}
                onPress={() => handleDeviatedChange(item.key, opt === '偏离')}
                disabled={readOnly || submitted}
                className={`w-full flex-row items-center px-4 py-3 rounded-sm border ${
                  active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
                } ${submitted ? 'opacity-80' : ''}`}
              >
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={19}
                  color={active ? Colors.accent : Colors.textMuted}
                />
                <Text
                  className={`text-sm ml-3 ${
                    active ? 'text-accent font-semibold' : 'text-text-secondary'
                  }`}
                >
                  {opt}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }
}
