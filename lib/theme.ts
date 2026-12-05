/**
 * 浅色工作台。船舱灯光偏暗，页面用浅灰底和白卡片，避免整屏发黑。
 * 主操作使用常见应用的蓝色，按钮文字为白色。
 *
 * 凡需在非 className 场景（Animated style、原生组件 props、Ionicons color 等）
 * 使用色值，统一从此处 import；与 tailwind.config.js 同步维护。
 */
export const Colors = {
  background: '#F3F5F8',
  surface: '#FFFFFF',
  surfaceLight: '#EEF2F6',
  surfaceHigh: '#E4EAF1',

  accent: '#1677FF',
  accentDark: '#0E5FD4',
  accentMuted: 'rgba(22,119,255,0.10)',
  onAccent: '#FFFFFF',

  amber: '#C4840A',
  amberMuted: 'rgba(196,132,10,0.12)',

  text: '#1C2430',
  textSecondary: '#526170',
  textMuted: '#6B7785',

  error: '#D64545',
  success: '#1F8F5F',
  warning: '#C4840A',

  border: '#E1E7EE',
  borderStrong: '#CDD5DF',
  hairline: '#E6EBF1',
  inputBg: '#FFFFFF',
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
