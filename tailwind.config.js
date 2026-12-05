/** @type {import('tailwindcss').Config} */
// 与 lib/theme.ts 镜像，修改时请同步两侧。
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: '#F3F5F8',
        surface: '#FFFFFF',
        'surface-light': '#EEF2F6',
        'surface-high': '#E4EAF1',

        accent: '#1677FF',
        'accent-dark': '#0E5FD4',
        'accent-muted': 'rgba(22,119,255,0.10)',
        'on-accent': '#FFFFFF',

        amber: '#C4840A',
        'amber-muted': 'rgba(196,132,10,0.12)',

        text: '#1C2430',
        'text-secondary': '#526170',
        'text-muted': '#6B7785',

        error: '#D64545',
        success: '#1F8F5F',
        warning: '#C4840A',

        border: '#E1E7EE',
        'border-strong': '#CDD5DF',
        hairline: '#E6EBF1',
        'input-bg': '#FFFFFF',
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
