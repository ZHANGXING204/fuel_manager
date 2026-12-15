import type { ExpoConfig } from 'expo/config';

const _packageName = 'com.rosemoe.fuelchangeover';

const config: ExpoConfig = {
  name: '船舶换油助手',
  slug: 'fuel-changeover',
  version: '1.0.5',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'fuelchangeover',
  userInterfaceStyle: 'light',
  assetBundlePatterns: ['**/*'],
  ios: {
    supportsTablet: true,
    bundleIdentifier: _packageName,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    }
  },
  android: {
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
    '@react-native-community/datetimepicker',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#F3F5F8',
        dark: {
          backgroundColor: '#F3F5F8',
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
    apiBaseUrl: 'http://182.92.89.180:3000',
    eas: {
      projectId: '21cfbb40-8a72-4a3d-b791-5dfa96bf4f4e',
    },
  },
};

export default config;
