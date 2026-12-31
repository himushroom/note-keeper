# NoteKeeper - 桌面笔记应用

一个功能完善、界面美观的桌面笔记应用，支持文字编辑和画板涂鸦两种模式。

## ✨ 功能特性

### 核心功能
- 📌 **窗口置顶** - 始终保持在最顶层，不被其他应用覆盖
- 📝 **文字笔记** - 支持富文本编辑，多种格式化选项
- 🎨 **画板笔记** - 完整的绘图工具，支持多种图形和自由绘制
- 💾 **本地存储** - 所有数据保存在本地，无需服务器
- 🗑️ **批量管理** - 支持单个/批量删除笔记

### 文字编辑功能
- 文本格式化（加粗、斜体、下划线、删除线）
- 标题样式（H1、H2、H3）
- 列表（有序列表、无序列表）
- 字体颜色和背景颜色
- 快捷键支持

### 画板功能
- 多种绘图工具（铅笔、直线、矩形、圆形、文字）
- 画笔颜色和粗细调节
- 橡皮擦工具
- 撤销/重做功能
- 背景颜色自定义
- 快捷键操作

### 快捷键

#### 文字编辑模式
- `Ctrl + B` - 加粗
- `Ctrl + I` - 斜体
- `Ctrl + U` - 下划线
- `Ctrl + S` - 保存
- `Ctrl + Z` - 撤销
- `Ctrl + Y` - 重做
- `Tab` - 缩进

#### 画板模式
- `V` - 选择工具
- `P` - 铅笔
- `L` - 直线
- `R` - 矩形
- `C` - 圆形
- `T` - 文字
- `E` - 橡皮擦
- `Ctrl + Z` - 撤销
- `Ctrl + Y` - 重做

## 🚀 快速开始

### 安装依赖
```bash
npm install
```

### 开发模式运行
```bash
npm run electron:dev
```

### 构建应用
```bash
npm run electron:build
```

### Windows 自动更新与发布

自动更新使用 GitHub Releases，适用于 `electron-builder` 生成的 NSIS 安装版。
应用启动时检查更新，也可以右键系统托盘图标选择“检查更新”。下载完成后可选择立即重启安装或稍后安装。

发布新版本：

1. 提高 `package.json` 中的版本号，并同步更新 `package-lock.json`。
2. 执行以下命令，生成安装包和更新信息：

   ```powershell
   npm run build
   node_modules\.bin\electron-builder.cmd --publish never '--config.npmRebuild=false'
   ```

   Fabric 的 Node 原生画布依赖不用于应用中的浏览器画板，因此打包时跳过原生依赖重编译。
3. 在 [GitHub Releases](https://github.com/himushroom/note-keeper/releases) 创建与版本号对应的标签，例如 `v1.0.22`。
4. 将 `dist_electron` 中生成的安装程序、`latest.yml` 和对应的 `.blockmap` 文件上传到 Release，再发布正式版本。

首次使用自动更新前，需要手动安装一次带有更新功能的安装版。后续每个版本都需要递增版本号并上传完整的发布文件。`npm run pack` 生成的是免安装版，不适用此更新流程。

## 🛠️ 技术栈

- **Electron** - 桌面应用框架
- **Vue 3** - 前端框架
- **Element Plus** - UI 组件库
- **Pinia** - 状态管理
- **Fabric.js** - 画布绘图库
- **Vite** - 构建工具

## 📁 项目结构

```
note-keeper/
├── electron/              # Electron 主进程
│   └── main.js           # 主进程入口
├── src/
│   ├── components/       # Vue 组件
│   │   ├── NoteList.vue      # 笔记列表
│   │   ├── NoteEditor.vue    # 编辑器容器
│   │   ├── TextEditor.vue    # 文字编辑器
│   │   └── CanvasEditor.vue  # 画板编辑器
│   ├── stores/           # Pinia 状态管理
│   │   └── notes.js      # 笔记数据管理
│   ├── styles/           # 样式文件
│   │   └── global.css    # 全局样式
│   ├── App.vue           # 根组件
│   └── main.js           # 应用入口
├── index.html            # HTML 模板
├── vite.config.js        # Vite 配置
└── package.json          # 项目配置

```

## 💡 使用说明

1. **创建笔记**
   - 点击左侧栏的"文字笔记"或"画板笔记"按钮
   - 新笔记会自动添加到列表顶部

2. **编辑笔记**
   - 点击列表中的笔记进行编辑
   - 标题可直接修改
   - 内容自动保存

3. **删除笔记**
   - 单个删除：悬停笔记项，点击删除按钮
   - 批量删除：勾选多个笔记，点击"批量删除"

4. **窗口置顶**
   - 使用左侧栏顶部的置顶开关
   - 开启后窗口始终保持在最前

## 🎨 设计特点

- 渐变色背景，视觉舒适
- 卡片式布局，层次分明
- 流畅的过渡动画
- 响应式交互反馈
- 简洁现代的界面设计

## 📝 数据存储

笔记数据保存在用户目录下的应用数据文件夹中：
- Windows: `%APPDATA%/note-keeper/notes/notes.json`
- macOS: `~/Library/Application Support/note-keeper/notes/notes.json`
- Linux: `~/.config/note-keeper/notes/notes.json`

## 🔧 开发说明

本项目采用组件化开发，各组件职责清晰：
- `NoteList` - 负责笔记列表展示和批量操作
- `NoteEditor` - 编辑器容器，协调标题和内容编辑
- `TextEditor` - 文字编辑器，提供富文本编辑功能
- `CanvasEditor` - 画板编辑器，提供绘图功能

状态管理使用 Pinia，所有笔记数据统一管理，通过 Electron IPC 实现数据持久化。

## 📄 许可证

MIT License
