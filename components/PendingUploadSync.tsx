import { retryPendingUploads } from '@/lib/upload-record';
import { watchNetwork } from '@/lib/network';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/** 应用回到前台或网络恢复时，补传标记为未上传的 PDF。没有单独的上传按钮。 */
export default function PendingUploadSync() {
  useEffect(() => {
    retryPendingUploads();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') retryPendingUploads();
    });
    const network = watchNetwork((online) => {
      if (online) retryPendingUploads();
    });
    return () => {
      appState.remove();
      network.remove();
    };
  }, []);
  return null;
}
