import { useDialog } from '@/components/DialogProvider';
import DatePickerInput, { type DatePickerMode } from '@/components/DatePickerInput';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { Colors, Fonts } from '@/lib/theme';
import {
  EDITABLE_VESSEL_FIELDS,
  EMPTY_VESSEL,
  loadVesselInfo,
  saveVesselInfo,
  type VesselInfo,
} from '@/lib/vessel';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface FieldMeta {
  key: keyof VesselInfo;
  label: string;
  unit?: string;
  editable: boolean;
  options?: string[];
  control?: DatePickerMode;
}

const REQUIRED_FIELDS = new Set<string>(EDITABLE_VESSEL_FIELDS);

const FIELDS: FieldMeta[] = [
  { key: 'recordNo', label: '记录编号（船名+年月日）', editable: true },
  { key: 'voyageRoute', label: '航次终点', editable: true },
  { key: 'ecaEntryPlan', label: '计划进入控制区时间', editable: true, control: 'datetime' },
  { key: 'plannedChangeover', label: '计划换油开始/完成时间', editable: true, control: 'datetime' },
  { key: 'changeoverLocation', label: '换油地点/水域', editable: true },
  {
    key: 'recorder',
    label: '记录人职务',
    editable: true,
    options: ['轮机长', '大管轮', '二管轮', '三管轮', '其他'],
  },
  { key: 'shipName', label: '船名', editable: true },
  { key: 'imoNumber', label: 'IMO 号', editable: true },
  { key: 'shipType', label: '船型', editable: true },
  { key: 'buildYear', label: '建造年份', editable: true, control: 'month' },
  { key: 'grossTonnage', label: '总吨', unit: 'GT', editable: true },
  { key: 'deadweight', label: '载重吨', unit: 't', editable: true },
  { key: 'shipLength', label: '船长', unit: 'm', editable: true },
  { key: 'shipBreadth', label: '船宽', unit: 'm', editable: true },
  { key: 'shipDepth', label: '型深', unit: 'm', editable: true },
  { key: 'draftBow', label: '艏吃水', unit: 'm', editable: true },
  { key: 'draftStern', label: '艉吃水', unit: 'm', editable: true },
  { key: 'draft', label: '平均吃水', unit: 'm', editable: true },
  { key: 'engineModel', label: '主机型号', editable: true },
  { key: 'engineForm', label: '主机型式', editable: true, options: ['二冲程低速', '四冲程中速'] },
  { key: 'nominalPower', label: '主机额定功率', unit: 'kW', editable: true },
  { key: 'minStableRpm', label: '当前主机最低稳定转速', unit: 'r/min', editable: true },
  { key: 'maxContinuousPower', label: '当前主机最大持续功率', unit: 'kW', editable: true },
  { key: 'fuelSystemStructure', label: '燃油系统结构', editable: true, options: ['单管', '双管', '其他'] },
  { key: 'changeoverControl', label: '转换控制方式', editable: true, options: ['手动', '自动', '半自动'] },
  { key: 'remarks', label: '特殊说明/既往故障', editable: true },
];

/**
 * 船舶基础信息查看 / 编辑页，所有字段均可编辑并持久化到本地。
 */
