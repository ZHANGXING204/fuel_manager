/** @type {import('tailwindcss').Config} */
// 与 lib/theme.ts 镜像，修改时请同步两侧。
// 设计语言：Marine Engineering Console（船舶工程仪表盘）
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: '#0A0F14',
        surface: '#131820',
        'surface-light': '#1B232E',
        'surface-high': '#22303C',

        accent: '#3B98DD',
        'accent-dark': '#1F6BA8',
        'accent-muted': 'rgba(59,152,221,0.12)',

        amber: '#F0A500',
        'amber-muted': 'rgba(240,165,0,0.12)',

        text: '#E5E7EB',
        'text-secondary': '#94A3B0',
        'text-muted': '#5B6875',

        error: '#E0544A',
        success: '#3FB57E',
        warning: '#F0A500',

        border: '#1E2A36',
        'border-strong': '#2A3A4A',
        hairline: '#1A2330',
        'input-bg': '#0F151C',
      },
      fontSize: {
        xs: '12px',
        sm: '14px',
        md: '17px',
        lg: '20px',
        xl: '24px',
        '2xl': '32px',
        title: '42px',
      },
      borderRadius: {
        sm: '4px',
        md: '8px',
        lg: '12px',
      },
      fontFamily: {
        display: ['Manrope_700Bold'],
        'display-black': ['Manrope_800ExtraBold'],
        body: ['Manrope_400Regular'],
        'body-medium': ['Manrope_500Medium'],
        'body-semibold': ['Manrope_600SemiBold'],
        mono: ['JetBrainsMono_400Regular'],
        'mono-bold': ['JetBrainsMono_700Bold'],
      },
      letterSpacing: {
        widest: '0.18em',
      },
    },
  },
  plugins: [],
};
