import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getHistoryById } from '@/lib/history';
import { resolveUri } from '@/lib/vfs';
import React, { useEffect, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

export default function ImageViewerScreen() {
  const { uri, historyId } = useLocalSearchParams<{ uri?: string; historyId?: string }>();
  const [displayUri, setDisplayUri] = useState(uri);
  const [loadFailed, setLoadFailed] = useState(false);
  const windowSize = useWindowDimensions();
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const containerW = useSharedValue(0);
  const containerH = useSharedValue(0);

  useEffect(() => {
    let active = true;
    const resolution = (async () => {
      const sourceUri = historyId
        ? (() => {
            const recordPromise = getHistoryById(historyId);
            return recordPromise.then(
              (record) => record?.session?.bdnPhotoUri ?? record?.photoUris?.[0],
            );
          })()
        : Promise.resolve(uri);
      const resolvedSourceUri = await sourceUri;
      return resolvedSourceUri
        ? resolveUri(resolvedSourceUri).catch(() => resolvedSourceUri)
        : undefined;
    })();
    resolution.then((resolved) => {
      if (active) {
        setDisplayUri(resolved);
        setLoadFailed(false);
      }
    });
    return () => {
      active = false;
    };
  }, [historyId, uri]);

  const handleClose = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const onContainerLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    containerW.value = width;
    containerH.value = height;
  };

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      'worklet';
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, savedScale.value * event.scale));
      scale.value = next;
      const maxX = Math.max(0, (containerW.value * (next - 1)) / 2);
      const maxY = Math.max(0, (containerH.value * (next - 1)) / 2);
      translateX.value = Math.min(maxX, Math.max(-maxX, translateX.value));
      translateY.value = Math.min(maxY, Math.max(-maxY, translateY.value));
    })
    .onEnd(() => {
      'worklet';
      savedScale.value = scale.value;
      if (scale.value <= MIN_SCALE) {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        return;
      }
      const maxX = Math.max(0, (containerW.value * (scale.value - 1)) / 2);
      const maxY = Math.max(0, (containerH.value * (scale.value - 1)) / 2);
      const clampedX = Math.min(maxX, Math.max(-maxX, translateX.value));
      const clampedY = Math.min(maxY, Math.max(-maxY, translateY.value));
      translateX.value = withTiming(clampedX);
      translateY.value = withTiming(clampedY);
      savedTranslateX.value = clampedX;
      savedTranslateY.value = clampedY;
    });

  const pan = Gesture.Pan()
    .minPointers(1)
    .maxPointers(2)
    .minDistance(6)
    .onUpdate((event) => {
      'worklet';
      if (scale.value <= MIN_SCALE) return;
      const maxX = Math.max(0, (containerW.value * (scale.value - 1)) / 2);
      const maxY = Math.max(0, (containerH.value * (scale.value - 1)) / 2);
      translateX.value = Math.min(maxX, Math.max(-maxX, savedTranslateX.value + event.translationX));
      translateY.value = Math.min(maxY, Math.max(-maxY, savedTranslateY.value + event.translationY));
    })
    .onEnd(() => {
      'worklet';
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(250)
    .onEnd(() => {
      'worklet';
      if (scale.value > MIN_SCALE + 0.01) {
        scale.value = withTiming(MIN_SCALE);
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedScale.value = MIN_SCALE;
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      } else {
        scale.value = withTiming(DOUBLE_TAP_SCALE);
        savedScale.value = DOUBLE_TAP_SCALE;
      }
    });

  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .maxDuration(200)
    .maxDistance(10)
    .requireExternalGestureToFail(pinch, pan, doubleTap)
    .onEnd((_event, success: boolean) => {
      'worklet';
      if (success) scheduleOnRN(handleClose);
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureHandlerRootView
      className="w-screen h-screen"
      style={{
        flex: 1,
        width: windowSize.width,
        height: windowSize.height,
        minHeight: windowSize.height,
        backgroundColor: '#000',
      }}
    >
      <Stack.Screen
        options={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: '#000' },
        }}
      />
      <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap, singleTap)}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center' }]}
          onLayout={onContainerLayout}
        >
          {displayUri ? (
            <Animated.View
              style={[
                animatedStyle,
                {
                  width: windowSize.width,
                  height: windowSize.height,
                },
              ]}
            >
              <Image
                source={{ uri: displayUri }}
                style={{
                  width: windowSize.width,
                  height: windowSize.height,
                }}
                contentFit="contain"
                onError={() => setLoadFailed(true)}
              />
            </Animated.View>
          ) : null}
          {loadFailed ? (
            <View className="absolute inset-0 items-center justify-center">
              <Ionicons name="image-outline" size={36} color="#AAB2BA" />
              <Text className="text-white/70 text-sm mt-3">图片加载失败</Text>
            </View>
          ) : null}
        </Animated.View>
      </GestureDetector>
      <SafeAreaView
        edges={['top']}
        pointerEvents="box-none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0 }}
      >
        <View className="flex-row justify-end px-4 pt-2">
          <Pressable
            onPress={handleClose}
            hitSlop={12}
            className="p-2 bg-black/40 rounded-full"
          >
            <Ionicons name="close" size={24} color="white" />
          </Pressable>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}
