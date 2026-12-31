<template>
  <div class="file-manager">
    <div class="file-header">
      <h3>
        <el-icon><Paperclip /></el-icon>
        附件管理
      </h3>
      <div class="file-actions">
        <el-button
          type="success"
          :icon="FolderOpened"
          size="small"
          @click="handleSelectSaveLocation"
        >
          选择保存位置
        </el-button>
      </div>
    </div>

    <div
      class="drop-zone"
      :class="{ dragging: isDragging }"
      @click="handleSelectFiles"
      @drop.prevent="handleDrop"
      @dragover.prevent="handleDragOver"
      @dragleave.prevent="handleDragLeave"
    >
      <el-icon class="drop-icon"><Upload /></el-icon>
      <p>点击或拖拽文件到这里上传</p>
      <p class="drop-hint">支持多文件上传</p>
    </div>

    <div class="file-filters">
      <el-radio-group v-model="selectedCategory" size="small">
        <el-radio-button label="all">全部</el-radio-button>
        <el-radio-button label="图片">图片</el-radio-button>
        <el-radio-button label="文档">文档</el-radio-button>
        <el-radio-button label="视频">视频</el-radio-button>
        <el-radio-button label="音频">音频</el-radio-button>
        <el-radio-button label="压缩包">压缩包</el-radio-button>
        <el-radio-button label="其他">其他</el-radio-button>
      </el-radio-group>
    </div>

    <div class="file-list">
      <transition-group name="file-list" tag="div">
        <div v-for="file in filteredFiles" :key="file.id" class="file-item">
          <div class="file-icon">
            <el-icon v-if="isImage(file)" color="#67c23a"><Picture /></el-icon>
            <el-icon v-else-if="isPDF(file)" color="#f56c6c"><DocumentCopy /></el-icon>
            <el-icon v-else-if="isWord(file)" color="#409eff"><Document /></el-icon>
            <el-icon v-else color="var(--text-muted)"><Files /></el-icon>
          </div>

          <div class="file-info">
            <div class="file-name">{{ file.name }}</div>
            <div class="file-meta">
              <span class="file-size">{{ formatFileSize(file.size) }}</span>
              <span class="file-time">{{ formatTime(file.uploadTime) }}</span>
              <el-tag size="small" class="file-category">{{ file.category }}</el-tag>
            </div>
          </div>

          <div class="file-menu">
            <el-dropdown trigger="click" @command="(cmd) => handleCommand(cmd, file)">
              <el-button type="primary" :icon="More" circle size="small" />
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item :icon="View" command="preview">预览</el-dropdown-item>
                  <el-dropdown-item :icon="Download" command="download">打开文件</el-dropdown-item>
                  <el-dropdown-item :icon="Edit" command="rename">重命名</el-dropdown-item>
                  <el-dropdown-item :icon="FolderOpened" command="location">打开位置</el-dropdown-item>
                  <el-dropdown-item :icon="Delete" command="delete" divided>删除</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </div>
      </transition-group>

      <el-empty v-if="files.length === 0" description="暂无附件" />
    </div>

    <el-dialog
      v-model="previewVisible"
      :title="previewFile?.name"
      width="80%"
      center
    >
      <div class="preview-container">
        <img
          v-if="previewType === 'image'"
          :src="previewData"
          class="preview-image"
          alt="预览"
        />

        <iframe
          v-else-if="previewType === 'pdf'"
          :src="previewData"
          class="preview-pdf"
        ></iframe>

        <pre v-else-if="previewType === 'text'" class="preview-text">{{ previewData }}</pre>

        <div v-else class="preview-unsupported">
          <el-icon size="100"><Warning /></el-icon>
          <p>该文件类型暂不支持预览</p>
          <el-button type="primary" @click="handleDownload(previewFile)">
            打开文件
          </el-button>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import {
  Upload,
  Download,
  Delete,
  View,
  Edit,
  FolderOpened,
  Paperclip,
  Picture,
  Document,
  DocumentCopy,
  Files,
  Warning,
  More,
} from "@element-plus/icons-vue";
import { useNotesStore } from "../stores/notes";
import { storeToRefs } from "pinia";

const { ipcRenderer } = window.require("electron");

const notesStore = useNotesStore();
const { currentNote } = storeToRefs(notesStore);

