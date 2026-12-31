<template>
  <div class="app-container">
    <TitleBar :app-version="appVersion" @settings="showSettings = true" />

    <div class="app-body">
      <aside class="sidebar" :class="{ collapsed: sidebarCollapsed }">
        <NoteList :collapsed="sidebarCollapsed" />

        <div class="sidebar-toggle" @click="toggleSidebar">
          <el-icon>
            <DArrowLeft v-if="!sidebarCollapsed" />
            <DArrowRight v-else />
          </el-icon>
        </div>
      </aside>

      <main class="main-content" :class="{ expanded: sidebarCollapsed }">
        <NoteEditor v-if="currentNote" />
        <div v-else class="empty-state">
          <el-empty description="选择或创建一个笔记开始编辑">
            <el-button type="primary" @click="handleCreateNote('text')">
              <el-icon><DocumentAdd /></el-icon>
              创建文字笔记
            </el-button>
            <el-button type="success" @click="handleCreateNote('canvas')">
              <el-icon><Brush /></el-icon>
              创建画板笔记
            </el-button>
          </el-empty>
        </div>
      </main>
    </div>

    <transition name="float-control">
      <div v-if="sidebarCollapsed" class="float-controls">
        <el-tooltip content="窗口置顶" placement="left">
          <el-switch
            :model-value="alwaysOnTop"
            @change="handleToggleTop"
            :active-icon="Lock"
            :inactive-icon="Unlock"
            inline-prompt
            size="large"
            class="float-switch"
          />
        </el-tooltip>

        <div class="float-opacity-control">
          <el-tooltip content="调节窗口透明度" placement="left">
            <div class="float-opacity-slider-wrapper">
              <el-icon class="opacity-icon"><View /></el-icon>
              <el-slider
                :model-value="windowOpacity"
                @input="handleOpacityChange"
                :min="0.3"
                :max="1.0"
                :step="0.05"
                :show-tooltip="true"
                :format-tooltip="formatOpacity"
                vertical
                height="100px"
              />
            </div>
          </el-tooltip>
        </div>
      </div>
    </transition>

    <el-dialog
      v-model="showSettings"
      title="应用设置"
      width="360px"
      :close-on-click-modal="true"
    >
      <div class="settings-list">
        <div class="settings-item">
          <div class="settings-item-info">
            <span class="settings-item-label">开机自动启动</span>
            <span class="settings-item-desc">系统启动时自动运行 NoteKeeper</span>
          </div>
          <el-switch
            :model-value="autoLaunch"
            @change="handleToggleAutoLaunch"
          />
        </div>
        <div class="settings-item">
          <div class="settings-item-info">
            <span class="settings-item-label">当前版本</span>
          </div>
          <div class="settings-version-actions">
            <span class="settings-item-desc">
              {{ appVersion || (versionError ? "读取失败" : "读取中...") }}
            </span>
            <el-button link type="primary" @click="checkForUpdates">
              检查更新
            </el-button>
          </div>
        </div>
      </div>
    </el-dialog>
    <UpdateDialog :state="updaterState" :current-version="appVersion" />
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";
import { useNotesStore } from "./stores/notes";
import NoteList from "./components/NoteList.vue";
import NoteEditor from "./components/NoteEditor.vue";
import TitleBar from "./components/TitleBar.vue";
import UpdateDialog from "./components/update/UpdateDialog.vue";
import { storeToRefs } from "pinia";
import { ElMessage } from "element-plus";
import {
  DocumentAdd,
  Brush,
  DArrowLeft,
  DArrowRight,
  Lock,
  Unlock,
  View,
} from "@element-plus/icons-vue";

const { ipcRenderer } = window.require("electron");
const notesStore = useNotesStore();
const { currentNote, alwaysOnTop, windowOpacity, autoLaunch } =
  storeToRefs(notesStore);

const sidebarCollapsed = ref(false);
const showSettings = ref(false);
const appVersion = ref("");
const versionError = ref(false);
const updaterState = ref({ status: "idle", visible: false });
const handleUpdaterState = (_event, state) => {
  updaterState.value = state;
};

const loadAppVersion = async () => {
  try {
    appVersion.value = await ipcRenderer.invoke("get-app-version");
  } catch (error) {
    console.error("读取应用版本失败：", error);
    versionError.value = true;
  }
};

