# 来拍！· 羽境

**[打开游戏](https://lzyedward.github.io/lzyymq/)** · v7.67.6

第一人称 3D 羽毛球。可以打单打比赛、练习专项球路，或选 **林丹 + 10 级** 挑战巅峰林丹，也可以挑战两位终极 Boss。**巅峰林致远**使用林楠现有照片头模与深圳校服模型，**神秘米老鼠**使用彩色全身 3D 模型，擅长快速追球与连续反击。

## 上场

| 操作 | 按键 |
| --- | --- |
| 移动与起跳 | WASD、空格 |
| 发球 / 回球 | 左键 / J |
| 重杀 / 劈杀 | 右键或 4 / 8 |
| 调落点 | Alt + 鼠标 |
| 切换视角 / 暂停 | F2 / Esc |

每拍需要重新按键。可以稍早按一下，为当前来球准备一拍。

<details>
<summary>本地运行与开发</summary>

需要 Node.js 18 或更新版本。在仓库目录运行 `node server.mjs`，打开 [本地游戏](http://127.0.0.1:5173/)。Windows 也可双击 `启动游戏.bat`。

```sh
npm ci
npm test
npm run build
```

构建输出位于 `dist/`。

</details>

[更新与测试记录](docs/history/) · [难度分级](LEVELS.md) · [资源来源](THIRD-PARTY.md)
