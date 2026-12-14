# 风过春野 · HARU

从白龙娘身后高处俯看，她张开双臂，沿着樱林草坡跑向湖谷。

## 直接体验

- 用支持 WebGL 2 的浏览器打开 [demo/Haru.html](demo/Haru.html)。这个文件已内嵌脚本、样式与远景贴图，可单独复制和离线使用。动画自动循环，右下角可切换天气。
- [demo/Haru.mp4](demo/Haru.mp4) 是 1600 × 900 的无界面实录，约 33 秒，无声。镜头从全景拉近，再回到高处，依次展示晴昼、暮色和月夜。网页中可以手动切换时段。
- [山谷远景对比](demo/Valley.png) 从上到下展示同一机位的三种光照。
- 可查看[全景截图](demo/Preview.png)、[近景截图](demo/Dragon.png)和[同一弯道连续两圈的对比](demo/Laps.png)。
- 每次打开网页都会生成新的随机种子。可在网址末尾加 `?seed=711` 复现截图中的草地和花丛，或加 `?seed=711&close` 从近景开始。

| 操作 | 效果 |
| --- | --- |
| 移动鼠标或触摸划动 | 搅动风场，带起花瓣、吹动草叶 |
| 左右拖动，松开 | 轻微环绕人物，随后自动回正 |
| 双击、滚轮 | 切换全景与近景，或连续调整距离 |
| 右下角箭头或键盘左右方向键 | 切换晴昼、暮色、月夜 |

## 本地开发

在当前目录使用 Node.js 和 npm。Windows PowerShell 中可使用以下命令。

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run build
npm.cmd test
```

Vite 开发服务默认在 http://localhost:5173/ 。构建会生成可部署到网站根目录的 dist 文件夹，以及单文件 demo/Haru.html。测试在已安装的 Chrome 中打开离线版，检查 WebGL、地面接缝、前后两圈的纹理差异、画面交互和天气切换。截图和实录不会随构建自动更新。

## 场景实现

- src/meadow.js 定义坡度、弯道、航拍机位和树木分布。每段约 93 米，人物跑过 36 个完整步态周期后复用同一路段。动画时间一直向前，风和身体的细微变化保持连续。
- src/surface.js 按累计行进距离混合多层随机纹理，模拟土路磨痕、路缘、草色和树下光斑。每 32 米切换局部坐标以保持精度，跑回起点时延续纹理。
- src/wildflowers.js 生成白菊、黄花和蓝紫色鼠尾草。草丛和花带使用与山路不同的循环长度，并随当地路宽调整位置。src/stones.js 将风化石组和零散卵石放在坡面和路边。
- src/runner.js 通过程序生成的三维网格、逆向运动学、分层明暗与轮廓线实现跑姿。src/shadow.js 将每帧的人物轮廓投射到坡面。
- src/dragon-head.js、src/dragon.js、src/fin-wings.js 实现银发、龙角、鳞尾和翼膜。模型依据项目提供的 gpt.png 三视图和 gpt.webp 立绘重建，角色采用社区 GPT 白龙娘形象（[原设 ZipZipPipe](https://www.pixiv.net/artworks/148186519)）。跑动时裙摆与垂袖会抬起，便于看清步伐。未把参考图嵌入网页。角色属于非官方同人创作，[素材来源说明](https://github.com/shuaizenge/ai-girls/blob/main/NOTICE.md)可供查阅。
- src/sakura.js 与 src/petals.js 生成樱花树、空中花瓣、地面散落花瓣和脚边飞起的花瓣。
- src/fluid.js 计算 GPU 速度场。无法写入浮点渲染目标时，浏览器会保留场景并停用流体交互。
- src/atmosphere.js 使用山湖全景贴图呈现雪峰和云层，按镜头俯角调整湖岸位置，实时计算山腰薄雾、湖面波光、日月和流体折射。
- src/hamlet.js 和 src/lakeside.js 生成对岸的石屋、钟楼、码头与小帆船。岸线和水面采用独立的远景投影，夜间可见窗灯。
- src/copse.js 生成两侧山坡的针阔混合林。src/swifts.js 控制远处燕群滑翔、转向和振翅。
- 离线文件内附 Three.js 许可文本。
