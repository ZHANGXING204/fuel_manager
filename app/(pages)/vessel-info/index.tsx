import { useDialog } from '@/components/DialogProvider';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import { Colors, Fonts } from '@/lib/theme';
import {
  EDITABLE_VESSEL_FIELDS,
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
}

const FIELDS: FieldMeta[] = [
  { key: 'shipName', label: '船名', editable: true },
  { key: 'imoNumber', label: 'IMO号', editable: true },
  { key: 'shipType', label: '船型', editable: true },
  { key: 'draft', label: '吃水', unit: 'm', editable: true },
  { key: 'deadweight', label: '载重吨', unit: 't', editable: true },
  { key: 'engineModel', label: '主机型号', editable: true },
  { key: 'nominalPower', label: '名义功率', unit: 'kW', editable: true },
  { key: 'minStableRpm', label: '当前主机最低稳定转速', unit: 'r/min', editable: true },
  { key: 'maxContinuousPower', label: '当前主机最大持续功率', unit: 'kW', editable: true },
  { key: 'asternResponseTime', label: '当前正常倒车响应时间', unit: 's', editable: true },
];

const EMPTY_VESSEL: VesselInfo = {
  shipName: '',
  imoNumber: '',
  shipType: '',
  draft: '',
  deadweight: '',
  engineModel: '',
  nominalPower: '',
  minStableRpm: '',
  maxContinuousPower: '',
  asternResponseTime: '',
};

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

  const handleSave = async () => {
    if (!editableValues) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await saveVesselInfo(values);
    setSavedValues(values);
    setEditing(false);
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
          await handleSave();
          if (!editableValues) return;
          router.back();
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
            {editing
              ? '请填写完整的船舶基础资料。'
              : '查看并维护本船的基础资料，用于换油作业参数评估。'}
          </Text>
        </View>
        <View className="border-t border-border-strong mb-6" />

        {FIELDS.map((field) => (
          <View key={field.key} className="mb-5">
            <View className="flex-row items-center mb-2">
              <Text className="flex-1 text-text text-sm">{field.label}</Text>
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
            {editing && field.editable ? (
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
                {field.unit && (
                  <View className="px-4 items-center justify-center bg-surface border-l border-border min-w-[64px]">
                    <Text className="text-text-secondary text-sm">{field.unit}</Text>
                  </View>
                )}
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
                {field.unit && values[field.key] !== '' && (
                  <Text className="text-text-secondary text-sm ml-3">
                    {field.unit}
                  </Text>
                )}
              </View>
            )}
          </View>
        ))}
      </ScrollView>

      <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        {editing ? (
          <View className="flex-row gap-2">
            <PressableScale
              className="flex-row items-center justify-center gap-2 h-[56px] rounded-md border border-border-strong bg-surface px-4"
              onPress={() => {
                Haptics.selectionAsync();
                setEditing(false);
              }}
            >
              <Ionicons name="close" size={18} color={Colors.text} />
              <Text className="font-display text-lg text-text">取消</Text>
            </PressableScale>
            <PressableScale
              className="flex-1 flex-row items-center justify-center gap-2 h-[56px] rounded-md bg-accent"
              onPress={handleSave}
              disabled={!editableValues}
            >
              <Ionicons name="checkmark" size={18} color={Colors.background} />
              <Text className="font-display text-lg text-background">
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
            <Ionicons name="create-outline" size={18} color={Colors.background} />
            <Text className="font-display text-lg text-background">
              {loaded ? '编辑信息' : '填写信息'}
            </Text>
          </PressableScale>
        )}
      </View>
    </SafeAreaView>
  );
}
