import Constants from 'expo-constants';

/** 真实服务器地址，来自 app.config.ts 的 extra.apiBaseUrl。未配置时返回空字符串。 */
export function getApiBaseUrl(): string {
  const configured = Constants.expoConfig?.extra?.apiBaseUrl;
  if (typeof configured !== 'string') return '';
  return configured.trim().replace(/\/$/, '');
}
