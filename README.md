# FuelChangeover · 船舶燃油换油记录

基于 **Expo（SDK 54）+ React Native** 的移动应用，覆盖"是否换油"预检、换油时间公式计算、分步操作填报、拍照留证（含时间水印）、表单上传与本地历史记录等完整业务流程。路由采用 **Expo Router**（文件式路由），界面使用 **NativeWind v4（Tailwind）** 与自定义主题字体。

---

## 项目架构（简要）

- **表现层**：`app/` 各页面 + `components/` 可复用 UI 组件。
- **业务与数据**：`lib/data.ts` 绑定换油流程与公式计算；`lib/session-progress.ts` 集中管理会话进度判断；`lib/submit-flow.ts` 封装图片上传与表单提交全流程；`lib/history.ts` 管理本地历史记录的增删查。
- **基础设施**：`lib/storage.ts` / `lib/photos.ts` 负责 AsyncStorage 会话持久化与拍照缓存清理；`lib/watermark.ts` 封装拍照时间水印写入；`lib/api.ts` 封装 HTTP 客户端，API 地址从 `app.config.ts` 的 `extra.apiBaseUrl` 读取（见下方配置说明）。
- **根布局**：`app/_layout.tsx` 挂载字体、全局对话框（`DialogProvider`）、`KeyboardProvider` 与安全区。

---

## 本地开发与构建
开发本项目需要预备 React Native 和 Expo 相关知识，调试可以直接使用 Android 设备，一般使用 Expo Go 即可快速预览项目效果。

**环境**：Node.js、npm；iOS 需 Xcode，Android 需 Android Studio 与 JDK。

```bash
npm install
npm start          # 或 npx expo start，Expo Go / 模拟器 / 真机调试
npm run android    # 需已 prebuild 或已有 android/ 工程：expo run:android
npm run ios        # 同上：expo run:ios
npm run lint       # expo lint
```

生成原生工程并本地打包前，通常先执行 `npx expo prebuild`（配置见 `app.config.ts`）。Windows 上若 Android 构建因路径过长失败，可将工程放在短路径或使用 subst / 开启长路径支持等（见 Expo / Gradle 文档）。

### API 服务器地址配置

API 服务器地址统一在 `app.config.ts` 的 `extra.apiBaseUrl` 字段配置，构建时写入 Expo 配置，运行时由 `lib/api.ts` 读取。

```ts
// app.config.ts
extra: {
  apiBaseUrl: 'http://182.92.89.180:3000',
},
```

上传接口会自动在基础地址后拼接 `/api/records`。若未配置，App 不会发送上传请求，
记录会保持“未上传”，等网络恢复或重新配置后再补传。

> **注意**：Android 默认不允许 HTTP 明文流量，本项目已在 `expo-build-properties` 中开启 `usesCleartextTraffic: true`，如需切换为 HTTPS 可将该选项移除并更新 `apiBaseUrl`。
### 快速预览 - Android
1. 确认 Android SDK 已正确安装且工具路径已正确添加到环境变量
2. 将 Android 设备连接电脑，开启 USB 调试，允许 USB 安装
3. 运行 `npx expo start --android`，自动寻找可调试设备，安装 Expo Go，并自动启动
#### 疑难解答
1. Expo Go 安装成功，但没有启动
重新执行指令即可启动

2. Expo Go 无法加载预览页
确认 Android 设备和电脑在同一个网络环境下，且能够通过 IP 互相访问。如果电脑有多张网卡的，可能需要手动指定电脑的 IP+端口，通过输入 exp:// 地址的方式手工进入。

### 本地 Android 构建

1. 进行构建之前，先保证 JDK 17+, Android SDK 已正确安装，并添加到环境变量
2. 运行 `npx expo prebuild` 生成可构建的原生应用目录
3. 项目目录下会产生 `android` 文件夹，为 Android 应用的可构建文件夹
4. 进入文件夹，执行 `.\graldew.bat assembleRelease` (Unix 操作系统执行 `./gradlew assembleRelease`)
5. Gradle Wrapper 会自动下载所需的 Gradle 版本，并通过 Android SDK 下载所需的文件，然后开始构建；初次构建大约需要 20 分钟

