import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { Colors, Fonts } from '@/lib/theme';

export type DatePickerMode = 'date' | 'datetime' | 'month';

interface DatePickerInputProps {
  value: string;
  mode: DatePickerMode;
  editable?: boolean;
  onChange: (value: string) => void;
  /** 设备配置页的输入框较矮，使用紧凑高度。 */
  compact?: boolean;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function parseDateValue(value: string, mode: DatePickerMode): Date {
  const text = value.trim();
  if (!text) return new Date();
  if (mode === 'month') {
    const full = text.match(/^(\d{4})-(\d{1,2})/);
    if (full) return new Date(Number(full[1]), Number(full[2]) - 1, 1);
    const yearOnly = text.match(/^(\d{4})$/);
    if (yearOnly) return new Date(Number(yearOnly[1]), 0, 1);
    return new Date();
  }
  const dateTime = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/);
  if (dateTime) {
    return new Date(
      Number(dateTime[1]),
      Number(dateTime[2]) - 1,
      Number(dateTime[3]),
      Number(dateTime[4]),
      Number(dateTime[5]),
    );
  }
  const dateOnly = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }
  return new Date();
}

export function formatDateValue(date: Date, mode: DatePickerMode): string {
  const datePart = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  if (mode === 'month') return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
  if (mode === 'date') return datePart;
  return `${datePart} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export default function DatePickerInput({
  value,
  mode,
  editable = true,
  onChange,
  compact = false,
}: DatePickerInputProps) {
  const [iosOpen, setIosOpen] = useState(false);
  const [iosDraft, setIosDraft] = useState(new Date());
  const placeholder = mode === 'datetime'
    ? '请选择日期时间'
    : mode === 'month'
      ? '请选择年月'
      : '请选择日期';
  const heightClass = compact ? 'h-[44px]' : 'h-[52px]';

  const openPicker = () => {
    if (!editable) return;
    const initial = parseDateValue(value, mode);
    if (Platform.OS === 'android') {
      if (mode === 'datetime') {
        DateTimePickerAndroid.open({
          value: initial,
          mode: 'date',
          onValueChange: (_event, selectedDate) => {
            if (!selectedDate) return;
            const datePart = selectedDate;
            DateTimePickerAndroid.open({
              value: new Date(
                datePart.getFullYear(),
                datePart.getMonth(),
                datePart.getDate(),
                initial.getHours(),
                initial.getMinutes(),
              ),
              mode: 'time',
              is24Hour: true,
              onValueChange: (_timeEvent, selectedTime) => {
                if (!selectedTime) return;
                const combined = new Date(
                  datePart.getFullYear(),
                  datePart.getMonth(),
                  datePart.getDate(),
                  selectedTime.getHours(),
                  selectedTime.getMinutes(),
                );
                onChange(formatDateValue(combined, 'datetime'));
              },
            });
          },
        });
      } else {
        DateTimePickerAndroid.open({
          value: initial,
          mode: 'date',
          onValueChange: (_event, selectedDate) => {
            if (!selectedDate) return;
            onChange(formatDateValue(selectedDate, mode));
          },
        });
      }
      return;
    }

    setIosDraft(initial);
    setIosOpen(true);
  };

  return (
    <>
      <Pressable
        onPress={openPicker}
        disabled={!editable}
        className={`flex-row items-center ${heightClass} border border-border rounded-md px-4 ${
          editable ? 'bg-input-bg' : 'bg-surface-light opacity-80'
        }`}
      >
        <Text
          className={`flex-1 ${value ? 'text-text' : 'text-text-muted'}`}
          style={{ fontFamily: Fonts.bodyMedium, fontSize: compact ? 15 : 16 }}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={Colors.textSecondary} />
      </Pressable>
      {Platform.OS === 'ios' ? (
        <Modal
          visible={iosOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIosOpen(false)}
        >
          <View className="flex-1 bg-black/30 items-center justify-center px-6">
            <View className="w-full max-w-[420px] bg-surface rounded-md p-4">
              <DateTimePicker
                value={iosDraft}
                mode={mode === 'date' || mode === 'month' ? 'date' : 'datetime'}
                display="spinner"
                onChange={(_event, selected) => {
                  if (selected) setIosDraft(selected);
                }}
              />
              <View className="flex-row gap-2 mt-3">
                <Pressable
                  onPress={() => setIosOpen(false)}
                  className="flex-1 h-[48px] items-center justify-center rounded-md border border-border bg-surface-light"
                >
                  <Text className="text-text-secondary">取消</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    onChange(formatDateValue(iosDraft, mode));
                    setIosOpen(false);
                  }}
                  className="flex-1 h-[48px] items-center justify-center rounded-md bg-accent"
                >
                  <Text className="text-on-accent">确定</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}
