import { useDialog } from '@/components/DialogProvider';
import { clearAllHistory, loadHistory } from '@/lib/history';
import { clearAllData } from '@/lib/data-management';
import { loadVesselInfo } from '@/lib/vessel';
import { loadSession } from '@/lib/storage';
import { Colors } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SettingsScreen() {
  const { showDialog } = useDialog();
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const [historyCount, setHistoryCount] = useState(0);
  const [hasVesselInfo, setHasVesselInfo] = useState(false);
  const [hasActiveSession, setHasActiveSession] = useState(false);

  // 每次进入页面刷新历史条数，保证"清除"按钮文案/禁用状态正确
  useFocusEffect(
    useCallback(() => {
      Promise.all([loadHistory(), loadVesselInfo(), loadSession()]).then(([list, vessel, session]) => {
        setHistoryCount(list.length);
        setHasVesselInfo(vessel !== null);
        setHasActiveSession(session !== null);
      });
    }, []),
  );

  const handleGuide = () => {
    Haptics.selectionAsync();
    showDialog({
      title: '了解本应用',
      message: [
        '记录航次、船舶静态资料和燃油系统设备配置。这些资料可以留给下一航次再改。',
        '按航行计划设置关键节点：换油前、换油中、换油后，以及进江安全节点。节点不少于 6 个，并预置每个节点的时间。',
        '每个节点记录设备参数、数据来源和本阶段事件。缺失数据不能按正常处理。',
        '上一个节点的故障没有解决时，本节点按高风险提示，并给出处置方向。',
        '每个节点填写安全评价：正常、一般或严重，以及危险和预防措施。',
        '到理论结束时间后进入历史记录。记录表保留现有版式，供船员和船公司复盘。',
      ].join('\n'),
      buttons: [{ text: '知道了' }],
    });
  };

  const handleAbout = () => {
    Haptics.selectionAsync();
    showDialog({
      title: '关于船舶换油助手',
      message:
        '面向船员的低硫油换油作业辅助工具，提供理论计算、流程引导与记录归档。',
      buttons: [{ text: '知道了' }],
    });
  };

  const handleClearHistory = () => {
    if (historyCount === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showDialog({
      title: '清除全部历史记录',
      message: `将删除本机保存的 ${historyCount} 条换油记录及其关联图片，此操作不可撤销。`,
      buttons: [
        { text: '取消', style: 'cancel' },
        {
          text: '确认清除',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearAllHistory();
              setHistoryCount(0);
              Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
            } catch {
              showDialog({
                title: '清除失败',
                message: '历史记录未能完全清除，请稍后重试。',
              });
            }
          },
        },
      ],
    });
  };

  const handleClearAllData = () => {
    if (historyCount === 0 && !hasVesselInfo && !hasActiveSession) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showDialog({
      title: '清除所有数据',
      message: `将删除船舶基础信息、进行中的换油流程及其照片、${historyCount} 条换油历史记录及其关联图片，此操作不可撤销。`,
      buttons: [
        { text: '取消', style: 'cancel' },
        {
          text: '确认清除',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearAllData();
              setHistoryCount(0);
              setHasVesselInfo(false);
              setHasActiveSession(false);
              Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
            } catch {
              showDialog({
                title: '清除失败',
                message: '数据未能完全清除，请稍后重试。',
              });
            }
          },
        },
      ],
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <Text
        className="text-text font-display-black text-center px-4 pt-4 pb-4"
        style={{ fontSize: 20, lineHeight: 27, letterSpacing: -0.3 }}
      >
        设置
      </Text>

      <ScrollView className="flex-1" contentContainerClassName="pb-12">
        <Section title="船舶资料">
          <Row
            icon="boat-outline"
            label="船舶基础信息"
            chevron
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/vessel-info' as never);
            }}
          />
          <Row
            icon="construct-outline"
            label="设备配置"
            chevron
            onPress={() => {
              Haptics.selectionAsync();
              router.push('/equipment-config' as never);
            }}
          />
        </Section>

        <Section title="关于">
          <Row
            icon="book-outline"
            label="了解本应用"
            chevron
            onPress={handleGuide}
          />
          <Row icon="apps-outline" label="应用版本" value={appVersion} />
          <Row
            icon="information-circle-outline"
            label="关于本应用"
            chevron
            onPress={handleAbout}
          />
        </Section>

        <Section title="数据管理">
          <Row
            icon="trash-outline"
            label="清除全部历史记录"
            value={historyCount > 0 ? `${historyCount} 条` : '暂无'}
            chevron={historyCount > 0}
            danger={historyCount > 0}
            disabled={historyCount === 0}
            onPress={handleClearHistory}
          />
          <Row
            icon="trash-bin-outline"
            label="清除所有数据"
            value={historyCount > 0 || hasVesselInfo || hasActiveSession ? undefined : '暂无'}
            chevron={historyCount > 0 || hasVesselInfo || hasActiveSession}
            danger={historyCount > 0 || hasVesselInfo || hasActiveSession}
            disabled={historyCount === 0 && !hasVesselInfo && !hasActiveSession}
            onPress={handleClearAllData}
          />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

interface SectionProps {
  title: string;
  children: React.ReactNode;
}

/**
 * 设置页分组：顶部小字段标题 + 上下分割线包裹的行容器。
 */
function Section({ title, children }: SectionProps) {
  return (
    <View className="mt-6">
      <Text className="px-5 text-text font-mono-bold text-sm tracking-widest mb-2">
        {title}
      </Text>
      <View className="bg-surface border-y border-hairline">{children}</View>
    </View>
  );
}

interface RowProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value?: string;
  chevron?: boolean;
  mono?: boolean;
  /** 警示态：图标与标签使用错误色，用于破坏性动作 */
  danger?: boolean;
  /** 禁用态：降低透明度并拦截点击 */
  disabled?: boolean;
  onPress?: () => void;
}

/**
 * 设置项行：左侧图标 + 标签，右侧值或箭头；
 * 支持 danger / disabled 两种变体以表达"破坏性动作"与"无可执行状态"。
 */
function Row({
  icon,
  label,
  value,
  chevron,
  mono,
  danger,
  disabled,
  onPress,
}: RowProps) {
  const iconColor = danger ? Colors.error : Colors.textSecondary;
  const labelCls = danger ? 'text-error' : 'text-text';
  const valueCls = danger ? 'text-error' : 'text-text-secondary';

  const content = (
    <View
      className={`flex-row items-center px-5 py-4 border-b border-hairline ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      <Ionicons name={icon} size={18} color={iconColor} />
      <Text className={`${labelCls} text-md ml-3 flex-1`}>{label}</Text>
      {value !== undefined && (
        <Text className={`text-sm ${valueCls} ${mono ? 'font-mono' : ''}`} numberOfLines={1}>
          {value}
        </Text>
      )}
      {chevron && (
        <Ionicons
          name="chevron-forward"
          size={16}
          color={danger ? Colors.error : Colors.textMuted}
          style={{ marginLeft: 8 }}
        />
      )}
    </View>
  );

  if (!onPress || disabled) return content;
  return (
    <Pressable onPress={onPress} className="active:bg-surface">
      {content}
    </Pressable>
  );
}
