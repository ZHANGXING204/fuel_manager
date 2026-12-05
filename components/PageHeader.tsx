
import { Colors } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  Text,
  View,
} from 'react-native';

interface Props {
  title: string;
  onExit?: () => void;
  onMenu?: () => void;
}

/**
 * 页面头部组件，用于显示页面标题和（可选的）返回按钮。
 * 不传 onExit 时隐藏返回按钮，适用于 Tab 页等无上级页面的场景。
 * @param title 页面标题
 * @param onExit 返回按钮点击回调
 * @returns 页面头部组件
 */
export default function PageHeader({ title, onExit, onMenu }: Props) {
    return (<View className="flex-row items-center px-4 mb-2">
    {onExit ? (
      <Pressable onPress={onExit} className="p-2 -ml-2" hitSlop={12}>
        <Ionicons name="arrow-back" size={22} color={Colors.text} />
      </Pressable>
    ) : (
      <View className="w-9" />
    )}
    <Text className="text-text text-md font-display-black">
        {title}
    </Text>
    {onMenu ? (
      <Pressable onPress={onMenu} className="p-2 ml-auto -mr-2" hitSlop={12}>
        <Ionicons name="ellipsis-horizontal" size={22} color={Colors.text} />
      </Pressable>
    ) : null}
  </View>)
}
