import * as Network from 'expo-network';

/** 只看设备是否连着网络，不要求能访问公网。本地服务器在局域网内即可上传。 */
export async function isNetworkAvailable(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.isConnected === true;
  } catch {
    return false;
  }
}

export function watchNetwork(onChange: (online: boolean) => void) {
  return Network.addNetworkStateListener((state) => {
    onChange(state.isConnected === true);
  });
}
