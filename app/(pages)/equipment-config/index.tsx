import DatePickerInput, { type DatePickerMode } from '@/components/DatePickerInput';
import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import {
  deriveFuelSystemSelection,
  EXTRA_FUEL_QUESTIONS,
  isTemperatureConfigVisible,
  isValveConfigVisible,
  loadEquipmentCatalog,
  loadExtraFuelAnswers,
  preparationSafety,
  saveEquipmentCatalog,
  saveExtraFuelAnswers,
  type EquipmentRecord,
  type ExtraFuelAnswers,
} from '@/lib/equipment-catalog';
import { loadSession, saveSession } from '@/lib/storage';
import { Colors, Fonts } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * 燃油系统和主机的设备配置。资料可留到下一航次，没有的设备可以不填。
 */
export default function EquipmentConfigScreen() {
  const [rows, setRows] = useState<EquipmentRecord[]>([]);
  const [extraAnswers, setExtraAnswers] = useState<ExtraFuelAnswers>({});
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    Promise.all([loadEquipmentCatalog(), loadExtraFuelAnswers()]).then(
      ([catalog, extra]) => {
        setRows(catalog);
        setExtraAnswers(extra);
      },
    );
  }, []);

  const safety = preparationSafety(rows);

  const update = (id: string, patch: Partial<EquipmentRecord>) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const setExtraAnswer = (key: string, value: boolean) => {
    if (!editing) return;
    setExtraAnswers((current) => ({
      ...current,
      [key]: current[key] === value ? undefined : value,
    }));
  };

  const handleSave = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await Promise.all([saveEquipmentCatalog(rows), saveExtraFuelAnswers(extraAnswers)]);
    // 设备安装状态和自动化能力会推导本轮燃油系统类别，保存后同步到当前会话。
    const session = await loadSession();
    if (session) {
      await saveSession({
        ...session,
        fuelSystem: deriveFuelSystemSelection(rows, extraAnswers),
      });
    }
    setEditing(false);
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader
        title="机舱燃油+动力系统配置"
        onExit={() => {
          if (editing) handleSave();
          router.back();
        }}
      />
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-2 pb-8" keyboardShouldPersistTaps="handled">
        <Text className="text-text font-display-black text-2xl">燃油系统与主机</Text>
        <Text className="text-text-secondary text-sm mt-2 leading-5">
          填写本船已有设备的正常参数和当前状态。没有的设备留空。这些资料可以留存，亦可修改完善。
        </Text>
        <Text className="text-text text-sm mt-4">
          准备阶段安全评估：{safety}
        </Text>
        <Text className="text-text-muted text-xs mt-1 leading-5">
          全部正常的安全等级为“正常”，只要有一项出现异常则安全等级为“高风险”。
        </Text>
        {rows.map((row) => {
          const setpointLabel = `${row.setpointLabel || '设定值'}${
            row.unit ? `（${row.unit}）` : ''
          }${row.setpointRequired ? ' *' : ''}`;
          const hasQuestion = !!row.question;
          const isValveRow = row.id === 'valve';
          const isTempRow = row.id === 'heater' || row.id === 'cooler';
          // 三通阀：只有没有自动燃油转换控制系统时才填写。
          // 加热器/冷却器：有自动温控时隐藏填写区。
          const expanded = isValveRow
            ? isValveConfigVisible(row)
            : isTempRow
              ? isTemperatureConfigVisible(extraAnswers)
              : !hasQuestion || row.installed;
          const collapsedText = isValveRow
            ? '已配备自动燃油转换控制系统，无需填写三通阀。'
            : isTempRow
              ? '已配备自动温控系统，无需填写。'
              : '本船没有该设备，无需填写。';
          return (
          <View key={row.id} className="mt-5 pt-4 border-t border-hairline">
            <Text className="text-text font-display text-md">{row.name}</Text>
            {hasQuestion ? (
              <View className="mt-3">
                <Text className="text-text-secondary text-xs mb-1">{row.question}</Text>
                <View className="flex-row gap-2">
                  {[true, false].map((value) => {
                    const active = row.installed === value;
                    return (
                      <PressableScale
                        key={String(value)}
                        disabled={!editing}
                        onPress={() => update(row.id, { installed: value })}
                        className={`px-3 py-2 rounded-sm border ${
                          active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
                        }`}
                      >
                        <Text className={`text-sm ${active ? 'text-accent' : 'text-text-secondary'}`}>
                          {value ? '是' : '否'}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            ) : null}
            {expanded ? (
              <>
                {row.id === 'sensor' ? (
                  <View className="flex-row gap-2">
                    <View className="flex-1">
                      <Field
                        label="温度设定值（℃）"
                        value={row.temperatureSetpoint ?? ''}
                        editing={editing}
                        onChange={(temperatureSetpoint) => update(row.id, { temperatureSetpoint })}
                      />
                    </View>
                    <View className="flex-1">
                      <Field
                        label="压力设定值（MPa）"
                        value={row.pressureSetpoint ?? ''}
                        editing={editing}
                        onChange={(pressureSetpoint) => update(row.id, { pressureSetpoint })}
                      />
                    </View>
                    <View className="flex-1">
                      <Field
                        label="黏度设定值（cSt）"
                        value={row.viscositySetpoint ?? ''}
                        editing={editing}
                        onChange={(viscositySetpoint) => update(row.id, { viscositySetpoint })}
                      />
                    </View>
                  </View>
                ) : (
                  <>
                    <Field
                      label="型号/规格"
                      value={row.spec}
                      editing={editing}
                      onChange={(spec) => update(row.id, { spec })}
                    />
                    <Field
                      label={setpointLabel}
                      value={row.setpoint}
                      editing={editing}
                      onChange={(setpoint) => update(row.id, { setpoint })}
                    />
                  </>
                )}
                <Field
                  label="最近检修时间"
                  value={row.lastService}
                  editing={editing}
                  mode="date"
                  onChange={(lastService) => update(row.id, { lastService })}
                />
                <Field
                  label="备注"
                  value={row.remark}
                  editing={editing}
                  onChange={(remark) => update(row.id, { remark })}
                />
                <View className="flex-row gap-2 mt-4">
                  {(['正常', '异常'] as const).map((status) => {
                    const active = row.status === status;
                    return (
                      <PressableScale
                        key={status}
                        disabled={!editing}
                        onPress={() => update(row.id, { status: active ? '' : status })}
                        className={`px-3 py-2 rounded-sm border ${
                          active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
                        }`}
                      >
                        <Text className={`text-sm ${active ? 'text-accent' : 'text-text-secondary'}`}>{status}</Text>
                      </PressableScale>
                    );
                  })}
                </View>
              </>
            ) : (
              <Text className="text-text-muted text-xs mt-3">{collapsedText}</Text>
            )}
          </View>
          );
        })}
        <View className="mt-6 pt-5 border-t border-hairline">
          <Text className="text-text font-display text-md">燃油系统自动化能力</Text>
          {EXTRA_FUEL_QUESTIONS.map((question) => {
            const answer = extraAnswers[question.key];
            return (
              <View key={question.key} className="mt-3">
                <Text className="text-text-secondary text-xs mb-1">{question.label}</Text>
                <View className="flex-row gap-2">
                  {[true, false].map((value) => {
                    const active = answer === value;
                    return (
                      <PressableScale
                        key={String(value)}
                        disabled={!editing}
                        onPress={() => setExtraAnswer(question.key, value)}
                        className={`px-3 py-2 rounded-sm border ${
                          active ? 'border-accent bg-accent-muted' : 'border-border bg-surface'
                        }`}
                      >
                        <Text className={`text-sm ${active ? 'text-accent' : 'text-text-secondary'}`}>
                          {value ? '是' : '否'}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View className="px-4 pt-3 pb-2 border-t border-hairline bg-background">
        <PressableScale
          className="flex-row items-center justify-center gap-2 h-[56px] rounded-md bg-accent"
          onPress={editing ? handleSave : () => setEditing(true)}
        >
          <Ionicons name={editing ? 'checkmark' : 'create-outline'} size={18} color={Colors.onAccent} />
          <Text className="font-display text-lg text-on-accent">{editing ? '保存' : '编辑配置'}</Text>
        </PressableScale>
      </View>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  editing,
  mode,
  onChange,
}: {
  label: string;
  value: string;
  editing: boolean;
  mode?: DatePickerMode;
  onChange: (value: string) => void;
}) {
  return (
    <View className="mt-3">
      <Text className="text-text-secondary text-xs mb-1">{label}</Text>
      {editing ? (
        mode ? (
          <DatePickerInput value={value} mode={mode} compact onChange={onChange} />
        ) : (
          <TextInput
            className="h-[44px] border border-border rounded-sm bg-input-bg px-3 text-text"
            style={{ fontFamily: Fonts.body, fontSize: 15 }}
            value={value}
            onChangeText={onChange}
          />
        )
      ) : (
        <Text className="text-text text-sm">{value.trim() || '—'}</Text>
      )}
    </View>
  );
}
