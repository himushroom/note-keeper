<template>
  <el-dialog
    :model-value="modelValue"
    title="附件设置"
    width="min(560px, 92vw)"
    append-to-body
    @open="loadPath"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="settings-section">
      <div class="settings-title">附件存储位置</div>
      <div class="path-row">
        <div class="path-value" :title="directory">{{ directory || "读取中..." }}</div>
        <el-button :icon="FolderOpened" title="打开存储位置" @click="openDirectory" />
        <el-button @click="changeDirectory">更改路径</el-button>
      </div>
      <div class="settings-hint">更改路径会迁移所有笔记的已有附件。</div>
    </div>
    <div class="settings-section danger-section">
      <div>
        <div class="settings-title">清空当前笔记附件</div>
        <div class="settings-hint">将同时删除对应的附件文件。</div>
      </div>
      <el-button type="danger" plain :disabled="!attachmentCount" @click="deleteAll">
        删除全部附件（{{ attachmentCount }}）
      </el-button>
    </div>
  </el-dialog>
</template>

<script setup>
import { computed, ref } from "vue";
import { ElLoading, ElMessage, ElMessageBox } from "element-plus";
import { FolderOpened } from "@element-plus/icons-vue";
import { storeToRefs } from "pinia";
import { useNotesStore } from "../../stores/notes";

defineProps({ modelValue: { type: Boolean, default: false } });
defineEmits(["update:modelValue"]);

const { ipcRenderer } = window.require("electron");
const notesStore = useNotesStore();
const { currentNote } = storeToRefs(notesStore);
const directory = ref("");
const attachmentCount = computed(() => currentNote.value?.attachments?.length || 0);

const loadPath = async () => {
  const result = await ipcRenderer.invoke("get-attachments-dir");
  if (result.success) directory.value = result.path;
};

const openDirectory = async () => {
  const result = await ipcRenderer.invoke("open-attachments-dir");
  if (!result.success) ElMessage.error(`打开目录失败：${result.error}`);
};

const changeDirectory = async () => {
  const selection = await ipcRenderer.invoke("select-save-location");
  if (!selection.success) {
    if (!selection.cancelled) ElMessage.error(`选择目录失败：${selection.error}`);
    return;
  }
  const loading = ElLoading.service({
    lock: true,
    fullscreen: true,
    text: "正在迁移附件，请稍候...",
  });
  try {
    await notesStore.saveNotesToFile();
    const result = await notesStore.migrateAttachments(selection.path);
    directory.value = result.path;
    if (result.cleanupErrors.length) {
      await ElMessageBox.alert(
        `附件已迁移，但以下原文件未能删除，请手动检查：\n${result.cleanupErrors.join("\n")}`,
        "迁移完成",
        { type: "warning" },
      );
    } else {
      ElMessage.success("附件存储位置已更改");
    }
  } catch (error) {
    ElMessage.error(`迁移失败：${error.message}`);
  } finally {
    loading.close();
  }
};

const deleteAll = async () => {
  const note = currentNote.value;
  if (!note || !note.attachments?.length) return;
  try {
    await ElMessageBox.confirm(
      `确定删除“${note.title}”的全部 ${note.attachments.length} 个附件及对应文件吗？此操作无法撤销。`,
      "删除全部附件",
      { confirmButtonText: "删除", cancelButtonText: "取消", type: "warning" },
    );
  } catch {
    return;
  }
  const files = [...note.attachments];
  const errors = [];
  for (const file of files) {
    try {
      await notesStore.deleteAttachment(note.id, file.id);
    } catch (error) {
      errors.push(file.name);
    }
  }
  if (errors.length) {
    ElMessage.error(`以下附件删除失败：${errors.join("、")}`);
  } else {
    ElMessage.success("当前笔记的附件已删除");
  }
};
</script>

<style scoped>
.settings-section {
  padding: 8px 0 20px;
}

.settings-title {
  margin-bottom: 10px;
  color: var(--text-primary);
  font-weight: 600;
}

.path-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.path-value {
  flex: 1;
  min-width: 0;
  padding: 8px 10px;
  overflow: hidden;
  color: var(--text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--panel-subtle-bg);
  border: 1px solid var(--border-color);
  border-radius: 4px;
}

.path-row :deep(.el-button + .el-button) {
  margin-left: 0;
}

.settings-hint {
  margin-top: 8px;
  color: var(--text-muted);
  font-size: 12px;
}

.danger-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 20px;
  border-top: 1px solid var(--border-color);
}
</style>
