# 俄罗斯方块 · Tetris

浏览器里即开即玩的经典俄罗斯方块，原生 JavaScript + Canvas，零依赖、无构建步骤，核心规则带完整单元测试。

> **在线试玩**：<https://xiaobai691.github.io/tetris/>
> **源码仓库**：<https://github.com/xiaobai691/tetris>

| 桌面端 | 移动端 |
| --- | --- |
| ![桌面端预览](docs/preview.png) | ![移动端预览](docs/mobile.png) |

## 特性

- **标准 SRS 旋转**：7 种方块、双向旋转与完整的墙踢（wall kick）偏移表
- **7-bag 随机**：每袋 7 个方块各出现一次，手感稳定
- **幽灵方块**：实时显示当前方块的落点
- **暂存（Hold）**：每个方块可暂存一次，并可与场上方块交换
- **Next 队列**：预览接下来的 3 个方块
- **锁定延迟**：落地后有 500ms 微调时间，移动时最多重置 15 次
- **计分与等级**：单消 / 双消 / 三消 / 四消 + 连击加成，每 10 行升一级，重力逐级加快
- **键盘 + 触屏**：桌面端快捷键，移动端屏幕按键（响应式布局）
- **本地记录**：最高分与静音设置保存在 `localStorage`
- **音效**：Web Audio 合成，无需音频文件，可一键静音

## 快速开始

直接双击 `index.html` 即可游玩，无需安装任何依赖。

也可以起一个本地服务器：

```bash
python -m http.server 8000
# 打开 http://localhost:8000
```

## 操作

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 左移 / 右移 | ← / → | ←、→ |
| 软降 | ↓ | ↓ |
| 顺时针旋转 | ↑ 或 X | ↻ |
| 逆时针旋转 | Z 或 Ctrl | — |
| 硬降 | 空格 | ⇓ |
| 暂存 | C 或 Shift | H |
| 暂停 | P 或 Esc | ⏸ |
| 重新开始 | R | — |

## 计分规则

| 一次消除 | 基础分 |
| --- | --- |
| 1 行 | 100 |
| 2 行 | 300 |
| 3 行 | 500 |
| 4 行 | 800 |

- 得分 = 基础分 × 当前等级
- 连续消行（Combo）额外加 `50 × 连击数 × 等级`
- 软降每格 1 分，硬降每格 2 分
- 每消除 10 行升 1 级，重力间隔按官方指南逐级缩短（800ms → 12ms）

## 项目结构

```
tetris/
├── index.html           # 页面骨架
├── css/
│   └── style.css        # 主题与响应式布局
├── js/
│   ├── tetris.js        # 纯逻辑层（UMD，可在 Node 中直接 require）
│   └── main.js          # Canvas 渲染、输入、音效与 UI 状态
├── test/
│   └── tetris.test.js   # 23 项规则单元测试
├── docs/                # 截图
└── package.json
```

## 测试

```bash
node --test test/*.test.js
```

核心逻辑 `js/tetris.js` 不依赖 DOM，并使用可种子化的随机数，因此可以在 Node 中确定性地验证：7-bag 发牌、SRS 墙踢、边界碰撞、消行与塌落、计分与连击、升级、锁定延迟、暂存、顶部溢出等规则。

## 实现说明

- 棋盘 10 × 20，方块以 3 × 3 / 4 × 4 矩阵表示，四个旋转状态由矩阵顺时针旋转生成
- 墙踢使用 SRS 官方偏移表，坐标已换算为屏幕坐标系（y 轴向下）
- 重力按 `requestAnimationFrame` 的 dt 推进；暂停或切到后台时自动挂起
- 所有绘制跟随 `devicePixelRatio`，高分屏下保持清晰

## English

A dependency-free Tetris built with vanilla JavaScript and Canvas: SRS rotation with wall kicks, 7-bag randomiser, ghost piece, hold, next queue, lock delay, combo scoring, and touch controls. Open `index.html` to play, or run `node --test test/*.test.js` to verify the rules.

## License

[MIT](LICENSE) © 2026 xiaobai691
