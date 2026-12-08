# FORMA 录制说明

## 内容与实现

录制通过 Playwright 在独立 Chromium 会话中操作现有的 FORMA 生产预览。页面没有直接跳改组件内部状态；导航、按钮、拖动、滚轮和输入均通过浏览器交互完成。每个动作都带结果断言，失败会使录制返回非零状态。

- 分辨率：1920×1080，正常动画偏好。
- 指针和点击提示：录制会话专用的 Shadow DOM 叠层，`pointer-events: none`，不拦截应用操作。
- 提示栏：放在顶栏空白处；先确认有足够空间，避免遮挡控件。
- 指针移动：有限频率的真实鼠标事件，叠层在事件之间平滑移动。
- 数据：新建隔离会话；不读取用户现有浏览器的项目、Cookie 或文件。
- 附件：在内存中构造演示文本文件，通过文件选择事件加入。
- 剪贴板：录制专用的内存适配器；系统剪贴板集成由独立回归用例验证。
- 声音：没有配音或音轨，应用自身的播放是可视化模拟。

## 运行

在仓库根目录安装依赖和 Chromium：

```sh
npm ci
npx playwright install --with-deps chromium
npm run build
npm run preview
```

在另一个终端运行：

```sh
node scripts/record-demo.mjs --preflight
node scripts/record-demo.mjs
```

默认预览地址为 `http://127.0.0.1:5173/`，可用 `BASE_URL` 指定已有服务。录制和完整浏览器回归应顺序运行，避免 CPU 竞争拖慢响应。

## 输出与 MP4

输出写入 `evidence/demo/`，整个目录中的产物被 Git 忽略。主视频为 `forma-interactions.webm`；原始录制保存在 `raw/<run-id>/`，同时保存海报、章节、动作日志和错误列表。全部章节与动作通过后，`chapters.json` 的 `status` 为 `passed`，`errors.json` 的 `failed` 为 `false`。

需要 MP4 时，在系统安装带 H.264 编码器的 FFmpeg，然后从仓库根目录执行：

```sh
ffmpeg -n -i evidence/demo/forma-interactions.webm -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -movflags +faststart -an evidence/demo/forma-interactions.mp4
node scripts/verify-video.mjs
```

验证脚本默认从 PATH 调用 `ffmpeg`；可用 `FORMA_FFMPEG` 指定可执行文件。它根据同次录制的 `chapters.json` 校验分辨率、时长和章节位置，完整解码 MP4，再用 Chromium 验证跳转和播放，将结果写入 `video-validation.json`。上述基础转码命令不嵌入章节；`chapters.json` 仍可作为播放器或后期工具的章节来源。

章节时间来自单调时钟。Playwright 不暴露原生 WebM 第一帧的启动偏移，因此章节适合导航，不是逐帧剪辑基准。录制失败返回非零状态；早期失败运行保留在 `raw/` 下以便排查。