const isDragging = ref(false);
const selectedCategory = ref("all");
const customSavePath = ref(null);
const previewVisible = ref(false);
const previewFile = ref(null);
const previewType = ref(null);
const previewData = ref(null);

const files = computed(() => currentNote.value?.attachments || []);

const filteredFiles = computed(() => {
  if (selectedCategory.value === "all") {
    return files.value;
  }
  return files.value.filter((file) => file.category === selectedCategory.value);
});

const handleSelectFiles = async () => {
  const result = await ipcRenderer.invoke("select-files");
  if (result.success && !result.cancelled && result.files.length > 0) {
    await uploadFiles(result.files);
  }
};

const handleSelectSaveLocation = async () => {
  const result = await ipcRenderer.invoke("select-save-location");
  if (result.success && !result.cancelled) {
    customSavePath.value = result.path;
    ElMessage.success(`已设置保存位置: ${result.path}`);
  }
};

const handleDragOver = () => {
  isDragging.value = true;
};

const handleDragLeave = () => {
  isDragging.value = false;
};

const handleDrop = async (e) => {
  isDragging.value = false;
  const droppedFiles = Array.from(e.dataTransfer.files);
  const filePaths = droppedFiles.map((file) => file.path);
  await uploadFiles(filePaths);
};

const uploadFiles = async (filePaths) => {
  if (!currentNote.value) {
    ElMessage.warning("请先选择或创建一个笔记");
    return;
  }

  for (const filePath of filePaths) {
    try {
      const result = await ipcRenderer.invoke(
        "copy-file-to-attachments",
        filePath,
        customSavePath.value,
      );

      if (result.success) {
        result.file.category = autoClassifyFile(result.file);
        notesStore.addAttachment(currentNote.value.id, result.file);
        ElMessage.success(`文件 ${result.file.name} 上传成功`);
      } else {
        ElMessage.error(`文件上传失败: ${result.error}`);
      }
    } catch (error) {
      ElMessage.error(`文件上传失败: ${error.message}`);
    }
  }
};

const autoClassifyFile = (file) => {
  const imageTypes = ["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg", "ico"];
  const documentTypes = [
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "txt",
    "md",
    "csv",
  ];
  const videoTypes = ["mp4", "avi", "mkv", "mov", "wmv", "flv", "webm"];
  const audioTypes = ["mp3", "wav", "flac", "aac", "m4a", "ogg"];
  const archiveTypes = ["zip", "rar", "7z", "tar", "gz"];

  const type = file.type.toLowerCase();

  if (imageTypes.includes(type)) return "图片";
  if (documentTypes.includes(type)) return "文档";
  if (videoTypes.includes(type)) return "视频";
  if (audioTypes.includes(type)) return "音频";
  if (archiveTypes.includes(type)) return "压缩包";
  return "其他";
};

const handlePreview = async (file) => {
  try {
    const result = await ipcRenderer.invoke("read-file", file.path);

    if (result.success) {
      previewFile.value = file;
      previewType.value = result.type;
      previewData.value = result.data;
      previewVisible.value = true;
    } else {
      ElMessage.warning("该文件类型不支持预览，将直接打开");
      handleDownload(file);
    }
  } catch (error) {
    ElMessage.error(`预览失败: ${error.message}`);
  }
};

const handleDownload = async (file) => {
  try {
    const { shell } = window.require("electron");
    shell.openPath(file.path);
  } catch (error) {
    ElMessage.error(`打开文件失败: ${error.message}`);
  }
};

const handleRename = async (file) => {
  try {
    const { value } = await ElMessageBox.prompt("请输入新的文件名", "重命名", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      inputValue: file.name.replace(/\.[^.]+$/, ""),
      inputPattern: /^.+$/,
      inputErrorMessage: "文件名不能为空",
    });

    const result = await ipcRenderer.invoke("rename-file", file.path, value);

    if (result.success) {
      notesStore.updateAttachment(currentNote.value.id, file.id, {
        name: `${value}.${file.type}`,
        path: result.newPath,
      });
      ElMessage.success("重命名成功");
    } else {
      ElMessage.error(`重命名失败: ${result.error}`);
    }
  } catch (error) {
    if (error !== "cancel") {
      ElMessage.error(`重命名失败: ${error.message}`);
    }
  }
};

