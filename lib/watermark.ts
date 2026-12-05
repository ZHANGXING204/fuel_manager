import { formatTimestamp } from '@/lib/data';
import Marker, {
  ImageFormat,
  Position,
  TextBackgroundType,
} from 'react-native-image-marker';

/**
 * 在一张本地图片的右下角打上黄色的系统时间水印。
 *
 * 使用场景：船员拍摄的留档照片需要带时间戳以便核查；
 * 水印是在原图像素分辨率上绘制的，因此在各尺寸设备上观感一致。
 *
 * @param uri 原图本地路径（通常由 `expo-image-picker` 返回）。
 * @returns 带水印的新图片本地路径；若水印失败则回退为原图路径。
 */
export async function addTimestampWatermark(uri: string): Promise<string> {
  if (!uri) return uri;
  try {
    const text = formatTimestamp(new Date());
    const resultPath = await Marker.markText({
      backgroundImage: { src: uri, scale: 1 },
      watermarkTexts: [
        {
          text,
          position: { position: Position.bottomRight },
          style: {
            color: '#FFD60A',
            fontSize: 64,
            fontName: 'Arial',
            bold: true,
            shadowStyle: {
              dx: 0,
              dy: 0,
              radius: 8,
              color: '#000000',
            },
            textBackgroundStyle: {
              padding: '3% 4%',
              type: TextBackgroundType.none,
              color: '#00000000',
            },
          },
        },
      ],
      saveFormat: ImageFormat.jpg,
      maxSize: 4096,
    });
    const normalized =
      typeof resultPath === 'string' && resultPath.length > 0
        ? resultPath.startsWith('file://') || resultPath.startsWith('content://')
          ? resultPath
          : `file://${resultPath}`
        : uri;
    return normalized;
  } catch (e) {
    // 水印失败不应该阻塞拍照流程（例如在 Expo Go 下原生模块未链接），回退到原图
    console.warn('[watermark] failed to stamp photo, fallback to original', e);
    return uri;
  }
}
