<template>
  <el-dialog
    :model-value="state.visible"
    class="update-dialog"
    width="min(520px, 92vw)"
    :close-on-click-modal="false"
    @close="dismiss"
  >
    <template #header>
      <div class="update-heading">
        <div class="update-icon">
          <el-icon><Download /></el-icon>
        </div>
        <div>
          <div class="update-title">{{ title }}</div>
          <div v-if="state.version" class="update-version">
            v{{ currentVersion }} → v{{ state.version }}
          </div>
        </div>
      </div>
    </template>

    <div v-if="state.status === 'available'" class="update-content">
      <div class="section-title">本次更新</div>
      <div class="release-notes">{{ releaseNotes }}</div>
      <el-link type="primary" @click="openRelease">
        查看版本发布页
      </el-link>
    </div>
    <div v-else-if="state.status === 'downloading'" class="update-content">
      <el-progress :percentage="percentage" :stroke-width="10" />
      <div class="update-detail">{{ progressText }}</div>
      <div class="update-detail">下载完成后即可重启安装</div>
    </div>
    <div v-else class="update-content update-detail">{{ message }}</div>

    <template #footer>
      <el-button @click="dismiss">
        {{ state.status === "downloading" ? "后台下载" : "稍后再说" }}
      </el-button>
      <el-button v-if="state.status === 'available'" type="primary" @click="download">
        下载更新
      </el-button>
      <el-button v-if="state.status === 'downloaded'" type="primary" @click="install">
        重启安装
      </el-button>
      <el-button v-if="state.status === 'error'" type="primary" @click="retry">
        重新检查
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed } from "vue";
import { Download } from "@element-plus/icons-vue";

const props = defineProps({
  state: { type: Object, required: true },
  currentVersion: { type: String, default: "" },
});
const { ipcRenderer } = window.require("electron");

const titles = {
  checking: "正在检查更新",
  available: "发现新版本",
  downloading: "正在下载更新",
  downloaded: "更新已准备好",
  current: "已经是最新版本",
  error: "更新失败",
  unsupported: "检查更新",
};
const title = computed(() => titles[props.state.status] || "应用更新");
const message = computed(() => ({
  checking: "正在获取最新版本信息，请稍候。",
  downloaded: "更新已下载完成。请先保存正在编辑的内容，再重启安装。",
  current: "当前已是最新版本。",
  error: "检查或下载更新失败，请检查网络后重试。",
  unsupported: "开发环境不支持自动更新。",
}[props.state.status] || ""));

const releaseNotes = computed(() => {
  const notes = props.state.releaseNotes;
  const content = Array.isArray(notes)
    ? notes.map((item) => item.note).filter(Boolean).join("\n")
    : notes;
  if (!content) return "暂无更新说明";
  const doc = new DOMParser().parseFromString(content, "text/html");
  doc.querySelectorAll("script, style").forEach((node) => node.remove());
  doc.querySelectorAll("br").forEach((node) => node.replaceWith("\n"));
  doc.querySelectorAll("li").forEach((node) => node.prepend("• "));
  doc.querySelectorAll("p, li, div, h1, h2, h3").forEach((node) => node.append("\n"));
  return doc.body.textContent.trim() || "暂无更新说明";
});
const releaseUrl = computed(() =>
  `https://github.com/himushroom/note-keeper/releases/tag/v${encodeURIComponent(props.state.version)}`,
);
const percentage = computed(() =>
  Math.min(100, Math.max(0, Math.round(props.state.progress?.percent || 0))),
);
const formatBytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const progressText = computed(() => {
  const progress = props.state.progress;
  if (!progress || !progress.total) return "正在准备下载...";
  return `${formatBytes(progress.transferred)} / ${formatBytes(progress.total)}`;
});
const dismiss = () => ipcRenderer.invoke("dismiss-update");
const download = () => ipcRenderer.invoke("download-update");
const install = () => ipcRenderer.invoke("install-update");
const retry = () => ipcRenderer.invoke("check-for-updates");
const openRelease = () => window.require("electron").shell.openExternal(releaseUrl.value);
</script>

<style scoped>
.update-heading {
  display: flex;
  align-items: center;
  gap: 14px;
}

.update-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  color: #fff;
  background: var(--button-primary-bg);
  border-radius: 12px;
  font-size: 24px;
}

.update-title {
  font-size: 20px;
  font-weight: 600;
  color: var(--text-primary);
}

.update-version,
.update-detail {
  margin-top: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.update-content {
  padding: 8px 0;
}

.section-title {
  margin-bottom: 10px;
  font-weight: 600;
}

.release-notes {
  max-height: 200px;
  margin-bottom: 12px;
  overflow: auto;
  white-space: pre-wrap;
  line-height: 1.7;
  color: var(--text-secondary);
}
</style>
