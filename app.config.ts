import type { ExpoConfig } from 'expo/config';

const _isReleaseBuild = process.env.NODE_ENV === 'production';
const _packageName = 'com.rosemoe.fuelchangeover';

const config: ExpoConfig = {
  name: '船舶换油助手',
  slug: 'fuel-changeover',
  version: '1.0.2',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'fuelchangeover',
  userInterfaceStyle: 'dark',
  assetBundlePatterns: ['**/*'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: _packageName,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    }
  },
  android: {
    // adaptiveIcon: {
    //   backgroundColor: '#E6F4FE',
    //   foregroundImage: './assets/images/android-icon-foreground.png',
    //   backgroundImage: './assets/images/android-icon-background.png',
    //   monochromeImage: './assets/images/android-icon-monochrome.png',
    // },
    predictiveBackGestureEnabled: false,
    package: _packageName,
  },
  web: {
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-sharing',
    'expo-font',
    'expo-image',
    'expo-status-bar',
    'expo-web-browser',
    'react-native-image-marker',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#0F1923',
        dark: {
          backgroundColor: '#0F1923',
        },
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: '允许应用访问您的照片以上传记录',
        cameraPermission: '允许应用使用相机拍照留存操作记录',
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          // 指定仅构建 arm64-v8a 架构的 APK，减小 APK 体积
          buildArchs: ['arm64-v8a'],
          // 使用旧版打包方式（压缩 Native 库，安装时释放），减小 APK 体积
          useLegacyPackaging: true,
          // 剔除无用资源，减小 APK 体积
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          usesCleartextTraffic: true,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    apiBaseUrl: '',
    eas: {
      projectId: '21cfbb40-8a72-4a3d-b791-5dfa96bf4f4e',
    },
  },
};

export default config;