const checkForUpdates = async () => {
  try {
    await ipcRenderer.invoke("check-for-updates");
  } catch (error) {
    console.error("检查更新失败：", error);
    ElMessage.error("无法检查更新，请稍后重试");
  }
};

const toggleSidebar = () => {
  sidebarCollapsed.value = !sidebarCollapsed.value;
};

const handleCreateNote = (type) => {
  notesStore.createNote(type);
};

const handleToggleTop = (value) => {
  notesStore.toggleAlwaysOnTop(value);
};

const handleToggleAutoLaunch = (value) => {
  notesStore.setAutoLaunch(value);
};

const handleOpacityChange = (value) => {
  notesStore.setWindowOpacity(value);
};

const formatOpacity = (value) => {
  return `${Math.round(value * 100)}%`;
};

onMounted(async () => {
  ipcRenderer.on("updater-state", handleUpdaterState);
  updaterState.value = await ipcRenderer.invoke("get-updater-state");
  loadAppVersion();
  await notesStore.loadTheme();
  await notesStore.loadNotes();
  await notesStore.loadAutoLaunch();

  if (notesStore.notes.length > 0) {
    notesStore.setCurrentNote(notesStore.notes[0]);
  }
});

onBeforeUnmount(() => {
  ipcRenderer.removeListener("updater-state", handleUpdaterState);
});
</script>

<style scoped>
.app-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--app-bg);
  color: var(--text-primary);
  position: relative;
}

.app-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.sidebar {
  width: 320px;
  background: var(--sidebar-bg);
  border-right: 1px solid var(--border-color);
  transition: all 0.3s ease;
  position: relative;
  flex-shrink: 0;
}

.sidebar.collapsed {
  width: 0;
  border-right: none;
  overflow: visible;
}

.sidebar-toggle {
  position: absolute;
  right: -18px;
  top: 6px;
  width: 18px;
  height: 34px;
  background: var(--accent-color);
  border-radius: 0 8px 8px 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.3s ease;
  z-index: 10;
  box-shadow: 2px 0 8px var(--accent-shadow);
}

.sidebar-toggle:hover {
  background: var(--accent-color-hover);
  box-shadow: 2px 0 12px var(--accent-shadow-strong);
}

.sidebar-toggle .el-icon {
  color: #ffffff;
  font-size: 14px;
  transition: transform 0.3s ease;
}

.sidebar-toggle:hover .el-icon {
  transform: scale(1.05);
}

.sidebar.collapsed .sidebar-toggle {
  box-shadow: none;
  background: transparent;
}

.sidebar.collapsed .sidebar-toggle:hover {
  background: var(--accent-color);
  box-shadow: 2px 0 8px var(--accent-shadow);
}

.main-content {
  flex: 1;
  background: var(--surface-bg);
  overflow: hidden;
  transition: all 0.3s ease;
}

.main-content.expanded {
  margin-left: 0;
}

.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  background: transparent;
}

.empty-state .el-button {
  margin: 0 10px;
}

.float-controls {
  position: fixed;
  right: 20px;
  bottom: 20px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  align-items: center;
  z-index: 1000;
}

.float-switch,
.float-opacity-control {
  background: var(--floating-panel-bg);
  border: 1px solid var(--floating-panel-border);
  border-radius: 12px;
  box-shadow: 0 4px 16px var(--shadow-soft);
  backdrop-filter: blur(10px);
}

.float-switch {
  padding: 10px;
}

.float-opacity-control {
  padding: 15px 10px;
}

.float-opacity-slider-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.float-opacity-slider-wrapper .opacity-icon {
  font-size: 18px;
  color: var(--accent-color);
}

.settings-list {
  padding: 4px 0;
}

.settings-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 0;
  border-bottom: 1px solid var(--border-muted);
}

.settings-item:last-child {
  border-bottom: none;
}

.settings-item-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.settings-item-label {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}

.settings-item-desc {
  font-size: 12px;
  color: var(--text-secondary);
}

.settings-version-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.float-control-enter-active,
.float-control-leave-active {
  transition: all 0.3s ease;
}

.float-control-enter-from,
.float-control-leave-to {
  opacity: 0;
  transform: translateX(100px);
}

.float-control-enter-to,
.float-control-leave-from {
  opacity: 1;
  transform: translateX(0);
}
</style>
