/**
 * 设计语言：Marine Engineering Console
 * 灵感来源于船舶机舱控制室的工程仪表盘。
 *
 * 配色原则：
 * - 深石墨黑底 + 微冷色偏，区分层级靠 hairline 而非大块色差
 * - 双信号色制：深海蓝 (info/action) + 灯塔琥珀 (warning/active 标识)
 * - 工程绿 / 信号红保持哑光，避免霓虹感
 *
 * 凡需在非 className 场景（Animated style、原生组件 props、Ionicons color 等）
 * 使用色值，统一从此处 import；与 tailwind.config.js 同步维护。
 */
export const Colors = {
  background: '#0A0F14',
  surface: '#131820',
  surfaceLight: '#1B232E',
  surfaceHigh: '#22303C',

  accent: '#3B98DD',
  accentDark: '#1F6BA8',
  accentMuted: 'rgba(59,152,221,0.12)',

  amber: '#F0A500',
  amberMuted: 'rgba(240,165,0,0.12)',

  text: '#E5E7EB',
  textSecondary: '#94A3B0',
  textMuted: '#5B6875',

  error: '#E0544A',
  success: '#3FB57E',
  warning: '#F0A500',

  border: '#1E2A36',
  borderStrong: '#2A3A4A',
  hairline: '#1A2330',
  inputBg: '#0F151C',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const FontSize = {
  xs: 12,
  sm: 14,
  md: 17,
  lg: 20,
  xl: 24,
  xxl: 32,
  title: 42,
};

export const BorderRadius = {
  sm: 4,
  md: 8,
  lg: 12,
};

export const ButtonHeight = {
  md: 56,
  lg: 64,
};

export const Fonts = {
  display: 'Manrope_700Bold',
  displayBlack: 'Manrope_800ExtraBold',
  body: 'Manrope_400Regular',
  bodyMedium: 'Manrope_500Medium',
  bodySemibold: 'Manrope_600SemiBold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
};
