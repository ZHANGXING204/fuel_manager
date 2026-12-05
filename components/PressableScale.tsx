import React, { useState } from 'react';
import { Pressable, PressableProps } from 'react-native';

interface Props extends Omit<PressableProps, 'style'> {
  pressedOpacity?: number;
  pressedScale?: number;
  className?: string;
}

/**
 * 按压时通过 inline object style 实现 opacity / scale 反馈。
 *
 * 关键约束：
 * 1. 不使用函数式 style={(state) => ...} —— 会与 NativeWind v4 css-interop
 *    对 Pressable 的包装在样式合并顺序上冲突，导致 className 解析后的样式
 *    覆盖掉 pressed 样式，按压无视觉变化。
 * 2. 不使用 NativeWind 的 active:* 伪类 —— 同样的 css-interop 渲染期解析
 *    曾在导航上下文初始化时引发 "Could not find a navigation context" 报错。
 * 3. className 通过 ...rest 直接透传给 Pressable（NativeWind 已内置注册）。
 */
export default function PressableScale({
  pressedOpacity = 0.7,
  pressedScale = 0.96,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const [pressed, setPressed] = useState(false);

  const overlay =
    pressed && !disabled
      ? { opacity: pressedOpacity, transform: [{ scale: pressedScale }] }
      : null;

  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      style={overlay}
    />
  );
}
