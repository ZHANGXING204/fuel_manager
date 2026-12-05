import { loadVesselInfo } from '@/lib/vessel';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

/** 风险等级：incomplete 表示前置信息未完善，pending 表示等待首个节点填写 */
export type RiskLevel = 'none' | 'incomplete' | 'pending' | 'low' | 'medium' | 'high';

/** 各风险等级对应的卡片底色 */
const RISK_BG: Record<RiskLevel, string> = {
  none: '#116EBA',
  incomplete: '#116EBA',
  pending: '#116EBA',
  low: '#1E8E5A',
  medium: '#B0882E',
  high: '#B0443C',
};

/** 各风险等级的徽标文案 */
const RISK_LABEL: Record<RiskLevel, string> = {
  none: '未开始流程',
  incomplete: '信息尚未完善',
  pending: '等待节点填写',
  low: '当前风险等级：低',
  medium: '当前风险等级：中',
  high: '当前风险等级：高',
};

/**
 * 首页顶部 Hero 区：系统标题。
 * 标题下方为船舶信息卡片：SVG 正弦波水波纹背景 + 右上轮船剪影，
 * 左侧展示船名 / IMO 编号 / 船型 / 主机型号，
 * 右上角为白底风险等级徽标，卡片底色随风险等级变化。
 */
export default function HomeHero({
  risk,
  hasInspection,
}: {
  risk: RiskLevel;
  hasInspection: boolean;
}) {
  return (
    <View className="px-5 pt-4">
      <Text
        className="text-text font-display-black mb-1 text-center"
        style={{ fontSize: 20, lineHeight: 27, letterSpacing: -0.3 }}
      >
        海船入江换油安全评估与动态监测系统
      </Text>
      <Text className="text-text font-body text-[12px] text-center tracking-wide mb-4">
        Ship Fuel Changeover Safety Assessment System (SFC-SAS)
      </Text>
      <VesselCard risk={risk} hasInspection={hasInspection} />
    </View>
  );
}

/**
 * 船舶信息卡片：
 * 底色随风险等级变化，底部以浅蓝与白色叠浪收边，
 * 右上角为白底圆角风险徽标，左侧展示船舶基础信息。
 */
