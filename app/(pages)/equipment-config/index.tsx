import PageHeader from '@/components/PageHeader';
import PressableScale from '@/components/PressableScale';
import {
  loadEquipmentCatalog,
  preparationSafety,
  saveEquipmentCatalog,
  type EquipmentRecord,
} from '@/lib/equipment-catalog';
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
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    loadEquipmentCatalog().then(setRows);
  }, []);

  const safety = preparationSafety(rows);

  const update = (id: string, patch: Partial<EquipmentRecord>) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleSave = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await saveEquipmentCatalog(rows);
    setEditing(false);
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader
        title="设备配置"
        onExit={() => {
          if (editing) handleSave();
          router.back();
        }}
      />
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-2 pb-8" keyboardShouldPersistTaps="handled">
        <Text className="text-text font-display-black text-2xl">燃油系统与主机</Text>
        <Text className="text-text-secondary text-sm mt-2 leading-5">
          填写本船已有设备的正常参数和当前状态。没有的设备留空。
        </Text>
        <Text className="text-text text-sm mt-4">
          准备阶段安全评估：{safety}
        </Text>
        <Text className="text-text-muted text-xs mt-1 leading-5">
          已填设备全部正常为正常，出现异常为严重。
        </Text>
        {rows.map((row) => (
          <View key={row.id} className="mt-5 pt-4 border-t border-hairline">
            <Text className="text-text font-display text-md">{row.name}</Text>
            <View className="flex-row gap-2 mt-3">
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
            <Field
              label="型号/规格"
              value={row.spec}
              editing={editing}
              onChange={(spec) => update(row.id, { spec })}
            />
            <Field
              label="设定值"
              value={row.setpoint}
              editing={editing}
              onChange={(setpoint) => update(row.id, { setpoint })}
            />
            <View className="mt-3">
              <Text className="text-text-secondary text-xs mb-1">参数单位</Text>
              <Text className="text-text text-sm">{row.unit || '—'}</Text>
            </View>
            <Field
              label="最近检修"
              value={row.lastService}
              editing={editing}
              onChange={(lastService) => update(row.id, { lastService })}
            />
            <Field
              label="备注"
              value={row.remark}
              editing={editing}
              onChange={(remark) => update(row.id, { remark })}
            />
          </View>
        ))}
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
  onChange,
}: {
  label: string;
  value: string;
  editing: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <View className="mt-3">
      <Text className="text-text-secondary text-xs mb-1">{label}</Text>
      {editing ? (
        <TextInput
          className="h-[44px] border border-border rounded-sm bg-input-bg px-3 text-text"
          style={{ fontFamily: Fonts.body, fontSize: 15 }}
          value={value}
          onChangeText={onChange}
        />
      ) : (
        <Text className="text-text text-sm">{value.trim() || '—'}</Text>
      )}
    </View>
  );
}