const handleOpenLocation = async (file) => {
  await ipcRenderer.invoke("open-file-location", file.path);
};

const handleCommand = (command, file) => {
  switch (command) {
    case "preview":
      handlePreview(file);
      break;
    case "download":
      handleDownload(file);
      break;
    case "rename":
      handleRename(file);
      break;
    case "location":
      handleOpenLocation(file);
      break;
    case "delete":
      handleDelete(file);
      break;
  }
};

const handleDelete = async (file) => {
  try {
    await ElMessageBox.confirm("确定要删除这个附件吗？", "提示", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      type: "warning",
    });

    await notesStore.deleteAttachment(currentNote.value.id, file.id);
    ElMessage.success("删除成功");
  } catch (error) {
    if (error !== "cancel") {
      ElMessage.error(`删除失败: ${error.message}`);
    }
  }
};

const isImage = (file) =>
  ["jpg", "jpeg", "png", "gif", "bmp", "webp"].includes(file.type);
const isPDF = (file) => file.type === "pdf";
const isWord = (file) => ["doc", "docx"].includes(file.type);

const formatFileSize = (bytes) => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${Math.round((bytes / Math.pow(k, i)) * 100) / 100} ${sizes[i]}`;
};

const formatTime = (time) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
};
</script>

<style scoped>
.file-manager {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 20px;
  background: var(--panel-subtle-bg);
}

.file-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.file-header h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  color: var(--text-primary);
}

.file-actions {
  display: flex;
  gap: 10px;
}

.drop-zone {
  border: 2px dashed var(--border-color);
  border-radius: 8px;
  padding: 40px;
  text-align: center;
  background: var(--panel-bg);
  margin-bottom: 20px;
  transition: all 0.3s;
  cursor: pointer;
}

.drop-zone:hover {
  border-color: var(--accent-color);
  background: var(--accent-soft-bg);
}

.drop-zone.dragging {
  border-color: var(--accent-color);
  background: var(--panel-active-bg);
}

.drop-icon {
  font-size: 48px;
  color: var(--text-muted);
  margin-bottom: 10px;
  transition: color 0.3s;
}

.drop-zone:hover .drop-icon {
  color: var(--accent-color);
}

.drop-zone p {
  margin: 5px 0;
  color: var(--text-secondary);
}

.drop-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.file-filters {
  margin-bottom: 15px;
}

.file-list {
  flex: 1;
  overflow-y: auto;
  background: var(--panel-bg);
  border-radius: 8px;
  padding: 15px;
  border: 1px solid var(--border-color);
}

.file-item {
  display: flex;
  align-items: center;
  padding: 15px;
  margin-bottom: 10px;
  background: var(--panel-subtle-bg);
  border-radius: 8px;
  transition: all 0.3s;
  position: relative;
}

.file-item:hover {
  background: var(--panel-active-bg);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px var(--shadow-soft);
}

.file-item:hover .file-menu {
  opacity: 1;
}

.file-icon {
  font-size: 32px;
  margin-right: 15px;
}

.file-info {
  flex: 1;
  min-width: 0;
}

.file-name {
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-meta {
  display: flex;
  gap: 15px;
  font-size: 12px;
  color: var(--text-muted);
}

.file-category {
  margin-left: 5px;
}

.file-menu {
  position: absolute;
  top: 10px;
  right: 10px;
  opacity: 0;
  transition: opacity 0.3s;
}

.preview-container {
  max-height: 70vh;
  overflow: auto;
}

.preview-image {
  width: 100%;
  height: auto;
}

.preview-pdf {
  width: 100%;
  height: 70vh;
  border: none;
}

.preview-text {
  padding: 20px;
  background: var(--panel-subtle-bg);
  border-radius: 4px;
  max-height: 70vh;
  overflow: auto;
  white-space: pre-wrap;
  word-wrap: break-word;
  color: var(--text-primary);
}

.preview-unsupported {
  text-align: center;
  padding: 60px 20px;
  color: var(--text-muted);
}

.preview-unsupported .el-icon {
  margin-bottom: 20px;
}

.file-list-enter-active,
.file-list-leave-active {
  transition: all 0.3s ease;
}

.file-list-enter-from {
  opacity: 0;
  transform: translateY(-20px);
}

.file-list-leave-to {
  opacity: 0;
  transform: translateY(20px);
}
</style>
