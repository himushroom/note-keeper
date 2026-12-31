const { autoUpdater } = require("electron-updater");

function setupUpdater({ app, getWindow }) {
  let state = { status: "idle", version: null, releaseNotes: null, progress: null };
  let manualCheck = false;
  let visible = false;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  const publish = (updates = {}) => {
    state = { ...state, ...updates };
    const window = getWindow();
    if (window && !window.isDestroyed()) {
      window.webContents.send("updater-state", { ...state, visible });
    }
  };

  const show = () => {
    visible = true;
    const window = getWindow();
    if (window && !window.isDestroyed()) {
      window.show();
      window.focus();
    }
    publish();
  };

  autoUpdater.on("update-available", (info) => {
    manualCheck = false;
    state = {
      status: "available",
      version: info.version,
      releaseNotes: info.releaseNotes || null,
      progress: null,
    };
    show();
  });

  autoUpdater.on("update-not-available", () => {
    publish({ status: "current" });
    if (manualCheck) show();
    manualCheck = false;
  });

  autoUpdater.on("download-progress", (progress) => {
    publish({
      status: "downloading",
      progress: {
        percent: progress.percent,
        transferred: progress.transferred,
        total: progress.total,
        bytesPerSecond: progress.bytesPerSecond,
      },
    });
  });

  autoUpdater.on("update-downloaded", () => {
    publish({ status: "downloaded" });
    show();
  });

  autoUpdater.on("error", (error) => {
    const notify = manualCheck || state.status === "downloading";
    console.error("自动更新失败：", error);
    publish({ status: "error", error: error.message });
    if (notify) show();
    manualCheck = false;
  });

  const checkForUpdates = (manual = false) => {
    if (manual) show();
    if (["checking", "available", "downloading", "downloaded"].includes(state.status)) return;
    if (!app.isPackaged) {
      if (manual) publish({ status: "unsupported" });
      return;
    }
    manualCheck = manual;
    publish({ status: "checking", error: null });
    autoUpdater.checkForUpdates().catch(() => {});
  };

  const download = () => {
    if (state.status !== "available") return;
    publish({ status: "downloading", progress: null });
    autoUpdater.downloadUpdate().catch(() => {});
  };

  const install = () => {
    if (state.status !== "downloaded") return;
    app.isQuitting = true;
    autoUpdater.quitAndInstall();
  };

  const dismiss = () => {
    visible = false;
    publish();
  };

  return {
    checkForUpdates,
    download,
    install,
    dismiss,
    getState: () => ({ ...state, visible }),
  };
}

module.exports = { setupUpdater };
