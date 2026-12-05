import {
  getAndroidBlurProps,
  useAndroidBlurTarget,
} from '@/components/AppBlurTargetProvider';
import PressableScale from '@/components/PressableScale';
import { Colors } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

const webViewportStyle = Platform.select({
  web: {
    position: 'fixed',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
    zIndex: 9999,
  } as unknown as ViewStyle,
});

interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

/**
 * 列表式菜单项；提供 `items` 时对话框以列表形式渲染，每项独占一行。
 */
export interface DialogMenuItem {
  text: string;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: 'default' | 'destructive';
  disabled?: boolean;
  onPress?: () => void;
}

export interface DialogConfig {
  title: string;
  message?: string;
  /**
   * 自定义副文本区域。提供时替代 message 的纯文本渲染，便于嵌入大字体数值、
   * 图标行等丰富内容。与 items 不冲突，可以同时使用。
   */
  body?: React.ReactNode;
  buttons?: DialogButton[];
  /**
   * 列表式菜单项。提供时优先以列表样式渲染，message 仍可在标题下方展示作为副文本；
   * buttons 会被忽略，底部固定显示一个"取消"按钮，文案可由 cancelText 覆盖。
   */
  items?: DialogMenuItem[];
  /** 列表模式下底部按钮文案，默认"取消" */
  cancelText?: string;
}

interface DialogContextType {
  showDialog: (config: DialogConfig) => void;
}

const DialogContext = createContext<DialogContextType>({
  showDialog: () => {},
});

export function useDialog() {
  return useContext(DialogContext);
}

/**
 * 对话框提供者，用于显示对话框，支持自定义标题、消息、按钮等。
 * @param children 子组件
 * @returns 对话框提供者
 */
export function DialogProvider({ children }: { children: React.ReactNode }) {
  const blurTarget = useAndroidBlurTarget();
  const [visible, setVisible] = useState(false);
  const [config, setConfig] = useState<DialogConfig | null>(null);
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(0.85));

  const showDialog = useCallback(
    (cfg: DialogConfig) => {
      setConfig(cfg);
      setVisible(true);
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.85);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          damping: 22,
          stiffness: 280,
        }),
      ]).start();
    },
    [fadeAnim, scaleAnim],
  );

  const dismiss = useCallback(
    (onPress?: () => void) => {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0.85,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setVisible(false);
        setConfig(null);
        onPress?.();
      });
    },
    [fadeAnim, scaleAnim],
  );

  const isMenu = !!config?.items?.length;
  const buttons: DialogButton[] = config?.buttons?.length
    ? config.buttons
    : [{ text: '确定', style: 'default' }];

  return (
    <DialogContext.Provider value={{ showDialog }}>
      {children}
      <Modal
        visible={visible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => dismiss()}
      >
        <Animated.View
          style={[styles.modalRoot, webViewportStyle, { opacity: fadeAnim }]}
        >
          <BlurView
            {...getAndroidBlurProps(blurTarget)}
            intensity={35}
            tint="dark"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <Pressable
            style={[StyleSheet.absoluteFill, styles.dim]}
            onPress={() => dismiss()}
          />
          <Animated.View
            className="w-[85%] max-w-[400px] rounded-md overflow-hidden"
            style={[styles.dialog, { transform: [{ scale: scaleAnim }] }]}
          >
            <View className="p-5 pb-4">
              <Text className="text-text font-display text-xl leading-7 mb-2">
                {config?.title}
              </Text>
              {config?.body ? (
                <View className="mt-1">{config.body}</View>
              ) : config?.message ? (
                <Text className="text-text-secondary text-base leading-7">
                  {config.message}
                </Text>
              ) : null}
            </View>

            {isMenu ? (
              <>
                <View className="border-t border-hairline">
                  {config!.items!.map((item, idx) => {
                    const isDestructive = item.style === 'destructive';
                    const textCls = item.disabled
                      ? 'text-text-muted'
                      : isDestructive
                        ? 'text-error'
                        : 'text-text';
                    const iconColor = item.disabled
                      ? Colors.textMuted
                      : isDestructive
                        ? Colors.error
                        : Colors.text;
                    return (
                      <Pressable
                        key={idx}
                        onPress={() => dismiss(item.onPress)}
                        disabled={item.disabled}
                        android_ripple={{ color: 'rgba(255,255,255,0.06)' }}
                        className={`flex-row items-center px-5 py-4 ${
                          idx > 0 ? 'border-t border-hairline' : ''
                        } ${item.disabled ? 'opacity-55' : ''}`}
                      >
                        {item.icon ? (
                          <Ionicons
                            name={item.icon}
                            size={20}
                            color={iconColor}
                            style={{ marginRight: 12 }}
                          />
                        ) : null}
                        <Text className={`flex-1 font-body-medium text-base leading-6 ${textCls}`}>
                          {item.text}
                        </Text>
                        <Ionicons
                          name="chevron-forward"
                          size={16}
                          color={Colors.textMuted}
                        />
                      </Pressable>
                    );
                  })}
                </View>
                <View className="p-4 pt-3 border-t border-hairline">
                  <PressableScale
                     className="items-center justify-center h-[52px] rounded-md bg-surface-light border border-hairline"
                    pressedOpacity={0.75}
                    pressedScale={0.97}
                    onPress={() => dismiss()}
                  >
                     <Text className="text-text-secondary font-display text-base">
                      {config?.cancelText ?? '取消'}
                    </Text>
                  </PressableScale>
                </View>
              </>
            ) : (
              <View
                className={`gap-2 p-4 pt-2 ${
                  buttons.length > 2 ? 'flex-col' : 'flex-row'
                }`}
              >
                {buttons.map((btn, idx) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';
                  const bgCls = isCancel
                    ? 'bg-surface-light border border-hairline'
                    : isDestructive
                      ? 'bg-error'
                      : 'bg-accent';
                  const textCls = isCancel
                    ? 'text-text-secondary'
                    : isDestructive
                      ? 'text-text'
                      : 'text-background';
                  return (
                    <PressableScale
                      key={idx}
                       className={`flex-1 items-center justify-center h-[56px] rounded-md ${bgCls}`}
                      pressedOpacity={0.75}
                      pressedScale={0.97}
                      onPress={() => dismiss(btn.onPress)}
                    >
                      <Text className={`font-display text-base ${textCls}`}>
                        {btn.text}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
            )}
          </Animated.View>
        </Animated.View>
      </Modal>
    </DialogContext.Provider>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialog: {
    width: '85%',
    maxWidth: 400,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: 8,
    overflow: 'hidden',
  },
  dim: {
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
});
