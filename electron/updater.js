const { autoUpdater } = require("electron-updater");

function setupUpdater({ app, dialog, getWindow }) {
  let checking = false;
  let downloading = false;
  let downloaded = false;
  let manualCheck = false;
  let prompting = false;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  const showMessage = (options) => {
    const window = getWindow();
    return window && !window.isDestroyed()
      ? dialog.showMessageBox(window, options)
      : dialog.showMessageBox(options);
  };

  const promptInstall = async () => {
    if (prompting) return;
    prompting = true;
    const { response } = await showMessage({
      type: "info",
      title: "更新已准备好",
      message: "新版本已下载完成，是否立即重启安装？",
      detail: "请先完成正在编辑的内容。",
      buttons: ["重启安装", "稍后安装"],
      defaultId: 0,
      cancelId: 1,
    });
    prompting = false;

    if (response === 0) {
      app.isQuitting = true;
      autoUpdater.quitAndInstall();
    }
  };

  autoUpdater.on("update-available", async (info) => {
    checking = false;
    manualCheck = false;
    prompting = true;
    const { response } = await showMessage({
      type: "info",
      title: "发现新版本",
      message: `发现新版本 ${info.version}，是否下载？`,
      buttons: ["下载更新", "稍后再说"],
      defaultId: 0,
      cancelId: 1,
    });
    prompting = false;

    if (response === 0) {
      downloading = true;
      autoUpdater.downloadUpdate().catch(() => {});
    }
  });

  autoUpdater.on("update-not-available", () => {
    checking = false;
    if (manualCheck) {
      showMessage({
        type: "info",
        title: "检查更新",
        message: "当前已是最新版本。",
      });
    }
    manualCheck = false;
  });

  autoUpdater.on("update-downloaded", () => {
    downloading = false;
    downloaded = true;
    promptInstall();
  });

  autoUpdater.on("error", (error) => {
    const shouldNotify = manualCheck || downloading;
    checking = false;
    downloading = false;
    manualCheck = false;
    console.error("自动更新失败：", error);
    if (shouldNotify) {
      showMessage({
        type: "error",
        title: "更新失败",
        message: "检查或下载更新失败，请检查网络后重试。",
      });
    }
  });

  const checkForUpdates = (manual = false) => {
    if (!app.isPackaged) {
      if (manual) {
        showMessage({
          type: "info",
          title: "检查更新",
          message: "开发环境不支持自动更新。",
        });
      }
      return;
    }
    if (downloaded) {
      if (manual) promptInstall();
      return;
    }
    if (checking || downloading || prompting) {
      if (manual) {
        showMessage({
          type: "info",
          title: "检查更新",
          message: "正在处理更新，请稍候。",
        });
      }
      return;
    }
    manualCheck = manual;
    checking = true;
    autoUpdater.checkForUpdates().catch(() => {});
  };

  return { checkForUpdates };
}

module.exports = { setupUpdater };