#### Android 构建常见问题

1. 不熟悉命令行构建，能否通过 IDE 构建  
可以使用 Android Studio 打开生成的 `android` 文件夹，可以可视化处理 JDK, Gradle, Android SDK 相关问题。最后双击 Ctrl 在弹框中输入 `gradle assembleRelease` 即可开始构建。
2. Windows 上出现 ninja 报错，路径过长  
Windows 设置中需要开启长路径支持；如果还失败，那么需要升级 CMake 版本，在 `android/app/build.gradle` 的 `android {}` 块内增加以下内容：
```gradle
android {
  // ...
  externalNativeBuild {
    cmake {
      version "4.1.2" // 使用 4.1.2 版本及以上
    }
  }
}
```
3. 本地签名配置  
同样在上述 `android {}` 块内 `signingConfig {}` 块内增加 release 模式的的签名配置：
```gradle
android {
  // ...
  signingConfigs {
    // ...
    release {
        storeFile file('debug.keystore') // 签名文件路径
        storePassword 'android'          // KeyStore 文件密码
        keyAlias 'androiddebugkey'       // Key 别名
        keyPassword 'android'            // Key 密码
    }
  }
}
```
KeyStore 文件可以通过 Android Studio 生成。如果是上架要用的签名文件，务必妥善保存！避免后续更新上架应用时出问题！

---

## 目录结构

```
app/                         # 路由与页面（Expo Router 文件路由）
  _layout.tsx                # 根布局：字体、导航栈、全局对话框、键盘与安全区
  index.tsx                  # 首页：操作入口 + 历史记录列表
  (pages)/
    status-check/            # 换油前预检：是否需要换油 & 换油类型
    formula/                 # 换油时间公式计算与参数填写
    steps/                   # 分步操作填报（拍照、文本输入等）
    image-viewer/            # 全屏图片预览（支持缩放、平移）
    settings/                # 设置：应用信息、清除历史记录
    not-implemented/         # 占位页：功能建设中

components/                  # 可复用 UI 组件
  DialogProvider.tsx         # 全局对话框（列表式菜单、进度弹窗等）
  InputRenderer.tsx          # 表单字段渲染（文本、数值、单图、多图）
  ProgressHeader.tsx         # 分步填报顶部进度条与菜单
  PageHeader.tsx             # 通用页面标题栏
  SubmitProgressModal.tsx    # 表单提交进度弹窗
  BridgeAckGate.tsx          # 告知驾驶台确认门控组件
  HomeHero.tsx               # 首页顶部 Hero 区
  HomeActionTile.tsx         # 首页操作快捷入口按钮
  HomeContinueBubble.tsx     # 首页"继续上次填写"气泡提示
  HomeHistoryList.tsx        # 首页历史记录列表
  PressableScale.tsx         # 带缩放反馈的通用 Pressable

lib/                         # 业务逻辑、数据与基础工具
  api.ts                     # HTTP 客户端，读取 apiBaseUrl 配置
  data.ts                    # 换油流程数据、公式计算、时间格式化工具
  history.ts                 # 本地历史记录 CRUD（AsyncStorage + 图片文件）
  photos.ts                  # 拍照缓存清理与图片文件管理
  session-progress.ts        # 会话完成进度判断
  storage.ts                 # 会话 AsyncStorage 读写
  submit-flow.ts             # 图片上传 + 表单提交完整流程
  theme.ts                   # NativeWind 主题色
  types.ts                   # 共享 TypeScript 类型定义
  use-keyboard-visible.ts    # 键盘显示状态 Hook
  watermark.ts               # 拍照时间水印写入

docs/                        # 参考文档
  API.md                     # 后端接口约定
  Data.json                  # 换油步骤流程数据
  Schema.json                # 表单字段 JSON Schema

assets/                      # 图标与静态资源
```

字段与流程细节以 `docs/Schema.json`、`docs/Data.json` 为准；后端接口约定见 `docs/API.md`。
