const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  Tray,
  dialog,
  shell,
  clipboard,
  nativeImage,
} = require("electron");
const path = require("path");
const fs = require("fs");
const { setupUpdater } = require("./updater");

let mainWindow;
let tray = null;
let updater;

if (!app.isPackaged && process.env.NOTEKEEPER_DEV_USER_DATA) {
  app.setPath("userData", path.resolve(process.env.NOTEKEEPER_DEV_USER_DATA));
}

// 数据存储路径
const DATA_DIR = path.join(app.getPath("userData"), "notes");
const NOTES_FILE = path.join(DATA_DIR, "notes.json");
const FILES_DIR = path.join(DATA_DIR, "attachments"); // 附件存储目录
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json"); // 应用设置文件

function getAttachmentsDir() {
  return (readSettings() || {}).attachmentsDir || FILES_DIR;
}

function writeFileAtomically(filePath, content) {
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, content);
    fs.renameSync(temporaryPath, filePath);
  } finally {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
  }
}

// 确保数据目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(FILES_DIR)) {
  fs.mkdirSync(FILES_DIR, { recursive: true });
}

// 读取应用设置，返回 null 表示首次启动
function readSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf-8"));
    }
  } catch (e) {}
  return null;
}

// 写入应用设置
function writeSettings(settings) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), "utf-8");
  } catch (e) {}
}

function getThemeColors(theme = "light") {
  return theme === "dark"
    ? { windowBackground: "#111827" }
    : { windowBackground: "#ffffff" };
}

function canRegisterAutoLaunch() {
  return app.isPackaged;
}

function syncAutoLaunch(enabled) {
  if (!canRegisterAutoLaunch()) {
    // Dev mode points to electron.exe; registering it at login opens the
    // default Electron window instead of this app.
    app.setLoginItemSettings({ openAtLogin: false, path: process.execPath });
    return false;
  }

  app.setLoginItemSettings({
    openAtLogin: enabled,
    path: process.execPath,
  });
  return enabled;
}