export default function VesselInfoScreen() {
  const { showDialog } = useDialog();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [loaded, setLoaded] = useState(false);
  const [values, setValues] = useState<VesselInfo>(EMPTY_VESSEL);
  const [savedValues, setSavedValues] = useState<VesselInfo>(EMPTY_VESSEL);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    (async () => {
      const info = await loadVesselInfo();
       if (info) {
         setValues(info);
         setSavedValues(info);
       }
       if (edit === '1') setEditing(true);
       setLoaded(true);
     })();
  }, [edit]);

  const setValue = (key: keyof VesselInfo, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
  };

  const editableValues = EDITABLE_VESSEL_FIELDS.reduce(
    (acc, key) => acc && values[key].trim() !== '',
    true,
  );
  const missingFields = FIELDS.filter(
    (field) => REQUIRED_FIELDS.has(field.key) && values[field.key].trim() === '',
  ).map((field) => `${field.label}${field.unit ? `（${field.unit}）` : ''}`);

  const handleSave = async (): Promise<boolean> => {
    if (!editableValues) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showDialog({
        title: '必填项未完成',
        message: `开始换油前需要填写以下项目：${missingFields.join('、')}`,
        buttons: [{ text: '知道了' }],
      });
      return false;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await saveVesselInfo(values);
      setSavedValues(values);
      setEditing(false);
      return true;
    } catch {
      showDialog({
        title: '保存失败',
        message: '船舶信息未能保存，请稍后重试。',
        buttons: [{ text: '知道了' }],
      });
      return false;
    }
  };

  const discardChangesAndExit = () => {
    setValues(savedValues);
    setEditing(false);
    router.back();
  };

  const hasChanges = editing && JSON.stringify(values) !== JSON.stringify(savedValues);

  const handleExit = () => {
    if (!hasChanges) {
      router.back();
      return;
    }
    showDialog({
      title: '保存船舶信息？',
      message: '船舶信息已修改，是否保存更改？',
      buttons: [
        { text: '继续编辑', style: 'cancel' },
        { text: '不保存', style: 'destructive', onPress: discardChangesAndExit },
        { text: '保存', onPress: async () => {
          const saved = await handleSave();
          if (saved) router.back();
        } },
      ],
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader
        title="船舶基础信息"
        onExit={handleExit}
      />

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
            船舶资料
          </Text>
          <Text className="text-text-secondary text-sm mt-1 leading-5">
            信息可保留，如需要，下一航次可修改。带 * 的项目在开始换油前必须填写。
          </Text>
        </View>
        <View className="border-t border-border-strong mb-6" />

        {FIELDS.map((field) => {
          const label = `${field.label}${field.unit ? `（${field.unit}）` : ''}${
            REQUIRED_FIELDS.has(field.key) ? ' *' : ''
          }`;
          return (
          <View key={field.key} className="mb-5">
            <View className="flex-row items-center mb-2">
              <Text className="flex-1 text-text text-sm">{label}</Text>
              {!field.editable && (
                <View className="flex-row items-center">
                  <Ionicons
                    name="lock-closed"
                    size={12}
                    color={Colors.textMuted}
                  />
                  <Text className="text-text-muted font-mono text-[10px] tracking-widest ml-1">
                    固定
                  </Text>
                </View>
              )}
            </View>
            {editing && field.editable && field.control ? (
              <DatePickerInput
                value={values[field.key]}
                mode={field.control}
                onChange={(value) => setValue(field.key, value)}
              />
            ) : editing && field.editable && field.options ? (
              <View className="flex-row flex-wrap gap-2">
                {field.options.map((option) => {
                  const active = values[field.key] === option;
                  return (
                    <PressableScale
                      key={option}
                      onPress={() => setValue(field.key, option)}
                      className={`px-3 py-2 rounded-sm border ${
                        active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
                      }`}
                    >
                      <Text className={`text-sm ${active ? 'text-accent' : 'text-text-secondary'}`}>
                        {option}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
            ) : editing && field.editable ? (
              <View className="flex-row items-stretch border border-border rounded-md overflow-hidden">
                <TextInput
                  className="flex-1 h-[52px] bg-input-bg px-4 text-text"
                  style={{ fontFamily: Fonts.bodyMedium, fontSize: 16 }}
                  value={values[field.key]}
                  onChangeText={(t) => setValue(field.key, t)}
                  keyboardType={field.unit ? 'decimal-pad' : 'default'}
                  placeholder="请输入"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
            ) : (
              <View className="flex-row items-center justify-between py-3 px-4 rounded-sm border border-border bg-input-bg min-h-[52px]">
                <Text
                  className={`flex-1 text-text ${
                    values[field.key] === '' ? 'text-text-muted' : ''
                  }`}
                  style={{ fontFamily: Fonts.bodyMedium, fontSize: 16 }}
                >
                  {values[field.key] === '' ? '—' : values[field.key]}
                </Text>
              </View>
            )}
          </View>
          );
        })}
      </ScrollView>

      <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        {editing ? (
          <View className="flex-row gap-2">
            <PressableScale
              className="flex-row items-center justify-center gap-2 h-[56px] rounded-md border border-border-strong bg-surface px-4"
              onPress={() => {
                Haptics.selectionAsync();
                setValues(savedValues);
                setEditing(false);
              }}
            >
              <Ionicons name="close" size={18} color={Colors.text} />
              <Text className="font-display text-lg text-text">取消</Text>
            </PressableScale>
            <PressableScale
              className="flex-1 flex-row items-center justify-center gap-2 h-[56px] rounded-md bg-accent"
              onPress={async () => {
                const saved = await handleSave();
                if (saved) router.back();
              }}
            >
              <Ionicons name="checkmark" size={18} color={Colors.onAccent} />
              <Text className="font-display text-lg text-on-accent">
                保存
              </Text>
            </PressableScale>
          </View>
        ) : (
          <PressableScale
            className="flex-row items-center justify-center gap-2 h-[56px] rounded-md bg-accent"
            onPress={() => {
              Haptics.selectionAsync();
              setEditing(true);
            }}
          >
            <Ionicons name="create-outline" size={18} color={Colors.onAccent} />
            <Text className="font-display text-lg text-on-accent">
              {loaded ? '编辑信息' : '填写信息'}
            </Text>
          </PressableScale>
        )}
      </View>
    </SafeAreaView>
  );
}
