<template>
  <div class="title-bar">
    <div class="title-bar-drag">
      <span class="title-bar-name">NoteKeeper</span>
      <span v-if="appVersion" class="title-bar-version">v{{ appVersion }}</span>
    </div>

    <div class="title-bar-controls">
      <el-tooltip
        :content="theme === 'dark' ? '切换到浅色模式' : '切换到暗黑模式'"
        placement="bottom"
        :show-after="400"
      >
        <button class="ctrl-btn theme-btn" @click="handleToggleTheme">
          <el-icon><component :is="theme === 'dark' ? Sunny : Moon" /></el-icon>
        </button>
      </el-tooltip>

      <el-tooltip content="设置" placement="bottom" :show-after="400">
        <button class="ctrl-btn settings-btn" @click="$emit('settings')">
          <el-icon><Setting /></el-icon>
        </button>
      </el-tooltip>

      <div class="ctrl-divider"></div>

      <button class="ctrl-btn" @click="minimize">
        <svg width="10" height="1" viewBox="0 0 10 1">
          <rect width="10" height="1" fill="currentColor" />
        </svg>
      </button>

      <button class="ctrl-btn" @click="toggleMaximize">
        <svg v-if="!isMaximized" width="10" height="10" viewBox="0 0 10 10">
          <rect
            x="0.5"
            y="0.5"
            width="9"
            height="9"
            fill="none"
            stroke="currentColor"
          />
        </svg>
        <svg v-else width="10" height="10" viewBox="0 0 10 10">
          <rect x="2" y="0" width="8" height="8" fill="none" stroke="currentColor" />
          <rect
            x="0"
            y="2"
            width="8"
            height="8"
            fill="var(--titlebar-bg)"
            stroke="currentColor"
          />
        </svg>
      </button>

      <button class="ctrl-btn close-btn" @click="closeWindow">
        <svg width="10" height="10" viewBox="0 0 10 10">
          <line x1="0" y1="0" x2="10" y2="10" stroke="currentColor" stroke-width="1.2" />
          <line x1="10" y1="0" x2="0" y2="10" stroke="currentColor" stroke-width="1.2" />
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from "vue";
import { storeToRefs } from "pinia";
import { Setting, Moon, Sunny } from "@element-plus/icons-vue";
import { useNotesStore } from "../stores/notes";

const { ipcRenderer } = window.require("electron");

defineProps({
  appVersion: {
    type: String,
    default: "",
  },
});

defineEmits(["settings"]);

const notesStore = useNotesStore();
const { theme } = storeToRefs(notesStore);
const isMaximized = ref(false);

const minimize = () => ipcRenderer.invoke("window-minimize");

const toggleMaximize = async () => {
  await ipcRenderer.invoke("window-maximize");
  isMaximized.value = await ipcRenderer.invoke("window-is-maximized");
};

const closeWindow = () => ipcRenderer.invoke("window-close");

const handleToggleTheme = async () => {
  await notesStore.toggleTheme();
};

const onMaximize = () => {
  isMaximized.value = true;
};

const onUnmaximize = () => {
  isMaximized.value = false;
};

onMounted(async () => {
  isMaximized.value = await ipcRenderer.invoke("window-is-maximized");
  ipcRenderer.on("window-maximized", onMaximize);
  ipcRenderer.on("window-unmaximized", onUnmaximize);
});

onUnmounted(() => {
  ipcRenderer.removeListener("window-maximized", onMaximize);
  ipcRenderer.removeListener("window-unmaximized", onUnmaximize);
});
</script>

<style scoped>
.title-bar {
  height: 38px;
  background: var(--titlebar-bg);
  border-bottom: 1px solid var(--titlebar-border);
  display: flex;
  align-items: center;
  flex-shrink: 0;
  user-select: none;
  position: relative;
  z-index: 100;
}

.title-bar::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  background: var(--titlebar-accent-line);
  pointer-events: none;
}

.title-bar-drag {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: center;
  padding-left: 14px;
  -webkit-app-region: drag;
}

.title-bar-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--titlebar-text);
  letter-spacing: 0.4px;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.04);
}

.title-bar-version {
  margin-left: 8px;
  font-size: 11px;
  font-weight: 400;
  color: var(--titlebar-text);
  opacity: 0.6;
}

.title-bar-controls {
  display: flex;
  align-items: center;
  height: 100%;
  -webkit-app-region: no-drag;
}

.ctrl-divider {
  width: 1px;
  height: 16px;
  background: var(--border-color);
  margin: 0 4px;
  opacity: 0.7;
}

.ctrl-btn {
  width: 46px;
  height: 38px;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--titlebar-text);
  transition: background 0.15s ease, color 0.15s ease;
  outline: none;
}

.ctrl-btn:hover {
  background: var(--titlebar-hover);
}

.theme-btn,
.settings-btn {
  color: var(--accent-color);
  font-size: 16px;
}

.theme-btn {
  font-size: 19px;
}

.theme-btn:hover,
.settings-btn:hover {
  background: var(--accent-soft-bg);
  color: var(--accent-color);
}

.close-btn:hover {
  background: #e81123;
  color: #ffffff;
}
</style>