function createWindow() {
  const settings = readSettings() || {};
  const theme = settings.theme || "light";
  const { windowBackground } = getThemeColors(theme);

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 400,
    minHeight: 450,
    frame: false,
    alwaysOnTop: true, // 默认置顶
    icon: path.join(__dirname, "../icon.ico"), // 设置窗口图标
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true,
    },
    backgroundColor: windowBackground,
  });

  // 移除默认菜单栏
  Menu.setApplicationMenu(null);

  mainWindow.webContents.on("context-menu", (event, params) => {
    if (!params.isEditable && !params.selectionText) {
      return;
    }

    const template = params.isEditable
      ? [
          params.formControlType === "none"
            ? {
                label: "撤销",
                click: () => mainWindow.webContents.send("undo-text-editor"),
              }
            : { label: "撤销", role: "undo", enabled: params.editFlags.canUndo },
          { type: "separator" },
          { label: "剪切", role: "cut", enabled: params.editFlags.canCut },
          { label: "复制", role: "copy", enabled: params.editFlags.canCopy },
          { label: "粘贴", role: "paste", enabled: params.editFlags.canPaste },
          { type: "separator" },
          {
            label: "全选",
            role: "selectAll",
            enabled: params.editFlags.canSelectAll,
          },
        ]
      : [{ label: "复制", role: "copy", enabled: params.editFlags.canCopy }];

    Menu.buildFromTemplate(template).popup({ window: mainWindow });
  });

  // 开发环境
  if (process.env.NODE_ENV === "development" || !app.isPackaged) {
    mainWindow.loadURL(process.env.NOTEKEEPER_DEV_SERVER_URL || "http://localhost:5173");
    mainWindow.webContents.openDevTools();
  } else {
    // 生产环境
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  // 点击关闭按钮时隐藏窗口而不是退出
  mainWindow.on("close", (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // 将最大化/还原状态推送到渲染进程，用于同步标题栏图标
  mainWindow.on("maximize", () => {
    mainWindow.webContents.send("window-maximized");
  });
  mainWindow.on("unmaximize", () => {
    mainWindow.webContents.send("window-unmaximized");
  });
}

// 创建系统托盘
function createTray() {
  const iconPath = path.join(__dirname, "../icon.ico");
  tray = new Tray(iconPath);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "检查更新",
      click: () => updater.checkForUpdates(true),
    },
    {
      type: "separator",
    },
    {
      label: "显示窗口",
      click: () => {
        mainWindow.show();
        mainWindow.focus();
      },
    },
    {
      label: "隐藏窗口",
      click: () => {
        mainWindow.hide();
      },
    },
    {
      type: "separator",
    },
    {
      label: "退出应用",
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setToolTip("NoteKeeper - 桌面笔记应用");
  tray.setContextMenu(contextMenu);

  // 双击托盘图标显示窗口
  tray.on("double-click", () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(() => {
  // 首次启动时默认开启开机自启
  const settings = readSettings();
  if (settings === null) {
    const autoLaunch = syncAutoLaunch(true);
    writeSettings({ autoLaunch, theme: "light" });
  } else {
    const theme = settings.theme || "light";
    const autoLaunch = syncAutoLaunch(Boolean(settings.autoLaunch));

    if (settings.theme !== theme || settings.autoLaunch !== autoLaunch) {
      writeSettings({ ...settings, theme, autoLaunch });
    }
  }

  createWindow();
  updater = setupUpdater({ app, dialog, getWindow: () => mainWindow });
  createTray();
  updater.checkForUpdates();
});

app.on("window-all-closed", () => {
  // 不退出应用，保持在托盘运行
  // 如果想要关闭窗口后退出，可以取消注释下面的代码
  // if (process.platform !== 'darwin') {
  //   app.quit()
  // }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  } else {
    mainWindow.show();
  }
});

// IPC 处理：退出应用
ipcMain.handle("quit-app", () => {
  app.isQuitting = true;
  app.quit();
});

// IPC 处理：窗口最小化
ipcMain.handle("window-minimize", () => {
  mainWindow.minimize();
});

// IPC 处理：窗口最大化/还原
ipcMain.handle("window-maximize", () => {
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});

// IPC 处理：查询是否最大化
ipcMain.handle("window-is-maximized", () => {
  return mainWindow.isMaximized();
});

// IPC 处理：关闭（隐藏到托盘）
ipcMain.handle("window-close", () => {
  mainWindow.hide();
});

// IPC 处理：获取当前应用版本
ipcMain.handle("get-app-version", () => app.getVersion());

ipcMain.handle("copy-image-to-clipboard", (_event, imageData) => {
  try {
    if (typeof imageData !== "string" || !imageData.startsWith("data:image/")) {
      throw new Error("图片数据无效");
    }
    const image = nativeImage.createFromDataURL(imageData);
    if (image.isEmpty()) throw new Error("图片格式不受支持");
    clipboard.writeImage(image);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle("check-for-updates", () => {
  updater.checkForUpdates(true);
});

ipcMain.handle("get-updater-state", () => updater.getState());
ipcMain.handle("download-update", () => updater.download());
ipcMain.handle("install-update", () => updater.install());
ipcMain.handle("dismiss-update", () => updater.dismiss());

// IPC 处理：获取开机自启状态
ipcMain.handle("get-auto-launch", () => {
  if (!canRegisterAutoLaunch()) {
    return { success: true, enabled: false };
  }

  const settings = app.getLoginItemSettings();
  return { success: true, enabled: settings.openAtLogin };
});

ipcMain.handle("get-theme", () => {
  const settings = readSettings() || {};
  return { success: true, theme: settings.theme || "light" };
});

// IPC 处理：设置开机自启
ipcMain.handle("set-auto-launch", (event, enabled) => {
  const nextEnabled = syncAutoLaunch(Boolean(enabled));
  const settings = readSettings() || {};
  writeSettings({ ...settings, autoLaunch: nextEnabled });
  return { success: true, enabled: nextEnabled };
});

ipcMain.handle("set-theme", (event, theme) => {
  const normalizedTheme = theme === "dark" ? "dark" : "light";
  const settings = readSettings() || {};
  writeSettings({ ...settings, theme: normalizedTheme });

  if (mainWindow) {
    const { windowBackground } = getThemeColors(normalizedTheme);
    mainWindow.setBackgroundColor(windowBackground);
  }

  return { success: true, theme: normalizedTheme };
});

// IPC 处理：切换置顶状态
ipcMain.handle("toggle-always-on-top", (event, flag) => {
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(flag);
    return flag;
  }
  return false;
});

// IPC 处理：设置窗口透明度
ipcMain.handle("set-window-opacity", (event, opacity) => {
  if (mainWindow) {
    mainWindow.setOpacity(opacity);
    return { success: true, opacity };
  }
  return { success: false };
});

// IPC 处理：保存笔记数据
ipcMain.handle("save-notes", (event, notes) => {
  try {
    writeFileAtomically(NOTES_FILE, JSON.stringify(notes, null, 2));
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC 处理：加载笔记数据
ipcMain.handle("load-notes", () => {
  try {
    if (fs.existsSync(NOTES_FILE)) {
      const data = fs.readFileSync(NOTES_FILE, "utf-8");
      return { success: true, data: JSON.parse(data) };
    }
    return { success: true, data: [] };
  } catch (error) {
    return { success: false, error: error.message, data: [] };
  }
});

// ==================== 文件管理 IPC 处理 ====================

// IPC 处理：选择文件
ipcMain.handle("select-files", async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "所有文件", extensions: ["*"] },
        {
          name: "图片",
          extensions: ["jpg", "jpeg", "png", "gif", "bmp", "webp"],
        },
        { name: "PDF", extensions: ["pdf"] },
        { name: "Word", extensions: ["doc", "docx"] },
        { name: "Excel", extensions: ["xls", "xlsx"] },
        { name: "PowerPoint", extensions: ["ppt", "pptx"] },
        { name: "文本文件", extensions: ["txt", "md"] },
      ],
    });
    return {
      success: true,
      files: result.filePaths,
      cancelled: result.canceled,
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC 处理：选择保存位置
ipcMain.handle("select-save-location", async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ["openDirectory", "createDirectory"],
      title: "选择文件保存位置",
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return { success: true, path: result.filePaths[0] };
    }
    return { success: false, cancelled: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC 处理：复制文件到附件目录
ipcMain.handle(
  "copy-file-to-attachments",
  async (event, sourceFile, customPath = null) => {
    try {
      const fileName = path.basename(sourceFile);
      const timestamp = Date.now();
      const ext = path.extname(fileName);
      const nameWithoutExt = path.basename(fileName, ext);
      const uniqueFileName = `${nameWithoutExt}_${timestamp}${ext}`;

      // 使用自定义路径或默认附件目录
      const targetDir = customPath || getAttachmentsDir();
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      let targetPath = path.join(targetDir, uniqueFileName);
      let suffix = 1;
      while (fs.existsSync(targetPath)) {
        targetPath = path.join(targetDir, `${nameWithoutExt}_${timestamp}_${suffix++}${ext}`);
      }
      fs.copyFileSync(sourceFile, targetPath, fs.constants.COPYFILE_EXCL);

      // 获取文件信息
      const stats = fs.statSync(targetPath);

      return {
        success: true,
        file: {
          id: `file_${timestamp}_${Math.random().toString(36).substr(2, 9)}`,
          name: fileName,
          uniqueName: path.basename(targetPath),
          path: targetPath,
          size: stats.size,
          type: ext.toLowerCase().replace(".", ""),
          uploadTime: new Date().toISOString(),
          category: "未分类",
        },
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
);

// IPC 处理：读取文件内容（用于预览）
ipcMain.handle("read-file", async (event, filePath) => {
  try {
    const ext = path.extname(filePath).toLowerCase();
    const buffer = fs.readFileSync(filePath);

    // 图片文件转 base64
    if ([".jpg", ".jpeg", ".png", ".gif", ".bmp", ".webp"].includes(ext)) {
      const base64 = buffer.toString("base64");
      const mimeType =
        {
          ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg",
          ".png": "image/png",
          ".gif": "image/gif",
          ".bmp": "image/bmp",
          ".webp": "image/webp",
        }[ext] || "image/jpeg";

      return {
        success: true,
        type: "image",
        data: `data:${mimeType};base64,${base64}`,
      };
    }

    // PDF 文件
    if (ext === ".pdf") {
      const base64 = buffer.toString("base64");
      return {
        success: true,
        type: "pdf",
        data: `data:application/pdf;base64,${base64}`,
      };
    }

    // 文本文件
    if ([".txt", ".md"].includes(ext)) {
      return { success: true, type: "text", data: buffer.toString("utf-8") };
    }

    return { success: false, error: "不支持的文件类型" };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC 处理：删除文件
ipcMain.handle("delete-file", async (event, filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC 处理：重命名文件
ipcMain.handle("rename-file", async (event, oldPath, newName) => {
  try {
    const dir = path.dirname(oldPath);
    const ext = path.extname(oldPath);
    const newPath = path.join(dir, newName + ext);
    fs.renameSync(oldPath, newPath);
    return { success: true, newPath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC 处理：打开文件所在文件夹
ipcMain.handle("open-file-location", async (event, filePath) => {
  try {
    const { shell } = require("electron");
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC 处理：获取附件目录路径
ipcMain.handle("get-attachments-dir", () => {
  return { success: true, path: getAttachmentsDir() };
});

ipcMain.handle("open-attachments-dir", async () => {
  try {
    const directory = getAttachmentsDir();
    fs.mkdirSync(directory, { recursive: true });
    const error = await shell.openPath(directory);
    return error ? { success: false, error } : { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle("migrate-attachments", (_event, targetDir) => {
  const copied = [];
  const moved = new Map();
  let preserveCopies = false;
  try {
    if (!path.isAbsolute(targetDir)) throw new Error("请选择有效的保存目录");
    fs.mkdirSync(targetDir, { recursive: true });
    const notes = fs.existsSync(NOTES_FILE)
      ? JSON.parse(fs.readFileSync(NOTES_FILE, "utf8"))
      : [];
    for (const note of notes) {
      for (const file of note.attachments || []) {
        const source = file.path;
        if (path.resolve(path.dirname(source)).toLowerCase() === path.resolve(targetDir).toLowerCase()) {
          continue;
        }
        if (!moved.has(source)) {
          const ext = path.extname(source);
          const base = path.basename(source, ext);
          let destination = path.join(targetDir, path.basename(source));
          let index = 1;
          while (fs.existsSync(destination)) {
            destination = path.join(targetDir, `${base}_${index++}${ext}`);
          }
          fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
          copied.push(destination);
          moved.set(source, destination);
        }
        file.path = moved.get(source);
      }
    }
    const oldNotes = fs.existsSync(NOTES_FILE) ? fs.readFileSync(NOTES_FILE) : null;
    const settings = readSettings() || {};
    try {
      writeFileAtomically(NOTES_FILE, JSON.stringify(notes, null, 2));
      writeFileAtomically(
        SETTINGS_FILE,
        JSON.stringify({ ...settings, attachmentsDir: targetDir }, null, 2),
      );
    } catch (error) {
      try {
        if (oldNotes) writeFileAtomically(NOTES_FILE, oldNotes);
      } catch (rollbackError) {
        preserveCopies = true;
        throw new Error(`保存失败且无法恢复笔记记录，已保留新旧附件副本：${rollbackError.message}`);
      }
      throw error;
    }
    const cleanupErrors = [];
    for (const source of moved.keys()) {
      try {
        fs.unlinkSync(source);
      } catch (error) {
        cleanupErrors.push(source);
      }
    }
    return {
      success: true,
      path: targetDir,
      paths: Object.fromEntries(moved),
      cleanupErrors,
    };
  } catch (error) {
    for (const destination of preserveCopies ? [] : copied) {
      try {
        fs.unlinkSync(destination);
      } catch (cleanupError) {
        console.error("无法清理迁移副本：", destination, cleanupError);
      }
    }
    return { success: false, error: error.message };
  }
});