function VesselCard({ risk, hasInspection }: { risk: RiskLevel; hasInspection: boolean }) {
  const [vessel, setVessel] = useState<{
    shipName: string;
    imoNumber: string;
    shipType: string;
    engineModel: string;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadVesselInfo().then((info) => {
        if (!active) return;
        if (!info) {
          setVessel(null);
          return;
        }
        setVessel({
          shipName: info.shipName,
          imoNumber: info.imoNumber,
          shipType: info.shipType,
          engineModel: info.engineModel,
        });
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const openEditor = () => {
    Haptics.selectionAsync();
    router.push((hasInspection ? '/risk-factors' : '/vessel-info') as never);
  };

  const rows: { label: string; value: string }[] = [
    { label: '船名', value: vessel?.shipName ?? '' },
    { label: 'IMO编号', value: vessel?.imoNumber ?? '' },
    { label: '船型', value: vessel?.shipType ?? '' },
    { label: '主机型号', value: vessel?.engineModel ?? '' },
  ];

  return (
    <Pressable
      onPress={openEditor}
      className="active:opacity-90"
      accessibilityRole="button"
      accessibilityHint={hasInspection ? '查看风险因素详情' : '查看或填写船舶信息'}
    >
      <View
        className="overflow-hidden"
        style={{ height: 220, borderRadius: 20, backgroundColor: RISK_BG[risk] }}
      >
        {/* 每层均以半透明白色填充至卡片底部，叠加成自然的浪层。 */}
        <WaveLayer
          amplitude={10}
          wavelength={166}
          depth={38}
          color="#FFFFFF"
          opacity={0.26}
          duration={6200}
          bottom={18}
          direction="left"
          layerIndex={1}
        />
        <WaveLayer
          amplitude={12}
          wavelength={128}
          depth={34}
          color="#FFFFFF"
          opacity={0.46}
          duration={5200}
          bottom={6}
          direction="right"
          layerIndex={2}
        />
        <WaveLayer
          amplitude={11}
          wavelength={184}
          depth={30}
          color="#FFFFFF"
          opacity={0.72}
          duration={7100}
          bottom={-8}
          direction="left"
          layerIndex={3}
        />

        {/* 右上风险等级徽标：紧贴右上角，白底，仅左下角圆弧 */}
        <View
          className="absolute bg-[#FFFFFFBB] px-3 py-2"
          style={{ top: 0, right: 0, borderBottomLeftRadius: 14, zIndex: 6 }}
        >
          <View className="flex-row items-center">
            <Text className="font-sans-bold text-sm text-[#0E2A47]">
              {RISK_LABEL[risk]}
            </Text>
            {hasInspection && (
              <Ionicons
                name="chevron-forward"
                size={16}
                color="#0E2A47"
                style={{ marginLeft: 4 }}
              />
            )}
          </View>
        </View>

        {/* 右上轮船剪影 */}
        <View
          className="absolute"
          style={{ top: 84, right: 8, zIndex: 4, transform: [{ rotate: '-8deg' }] }}
        >
          <MaterialCommunityIcons
            name="ferry"
            size={108}
            color="#E5E7EB"
            style={{ opacity: 0.14 }}
          />
        </View>

        {/* 左侧船舶信息 */}
        <View
          className="absolute inset-0 justify-center px-8"
          style={{ paddingBottom: 26, zIndex: 5 }}
        >
          <Text className="text-[#C8E5FF] font-mono-bold text-xs tracking-[0.2em] mb-3">
            船舶信息
          </Text>
          <View className="gap-2.5">
            {rows.map((row) => (
              <View key={row.label} className="flex-row items-center">
                <Text className="text-[#B6DAF7] font-body-medium text-sm w-[64px] tracking-wide">
                  {row.label}
                </Text>
                <Text
                  className="flex-1 text-[#E5E7EB] font-display text-base"
                  numberOfLines={1}
                >
                  {row.value || '—'}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

interface WaveLayerProps {
  /** 波峰高度（px） */
  amplitude: number;
  /** 一个完整周期的水平宽度（px） */
  wavelength: number;
  /** 波面以下的水体深度（px） */
  depth: number;
  /** 波浪颜色 */
  color: string;
  /** 波浪透明度 */
  opacity: number;
  /** 单周期时长（毫秒） */
  duration: number;
  /** 波面距卡片底部的高度偏移；填充本身始终延伸至底部 */
  bottom: number;
  /** 水流方向 */
  direction: 'left' | 'right';
  /** 固定原生端叠放次序，前浪须在最上层 */
  layerIndex: number;
}

/**
 * 水波浪层：以连续贝塞尔曲线勾勒水面，并向下填充出有厚度的水体。
 * 绘制宽度始终是波长的整数倍；动画恰好移动一个完整周期，因而回跳无缝。
 */
function WaveLayer({
  amplitude,
  wavelength,
  depth,
  color,
  opacity,
  duration,
  bottom,
  direction,
  layerIndex,
}: WaveLayerProps) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.max(width - 40, 0); // 与 px-5 (20*2) 对应
  // 左右各预留一个周期，并对齐到完整周期，避免波形在边缘断开。
  const totalWidth = Math.ceil((cardWidth + wavelength * 2) / wavelength) * wavelength;
  const surfaceY = amplitude + 8;
  // 通过把原 bottom 偏移并入画布高度，保留各层波面的高度差，
  // 同时让闭合路径始终填充至卡片的真实底部。
  const height = surfaceY + depth + bottom;

  const fillPath = useMemo(() => {
    const curves: string[] = [`M 0 ${surfaceY}`];
    for (let x = 0; x < totalWidth; x += wavelength) {
      const half = wavelength / 2;
      const quarter = wavelength / 4;
      curves.push(
        `C ${x + quarter} ${surfaceY - amplitude}, ${x + quarter} ${surfaceY - amplitude}, ${x + half} ${surfaceY}`,
        `C ${x + half + quarter} ${surfaceY + amplitude}, ${x + half + quarter} ${surfaceY + amplitude}, ${x + wavelength} ${surfaceY}`,
      );
    }
    return `${curves.join(' ')} L ${totalWidth} ${height} L 0 ${height} Z`;
  }, [amplitude, height, surfaceY, totalWidth, wavelength]);

  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration, easing: Easing.linear }),
      -1,
      false,
    );
  }, [progress, duration]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          direction === 'left'
            ? -wavelength * progress.value
            : -wavelength + wavelength * progress.value,
      },
    ],
  }));

  return (
    <Animated.View
      style={[
        animatedStyle,
        {
          position: 'absolute',
          left: 0,
          bottom: 0,
          width: totalWidth,
          height,
          zIndex: layerIndex,
        },
      ]}
    >
      <Svg width={totalWidth} height={height}>
        {/* 同色描边向外覆盖子像素边缘，防止叠层动画时出现露底缝隙。 */}
        <Path
          d={fillPath}
          fill={color}
          opacity={opacity}
          stroke={color}
          strokeOpacity={opacity}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}
