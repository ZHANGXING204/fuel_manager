import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import {
  canAccessNode,
  dateAfterHours,
  getFirstIncompleteNodeIndex,
  isSetupStageComplete,
} from '@/lib/changeover-progress';
import { formatDateTimeShort, formatTime } from '@/lib/data';
import {
  applyDerivedFlags,
  assessNodeRiskDisplay,
  computeDeviation,
  DEVIATION_SPECS,
  EQUIPMENT_CHECK_ITEMS,
  getSessionCheckItems,
  getPreviousNodeRisk,
  isInspectionComplete,
  isPreviousRiskAnswerMissing,
  RISK_RANK_LABEL,
  type DeviationResult,
  type EquipmentCheckItem,
  type NodeRiskAssessment,
} from '@/lib/equipment-check';
import { loadEquipmentCatalog, type EquipmentRecord } from '@/lib/equipment-catalog';
import { loadSession, saveSession } from '@/lib/storage';
import { getHistoryById } from '@/lib/history';
import { Colors, Fonts } from '@/lib/theme';
import type {
  BdnExtractedField,
  DataSource,
  EquipmentInspection,
  Session,
  StageRecord,
} from '@/lib/types';
import { scanBdnFuelInfo } from '@/lib/bdn-scan';
import { describeSulfur, judgeSulfur, SULFUR_LIMIT, type SulfurCheck } from '@/lib/fuel-compliance';
import { persistPhoto } from '@/lib/photos';
import { resolveUri } from '@/lib/vfs';
import { addTimestampWatermark } from '@/lib/watermark';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** 需要从设备配置取设定值的检查项（偏差项）。 */
const REFERENCE_SOURCES = [
  ...Object.entries(DEVIATION_SPECS).map(([key, spec]) => ({
    key,
    referenceFrom: spec.referenceFrom,
  })),
  ...EQUIPMENT_CHECK_ITEMS
    .filter((item) => item.plain && item.referenceFrom)
    .map((item) => ({ key: item.key, referenceFrom: item.referenceFrom })),
];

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
  '传感器',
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
  const [bdnScanning, setBdnScanning] = useState(false);
  const [equipment, setEquipment] = useState<EquipmentRecord[]>([]);
  // 当前时间放在 state 里，由定时器更新，避免在渲染过程中调用 Date.now()。
  const [now, setNow] = useState(0);
  // 用户点过的输入框即使在空白状态也不再标红（提交时仍由完整度校验拦截）。
  const [touchedState, setTouchedState] = useState<{ index: number; keys: Set<string> }>({
    index: currentIdx,
    keys: new Set(),
  });
  const touchedKeys = touchedState.index === currentIdx ? touchedState.keys : new Set<string>();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef = useRef<Session | null>(null);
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
        if (!readOnly && !isSetupStageComplete(s, 'keyNodes')) {
          router.replace('/key-nodes');
          showDialog({
            title: '请先完成前一步',
            message: '请先完成关键节点设置。',
          });
          return;
        }

        sessionRef.current = s;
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

  // 参考值来自设备配置的设定值（FOTK_T / SW_T1 等），没配置时留空由船员填。
  useFocusEffect(
    useCallback(() => {
      loadEquipmentCatalog().then(setEquipment);
    }, []),
  );

  // 距计划节点时间的倒计时需要当前时间，放到 state 里按分钟刷新。
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
    }, []),
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  /**
   * 进入节点时把设备配置里的设定值落成本节点的参考值快照。
   * 未提交的节点每次都按当前配置刷新，保证界面显示与风险判定用的是同一个值；
   * 已提交的节点不再改动，历史记录保留当时的阈值。
   * 设备配置没填设定值的项保持空白，绝不悄悄当成正常。
   */
  useEffect(() => {
    if (readOnly || equipment.length === 0) return;
    const current = sessionRef.current;
    if (!current) return;
    const nodeName = current.keyNodes?.names?.[currentIdx];
    if (!nodeName) return;
    if (current.inspectionCompletedAt?.[nodeName]) return;
    const source = current.inspections?.[nodeName];
    const nextReference: Record<string, string> = { ...(source?.referenceValues ?? {}) };
    let changed = false;
    const visibleKeys = new Set(getSessionCheckItems(current).map((item) => item.key));
    for (const { key, referenceFrom } of REFERENCE_SOURCES) {
      if (!referenceFrom) continue;
      // 被设备配置隐藏的检查项不写入参考值。
      if (!visibleKeys.has(key)) continue;
      const setpoint = (equipment.find((item) => item.id === referenceFrom)?.setpoint ?? '').trim();
      if ((nextReference[key] ?? '') === setpoint) continue;
      if (setpoint) nextReference[key] = setpoint;
      else delete nextReference[key];
      changed = true;
    }
    if (!changed) return;
    const base = source ?? {
      b1: true, b2: true, a2: false, a3: false, a4: false, a5: false, a6: false,
      a7: false, a8: false, a9: false, a10: false, a11: false, a12: false,
      a20: true, a21: false, a22: true, a19: false,
      numericValues: {}, choiceValues: {},
    };
    const seeded = applyDerivedFlags({ ...base, referenceValues: nextReference });
    const next: Session = {
      ...current,
      inspections: { ...current.inspections, [nodeName]: seeded },
    };
    sessionRef.current = next;
    setSession(next);
    saveSession({ ...next, completed: false });
  }, [equipment, currentIdx, readOnly, session?.createdAt]);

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
    sessionRef.current = draft;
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
  // 硫含量判定只看 BDN 照片上识别出的那一项，其他检测项不参与。
  // 没扫描时也给出结论对象，界面上显示「未扫描到对应数据」，而不是整块消失。
  const bdnVerdict = judgeSulfur(session.bdnExtracted ?? []);
  const bdnScanned = bdnFilled && !!session.bdnExtracted?.length;

  const updateInspection = (patch: Partial<EquipmentInspection>) => {
    const current = sessionRef.current;
    if (!current || readOnly || submitted) return;
    const currentInspection = current.inspections?.[currentNodeName];
    const merged: EquipmentInspection = {
      b1: currentInspection?.b1 ?? true,
      b2: currentInspection?.b2 ?? true,
      a2: currentInspection?.a2 ?? false,
      a3: currentInspection?.a3 ?? false,
      a4: currentInspection?.a4 ?? false,
      a5: currentInspection?.a5 ?? false,
      a6: currentInspection?.a6 ?? false,
      a7: currentInspection?.a7 ?? false,
      a8: currentInspection?.a8 ?? false,
      a9: currentInspection?.a9 ?? false,
      a10: currentInspection?.a10 ?? false,
      a11: currentInspection?.a11 ?? false,
      a12: currentInspection?.a12 ?? false,
      a20: currentInspection?.a20 ?? true,
      a21: currentInspection?.a21 ?? false,
      a22: currentInspection?.a22 ?? true,
      a19: currentInspection?.a19 ?? false,
      numericValues: { ...(currentInspection?.numericValues ?? {}) },
      choiceValues: { ...(currentInspection?.choiceValues ?? {}) },
      referenceValues: { ...(currentInspection?.referenceValues ?? {}) },
      ...patch,
    };
    // 参考值可能来自设备配置而没存进本节点，先落盘再算，
    // 否则公式拿不到正常值，结论会退化成“未判定”。
    merged.referenceValues = {
      ...merged.referenceValues,
      ...(patch.referenceValues ?? {}),
    };
    const visibleKeys = new Set(getSessionCheckItems(current).map((item) => item.key));
    for (const { key, referenceFrom } of REFERENCE_SOURCES) {
      if (!visibleKeys.has(key)) continue;
      const stored = (merged.referenceValues[key] ?? '').trim();
      if (stored) continue;
      if (!referenceFrom) continue;
      const setpoint = equipment.find((item) => item.id === referenceFrom)?.setpoint ?? '';
      if (setpoint.trim()) merged.referenceValues[key] = setpoint.trim();
    }
    // 偏差项（a3 出口温度、a20 三通阀温度等）由公式定结论，
    // 不依赖船员手点“正常/偏离”。
    const updated: Session = {
      ...current,
      inspections: {
        ...current.inspections,
        [currentNodeName]: applyDerivedFlags(merged),
      },
    };
    persistSession(updated);
  };

  const stage = session.stageRecords?.[currentNodeName];
  const setStage = (patch: Partial<StageRecord>) => {
    const current = sessionRef.current;
    if (!current || readOnly || submitted) return;
    persistSession({
      ...current,
      stageRecords: {
        ...current.stageRecords,
        [currentNodeName]: { ...current.stageRecords?.[currentNodeName], ...patch },
      },
    });
  };
  const previousRisk = getPreviousNodeRisk(session, currentNodeName);
  const previousRiskAnswer = typeof stage?.prevRiskResolved === 'boolean'
    ? stage.prevRiskResolved
    : undefined;
  const previousAnswerMissing = isPreviousRiskAnswerMissing(session, currentNodeName);
  const setPreviousRiskResolved = (value: boolean) => {
    if (readOnly || submitted) return;
    Haptics.selectionAsync();
    setStage({ prevRiskResolved: value });
  };
  const plannedAt = dateAfterHours(session.createdAt, session.keyNodes?.times[currentIdx] ?? 0);
  // now 为 0 表示时间还没同步，此时不显示倒计时，避免出现负数或离谱的时长。
  const remainHours = now > 0 ? (plannedAt.getTime() - now) / 3600000 : null;

  const mergeSession = (patch: Partial<Session>) => {
    const prev = sessionRef.current;
    if (!prev) return;
    persistSession({ ...prev, ...patch });
  };

  // BDN 拍照（全程一次）。拍完后抽出燃油信息并判定硫含量合规性。
  const handleTakeBdnPhoto = async () => {
    if (readOnly || photoLocked || bdnScanning) return;
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      showDialog({ title: '权限不足', message: '请允许应用访问相机以拍照' });
      return;
    }
    // 合格证/BDN 表格字很小，压缩会明显降低识别率，这里用最高质量。
    const result = await ImagePicker.launchCameraAsync({
      quality: 1,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const rawUri = result.assets[0].uri;
    const stamped = await addTimestampWatermark(rawUri);
    try {
      const stored = await persistPhoto(stamped, 'active/bdn-photo');
      mergeSession({ bdnPhotoUri: stored, bdnExtracted: undefined });
      const resolved = await resolveUri(stored);
      setDisplayPhotoUri(resolved);
      setBdnScanning(true);
      try {
        const fields = await scanBdnFuelInfo(rawUri);
        applyBdnSulfur(fields, stored);
      } catch {
        // 照片已经保存。识别失败时不打断录入，b1 保持未判定。
      } finally {
        setBdnScanning(false);
      }
    } catch {
      showDialog({ title: '照片保存失败', message: '照片未能保存，请稍后重试。' });
    }
  };

  /**
   * 用识别到的硫含量判定 b1。
   * 文档规定 BDN 不满足要求时 b1 = 0（一票否决），所以这里：
   * 硫含量 ≤ 限值 → b1 = true；超限 → b1 = false；
   * 没读到硫含量 → 不判定，b1 保持原值，由提交闸口拦截。
   */
  const applyBdnSulfur = (fields: BdnExtractedField[], storedUri: string) => {
    const check = judgeSulfur(fields);
    const patch: Partial<EquipmentInspection> = {};
    if (check.verdict === '合格') patch.b1 = true;
    else if (check.verdict === '不合格') patch.b1 = false;
    mergeSession({ bdnPhotoUri: storedUri, bdnExtracted: fields });
    if (Object.keys(patch).length > 0) {
      updateInspection(patch);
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

  /**
   * 偏差项的参考值只从设备配置的设定值来（日用柜 FOTK_T、三通阀 SW_T1）。
   * 检查页不允许手填阈值，缺配置时引导到设备配置里维护。
   * 历史记录用当时落盘的参考值，避免设备配置改动后回溯失真。
   */
  /**
   * 偏差项的参考值只从设备配置的设定值来（日用柜 FOTK_T、三通阀 SW_T1）。
   * 检查页不允许手填阈值，缺配置时引导到设备配置里维护。
   * 历史记录用当时落盘的参考值，避免设备配置改动后回溯失真。
   */
  const referenceValueOf = (key: string): string => {
    const stored = (inspection?.referenceValues?.[key] ?? '').trim();
    if (readOnly) return stored;
    const fromEquipment = REFERENCE_SOURCES.find((source) => source.key === key)?.referenceFrom;
    if (!fromEquipment) return stored;
    // 现场检查一律以设备配置为准，配置被清空就应显示未配置，
    // 不能回退到旧快照，否则会让人以为阈值还在。
    return equipment.find((item) => item.id === fromEquipment)?.setpoint ?? '';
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
    const current = sessionRef.current ?? session;
    const updated: Session = {
      ...current,
      inspectionCompletedAt: {
        ...current.inspectionCompletedAt,
        [currentNodeName]: completedAt,
      },
      completed: currentIdx === totalNodes - 1,
    };
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    sessionRef.current = updated;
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
    if (isPreviousRiskAnswerMissing(sessionRef.current ?? session, currentNodeName)) {
      showDialog({
        title: '上一节点风险未确认',
        message: '请先在页面上方选择上一节点风险是否已解除/处理。',
      });
      return;
    }
    if (unresolvedDeviations.length > 0) {
      showDialog({
        title: '正常值未配置',
        message: `以下项缺少正常值，无法判定是否偏离：${unresolvedDeviations
          .map((key) => DEVIATION_SPECS[key]?.measuredLabel ?? key)
          .join('、')}。请先到「设置 → 机舱燃油+动力系统配置」填写对应设定值。`,
        buttons: [
          { text: '取消', style: 'cancel' },
          {
            text: '去机舱燃油+动力系统配置',
            onPress: () => router.push('/equipment-config' as never),
          },
        ],
      });
      return;
    }
    if (!isInspectionComplete(inspection, bdnFilled, sessionRef.current ?? session)) {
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

  /**
   * 已填实测值但缺正常值的偏差项。
   * 缺正常值就没有判定依据，不能按正常放过去，所以在提交闸口拦住。
   * 这里不改进 isInspectionComplete，避免历史记录被判成未完成。
   */
  const unresolvedDeviations = getSessionCheckItems(session)
    .filter((item) => item.deviation)
    .map((item) => item.key)
    .filter(
      (key) =>
        (inspection?.numericValues?.[key] ?? '').trim() !== ''
        && referenceValueOf(key).trim() === '',
    );

  const currentComplete = isInspectionComplete(inspection, bdnFilled, session)
    && unresolvedDeviations.length === 0
    // 旧记录里已提交的节点没有该确认字段，仍按原自动逻辑展示；未提交节点必须确认。
    && (submitted || !previousAnswerMissing);

  // 按设备分组渲染。三通阀、加热器项已按设备配置过滤。
  const visibleItems = getSessionCheckItems(session);
  const grouped = EQUIPMENT_ORDER
    .map((name) => ({
      equipment: name,
      items: visibleItems.filter((i) => i.equipment === name),
    }))
    .filter((g) => g.items.length > 0);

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
            {remainHours === null
              ? ` · 计划时间 ${formatDateTimeShort(plannedAt)}`
              : remainHours >= 0
                ? ` · 距计划时间还有 ${formatTime(remainHours)}`
                : ` · 已超过计划时间 ${formatTime(-remainHours)}`}
          </Text>
          {(submitted || readOnly) && (
            <View className="flex-row items-center mt-2">
              <Ionicons name="lock-closed" size={14} color={Colors.success} />
              <Text className="text-success text-xs ml-1.5">已提交，仅供查看</Text>
            </View>
          )}
        </View>
        <View className="border-t border-border-strong mb-4" />

        {previousRisk ? (
          <View className="mb-4 rounded-md border border-warning bg-amber-muted px-4 py-4">
            <Text className="text-warning font-display text-md">上一节点风险处理</Text>
            <Text className="text-text text-sm mt-2 leading-5">
              上一节点「{previousRisk.nodeName}」：{RISK_RANK_LABEL[previousRisk.assessment.rank]}
              （安全评价：{previousRisk.assessment.safetyLevel}）
            </Text>
            <Text className="text-text-secondary text-sm mt-1 leading-5">
              {previousRisk.assessment.factors.length > 0
                ? `风险因素：${previousRisk.assessment.factors
                    .map((factor) => factor.title)
                    .join('；')}`
                : '上一节点因前置风险未解决被判为高风险。'}
            </Text>
            <Text className="text-text text-sm mt-3">上一节点风险是否已解除/处理？</Text>
            <View className="flex-row gap-2 mt-2">
              {([
                { value: true, label: '是，已解除/处理' },
                { value: false, label: '否，未解除/处理' },
              ] as const).map((option) => {
                const active = previousRiskAnswer === option.value;
                return (
                  <Pressable
                    key={option.label}
                    disabled={readOnly || submitted}
                    onPress={() => setPreviousRiskResolved(option.value)}
                    className={`flex-1 items-center justify-center min-h-[44px] rounded-sm border px-3 py-2 ${
                      active ? 'border-accent bg-accent' : 'border-border bg-surface'
                    }`}
                  >
                    <Text
                      className={`text-sm ${
                        active ? 'text-on-accent font-semibold' : 'text-text-secondary'
                      }`}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text className="text-text-muted text-xs mt-2 leading-5">
              选择“是”并提交后，上一节点在应用内显示为正常/已解除；导出记录仍保留对应阶段的原始风险警告。选择“否”则上一节点保持原风险等级。
            </Text>
          </View>
        ) : null}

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

        <StageSection
          stage={stage}
          locked={readOnly || submitted}
          assessment={currentComplete ? assessNodeRiskDisplay(session, currentNodeName) : null}
          onChange={setStage}
        />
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
            readOnly || submitted || !currentComplete ? 'text-text-muted' : 'text-on-accent'
          }`}>
            {readOnly || submitted ? '已提交' : '提交'}
          </Text>
          <Ionicons
            name={readOnly || submitted ? 'lock-closed' : 'checkmark'}
            size={20}
            color={readOnly || submitted || !currentComplete ? Colors.textMuted : Colors.onAccent}
          />
        </PressableScale>
      </View>
    </SafeAreaView>
  );

  function renderItem(item: EquipmentCheckItem) {
    if (item.inputType === 'photo') {
      return renderBdnPhoto();
    }
    // 带 ±% 的比较项：填实测值和正常值，结论由公式给出。
    if (item.deviation) {
      return renderDeviation(item);
    }
    if (item.plain) {
      return renderPlainNumeric(item);
    }
    if (item.inputType === 'numeric') {
      return renderNumeric(item);
    }
    return renderChoice(item);
  }

  function markTouched(key: string) {
    setTouchedState((previous) => {
      const base = previous.index === currentIdx ? previous.keys : new Set<string>();
      if (base.has(key)) {
        return previous.index === currentIdx ? previous : { index: currentIdx, keys: base };
      }
      const next = new Set(base);
      next.add(key);
      return { index: currentIdx, keys: next };
    });
  }

  function emptyRed(key: string, empty: boolean): boolean {
    return !readOnly && !submitted && empty && !touchedKeys.has(key);
  }

  /**
   * 偏差项录入：只需填实测值，正常值从设备配置自动带入并只读。
   * 文档要求不要在表里自行设定阈值，所以这里不允许手改参考值。
   */
  function renderDeviation(item: EquipmentCheckItem) {
    const spec = DEVIATION_SPECS[item.key];
    const measured = inspection?.numericValues?.[item.key] ?? '';
    const reference = referenceValueOf(item.key);
    const result: DeviationResult | null = computeDeviation(item.key, measured, reference);
    const missingReference = reference.trim() === '';
    const red = emptyRed(item.key, measured.trim() === '');

    return (
      <View>
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Text className="text-text-muted text-xs mb-1">{spec?.measuredLabel ?? '实测值'}</Text>
            <View className={`flex-row items-stretch border rounded-sm overflow-hidden ${
              red ? 'border-error' : 'border-border'
            }`}>
              <TextInput
                className="flex-1 h-[50px] bg-input-bg px-3 text-text"
                style={{ fontFamily: Fonts.display, fontSize: 18 }}
                value={measured}
                onChangeText={(t) => handleNumericChange(item.key, t)}
                editable={!readOnly && !submitted}
                onFocus={() => markTouched(item.key)}
                keyboardType="decimal-pad"
                placeholder="请输入"
                placeholderTextColor={Colors.textMuted}
              />
              {item.unit && (
                <View className="px-2 items-center justify-center bg-surface border-l border-border min-w-[48px]">
                  <Text className="text-text-secondary text-sm">{item.unit}</Text>
                </View>
              )}
            </View>
          </View>
          <View className="flex-1">
            <View className="flex-row items-center mb-1">
              <Text className="text-text-muted text-xs flex-1" numberOfLines={1}>
                {spec?.referenceLabel ?? '正常值'}
              </Text>
              <Ionicons name="lock-closed" size={10} color={Colors.textMuted} />
            </View>
            <View
              className={`flex-row items-stretch border rounded-sm overflow-hidden ${
                missingReference ? 'border-warning bg-amber-muted' : 'border-border bg-surface-light'
              }`}
            >
              <View className="flex-1 h-[50px] px-3 justify-center">
                <Text
                  className="text-text"
                  style={{ fontFamily: Fonts.display, fontSize: 18 }}
                >
                  {missingReference ? '未配置' : reference}
                </Text>
              </View>
              {item.unit && !missingReference && (
                <View className="px-2 items-center justify-center bg-surface border-l border-border min-w-[48px]">
                  <Text className="text-text-secondary text-sm">{item.unit}</Text>
                </View>
              )}
            </View>
          </View>
        </View>
        {result ? (
          <View
            className={`mt-2 px-3 py-2 rounded-sm border ${
              result.deviated ? 'border-error bg-error/5' : 'border-success bg-success/5'
            }`}
          >
            <Text className={`text-sm ${result.deviated ? 'text-error' : 'text-success'}`}>
              {result.deviated ? '偏离' : '正常'} · 偏差 {result.percent > 0 ? '+' : ''}
              {result.percent.toFixed(1)}%（容许 ±{result.tolerancePercent}%）
            </Text>
          </View>
        ) : missingReference ? (
          !readOnly && !submitted ? (
            <Pressable
              onPress={() => router.push('/equipment-config' as never)}
              className="mt-2 flex-row items-start gap-2 px-3 py-2 rounded-sm border border-warning bg-amber-muted"
            >
              <Ionicons
                name="construct-outline"
                size={14}
                color={Colors.warning}
                style={{ marginTop: 2 }}
              />
              <Text className="flex-1 text-warning text-xs leading-5">
                正常值未配置，无法判定。点击前往「设置 → 机舱燃油+动力系统配置」填写设定值。
              </Text>
            </Pressable>
          ) : (
            <View className="mt-2 px-3 py-2 rounded-sm border border-warning bg-amber-muted">
              <Text className="text-warning text-xs leading-5">
                正常值未配置，无法判定。请到「设置 → 机舱燃油+动力系统配置」填写设定值。
              </Text>
            </View>
          )
        ) : (
          <Text className="text-text-muted text-xs mt-2 leading-5">
            填写实测值后自动判定。
          </Text>
        )}
      </View>
    );
  }

  function renderBdnPhoto() {
    const red = emptyRed('b1', !bdnFilled);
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
                  disabled={bdnScanning}
                  className="flex-row items-center gap-1.5 px-3 py-2 rounded-sm border border-border bg-surface"
                >
                  {bdnScanning ? (
                    <ActivityIndicator size="small" color={Colors.textSecondary} />
                  ) : (
                    <Ionicons name="refresh" size={14} color={Colors.textSecondary} />
                  )}
                  <Text className="text-text-secondary text-xs">{bdnScanning ? '正在提取' : '重新拍摄'}</Text>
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
              className={`flex-row items-center justify-center gap-2 h-[52px] flex-1 rounded-sm border bg-input-bg ${
                red ? 'border-error' : 'border-border-strong'
              }`}
              onPress={() => {
                markTouched('b1');
                void handleTakeBdnPhoto();
              }}
              disabled={bdnScanning}
            >
              {bdnScanning ? (
                <ActivityIndicator size="small" color={Colors.accent} />
              ) : (
                <Ionicons name="camera" size={18} color={Colors.accent} />
              )}
              <Text className="text-text text-sm">{bdnScanning ? '正在提取' : '拍摄 BDN 燃油信息'}</Text>
            </PressableScale>
          )}
        </View>
        <BdnSulfurLine check={bdnVerdict} scanned={bdnScanned} />
      </View>
    );
  }

  function renderChoice(item: EquipmentCheckItem) {
    const current = choiceValueOf(item);
    const red = emptyRed(item.key, current === undefined);
    return (
      <View className={`gap-2 rounded-sm border ${
        red ? 'border-error p-2' : 'border-transparent'
      }`}>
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
    const red = emptyRed(item.key, value.trim() === '');
    return (
      <View>
        <View className={`flex-row items-stretch border rounded-sm overflow-hidden ${
          red ? 'border-error' : 'border-border'
        }`}>
          <TextInput
            className="flex-1 h-[50px] bg-input-bg px-4 text-text"
            style={{ fontFamily: Fonts.display, fontSize: 18 }}
            value={value}
            onChangeText={(t) => handleNumericChange(item.key, t)}
            editable={!readOnly && !submitted}
            onFocus={() => markTouched(item.key)}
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

  function renderPlainNumeric(item: EquipmentCheckItem) {
    const value = inspection?.numericValues?.[item.key] ?? '';
    const red = emptyRed(item.key, value.trim() === '');
    const measuredCell = (
      <View className="flex-1">
        {item.referenceFrom ? (
          <Text className="text-text-muted text-xs mb-1">
            {item.measuredLabel ?? '实测值'}
          </Text>
        ) : null}
        <View className={`flex-1 flex-row items-stretch border rounded-sm overflow-hidden ${
          red ? 'border-error' : 'border-border'
        }`}>
          <TextInput
            className="flex-1 h-[50px] bg-input-bg px-4 text-text"
            style={{ fontFamily: Fonts.display, fontSize: 18 }}
            value={value}
            onChangeText={(t) => handleNumericChange(item.key, t)}
            editable={!readOnly && !submitted}
            onFocus={() => markTouched(item.key)}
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
      </View>
    );
    if (!item.referenceFrom) {
      return <View className="flex-row items-stretch">{measuredCell}</View>;
    }
    const reference = referenceValueOf(item.key);
    const missingReference = reference.trim() === '';
    return (
      <View className="flex-row gap-2">
        {measuredCell}
        <View className="flex-1">
          <View className="flex-row items-center mb-1">
            <Text className="text-text-muted text-xs flex-1" numberOfLines={1}>
              {item.referenceLabel ?? '设定值'}
            </Text>
            <Ionicons name="lock-closed" size={10} color={Colors.textMuted} />
          </View>
          <View
            className={`flex-row items-stretch border rounded-sm overflow-hidden ${
              missingReference ? 'border-warning bg-amber-muted' : 'border-border bg-surface-light'
            }`}
          >
            <View className="flex-1 h-[50px] px-3 justify-center">
              <Text
                className="text-text"
                style={{ fontFamily: Fonts.display, fontSize: 18 }}
              >
                {missingReference ? '未配置' : reference}
              </Text>
            </View>
            {item.unit && !missingReference && (
              <View className="px-2 items-center justify-center bg-surface border-l border-border min-w-[48px]">
                <Text className="text-text-secondary text-sm">{item.unit}</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }
}

const DATA_SOURCES: DataSource[] = ['自动采集', '仪表实测', '人工记录', '估算', '缺失'];
const RANK_COLOR = { low: Colors.success, medium: Colors.warning, high: Colors.error };

/**
 * BDN 硫含量判定结果。
 * 只显示硫含量这一项的结论，其余识别到的燃油信息不参与判定。
 * 没扫描或没读到硫含量时，明确显示「未扫描到对应数据」，不猜结论。
 */
function BdnSulfurLine({ check, scanned }: { check: SulfurCheck; scanned: boolean }) {
  const ok = check.verdict === '合格';
  const bad = check.verdict === '不合格';
  const color = ok ? Colors.success : bad ? Colors.error : Colors.textMuted;
  const icon = ok ? 'checkmark-circle' : bad ? 'alert-circle' : 'remove-circle-outline';

  return (
    <View
      className="flex-row items-start mt-3 px-3 py-2 rounded-sm border"
      style={{
        borderColor: ok ? Colors.success : bad ? Colors.error : Colors.border,
        backgroundColor: ok ? 'rgba(31,143,95,0.08)' : bad ? 'rgba(214,69,69,0.08)' : Colors.surfaceLight,
      }}
    >
      <Ionicons name={icon} size={16} color={color} style={{ marginTop: 1 }} />
      <View className="flex-1 ml-2">
        <Text className="text-sm font-semibold" style={{ color }}>
          {ok ? '硫含量合格' : bad ? '硫含量不合格' : '未扫描到对应数据'}
        </Text>
        <Text className="text-text-secondary text-xs mt-1 leading-5">
          {ok || bad
            ? describeSulfur(check)
            : scanned
              ? `BDN 照片里没有读到硫含量这一项，无法判定。限值 ≤${SULFUR_LIMIT}。`
              : `还没有识别到硫含量。拍摄 BDN 燃油信息照片后自动判定，限值 ≤${SULFUR_LIMIT}。`}
        </Text>
        {bad ? (
          <Text className="text-error text-xs mt-1 leading-5">
            按文档要求，BDN 不满足要求时本节点风险按否决处理，请上报船长。
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function StageSection({
  stage,
  locked,
  assessment,
  onChange,
}: {
  stage: StageRecord | undefined;
  locked: boolean;
  assessment: NodeRiskAssessment | null;
  onChange: (patch: Partial<StageRecord>) => void;
}) {
  const selectedSources = Array.isArray(stage?.dataSource)
    ? stage.dataSource
    : stage?.dataSource
      ? [stage.dataSource]
      : [];
  const missingDataSource = selectedSources.includes('缺失');
  return (
    <View className="mb-2">
      <View className="flex-row items-center mb-2">
        <Ionicons name="alert-circle-outline" size={15} color={Colors.textMuted} />
        <Text className="text-text-secondary font-mono-bold text-sm tracking-widest ml-2">
          阶段记录
        </Text>
        <View className="h-[1px] flex-1 bg-border-strong ml-3" />
      </View>
      <Text className="text-text text-sm mb-2">数据来源</Text>
      <ChipRow
        options={DATA_SOURCES}
        values={selectedSources}
        locked={locked}
        onChange={(dataSource) => onChange({ dataSource })}
      />
      {missingDataSource ? (
        <Text className="text-text-muted text-xs mt-2 leading-5">
          缺失数据不能按正常处理。
        </Text>
      ) : null}
      <Text className="text-text text-sm mt-4 mb-2">本阶段事件</Text>
      <TextInput
        className="min-h-[88px] border border-border rounded-sm bg-input-bg px-4 py-3 text-text"
        style={{ fontFamily: Fonts.body, fontSize: 15, textAlignVertical: 'top' }}
        editable={!locked}
        multiline
        value={stage?.events ?? ''}
        onChangeText={(events) => onChange({ events })}
        placeholder="换油、阀门、滤器、报警、故障和处置"
        placeholderTextColor={Colors.textMuted}
      />
      {assessment ? (
        <View className="mt-4 rounded-sm border border-border bg-surface px-4 py-3">
          <Text className="text-text-muted text-xs">本阶段风险等级</Text>
          <Text
            className="font-display text-lg mt-1"
            style={{ color: RANK_COLOR[assessment.rank] }}
          >
            {assessment.resolved ? '已解除' : RISK_RANK_LABEL[assessment.rank]} · {assessment.safetyLevel}
          </Text>
          <Text className="text-text-secondary text-sm mt-3">可能的危险</Text>
          <Text className="text-text text-sm mt-1 leading-5">{assessment.hazard}</Text>
          <Text className="text-text-secondary text-sm mt-3">预防或处置</Text>
          <Text className="text-text text-sm mt-1 leading-5">{assessment.measure}</Text>
          <Text className="text-text-muted text-xs mt-3 leading-5">
            上一节点故障：{assessment.previousFault} · 风险{assessment.closed}
          </Text>
        </View>
      ) : (
        <Text className="text-text-muted text-xs mt-4 leading-5">
          完成本节点检查后，系统给出风险等级。
        </Text>
      )}
    </View>
  );
}

function ChipRow<T extends string>({
  options,
  values,
  locked,
  onChange,
}: {
  options: readonly T[];
  values: readonly T[];
  locked: boolean;
  onChange: (value: T[]) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => {
        const active = values.includes(option);
        return (
          <Pressable
            key={option}
            disabled={locked}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(
                active
                  ? values.filter((item) => item !== option)
                  : [...values, option],
              );
            }}
            className={`px-3 py-2 rounded-sm border ${
              active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
            }`}
          >
            <Text className={`text-sm ${active ? 'text-accent' : 'text-text-secondary'}`}>
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
