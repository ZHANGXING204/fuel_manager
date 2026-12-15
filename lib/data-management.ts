import { clearAllHistory } from './history';
import { clearPhotoCache } from './photos';
import { clearSession } from './storage';
import { clearEquipmentCatalog, clearExtraFuelAnswers } from './equipment-catalog';
import { clearVesselInfo } from './vessel';

/** 清除本机保存的船舶资料、进行中的流程、换油历史及历史记录关联图片。 */
export async function clearAllData(): Promise<void> {
  await Promise.all([
    clearVesselInfo(),
    clearEquipmentCatalog(),
    clearExtraFuelAnswers(),
    clearSession(),
    clearAllHistory(),
  ]);
  await clearPhotoCache();
}
