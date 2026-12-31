<template>
  <div class="note-editor">
    <div class="editor-header">
      <el-input
        v-model="localTitle"
        placeholder="笔记标题"
        class="title-input"
        @blur="updateTitle"
        size="large"
      >
        <template #prefix>
          <el-icon :color="currentNote.type === 'text' ? '#409eff' : '#67c23a'">
            <Document v-if="currentNote.type === 'text'" />
            <Brush v-else />
          </el-icon>
        </template>
      </el-input>

      <div class="editor-actions">
        <el-select
          v-model="localCategory"
          placeholder="选择分类"
          size="small"
          clearable
          @change="updateCategory"
          style="width: 120px"
        >
          <el-option
            v-for="cat in categories"
            :key="cat"
            :label="cat"
            :value="cat"
          />
        </el-select>

        <el-tag :type="currentNote.type === 'text' ? 'primary' : 'success'">
          {{ currentNote.type === "text" ? "文字笔记" : "画板笔记" }}
        </el-tag>

        <el-button
          :type="showFiles ? 'primary' : 'default'"
          :icon="Paperclip"
          size="small"
          @click="showFiles = !showFiles"
        >
          附件 ({{ attachmentCount }})
        </el-button>

        <el-button
          type="success"
          :icon="Download"
          size="small"
          @click="exportAsImage"
        >
          导出图片
        </el-button>

        <span class="save-status">{{ saveStatus }}</span>
        <span class="last-edited">最后编辑：{{ lastEdited }}</span>
      </div>
    </div>

    <div class="editor-content">
      <div class="content-layout" :class="{ 'with-files': showFiles }">
        <div
          class="editor-area"
          @dragover.capture="handleEditorDragOver"
          @drop.capture="handleEditorDrop"
        >
          <TextEditor
            v-if="currentNote.type === 'text'"
            :note="currentNote"
            @update="handleUpdate"
          />
          <CanvasEditor v-else :note="currentNote" @update="handleUpdate" />
        </div>

        <transition name="slide-left">
          <div v-if="showFiles" class="files-area">
            <FileManager />
          </div>
        </transition>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, computed } from "vue";
import { useNotesStore } from "../stores/notes";
import { ElMessage } from "element-plus";
import { storeToRefs } from "pinia";
import TextEditor from "./TextEditor.vue";
import CanvasEditor from "./CanvasEditor.vue";
import FileManager from "./FileManager.vue";
import { Document, Brush, Paperclip, Download } from "@element-plus/icons-vue";
import html2canvas from "html2canvas";
import { isImageFile } from "./attachments/files";

const notesStore = useNotesStore();
const { currentNote, categories } = storeToRefs(notesStore);

const localTitle = ref("");
const localCategory = ref(null);
const saveStatus = ref("已保存");
const showFiles = ref(false);

const attachmentCount = computed(() => {
  return currentNote.value?.attachments?.length || 0;
});
const lastEdited = computed(() => {
  const value = currentNote.value?.updatedAt;
  if (!value || Number.isNaN(new Date(value).getTime())) return "暂无记录";
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
});

const handleEditorDragOver = (event) => {
  if (Array.from(event.dataTransfer?.types || []).includes("Files")) {
    event.preventDefault();
  }
};

const handleEditorDrop = async (event) => {
  const files = Array.from(event.dataTransfer?.files || []);
  const attachments = files.filter((file) => !isImageFile(file));
  if (!attachments.length || !currentNote.value) return;
  if (!files.some(isImageFile)) {
    event.preventDefault();
    event.stopPropagation();
  }
  const paths = attachments.map((file) => file.path).filter(Boolean);
  if (paths.length !== attachments.length) {
    ElMessage.warning("部分文件无法读取路径，未能添加");
  }
  if (!paths.length) return;
  const result = await notesStore.uploadAttachments(currentNote.value.id, paths);
  if (result.count) ElMessage.success(`已添加 ${result.count} 个附件`);
  if (result.errors.length) ElMessage.error(`部分附件添加失败：${result.errors.join("；")}`);
};

watch(
  currentNote,
  (newNote) => {
    if (newNote) {
      localTitle.value = newNote.title;
      localCategory.value = newNote.category || null;
    }
  },
  { immediate: true },
);

const updateTitle = () => {
  if (currentNote.value && localTitle.value !== currentNote.value.title) {
    notesStore.updateNote(currentNote.value.id, { title: localTitle.value });
    showSaveStatus();
  }
};

const updateCategory = () => {
  if (currentNote.value) {
    notesStore.updateNote(currentNote.value.id, {
      category: localCategory.value,
    });
    showSaveStatus();
  }
};

const handleUpdate = (data) => {
  if (currentNote.value) {
    notesStore.updateNote(currentNote.value.id, data);
    showSaveStatus();
  }
};

const showSaveStatus = () => {
  saveStatus.value = "保存中...";
  setTimeout(() => {
    saveStatus.value = "已保存";
  }, 500);
};

const exportAsImage = async () => {
  if (!currentNote.value) return;

  try {
    const editorArea = document.querySelector(".editor-area");
    if (!editorArea) {
      ElMessage.error("未找到编辑器内容");
      return;
    }

    const tempContainer = document.createElement("div");
    tempContainer.style.cssText = `
      position: fixed;
      left: -9999px;
      top: 0;
      width: 800px;
      max-width: 800px;
      background: #ffffff;
      padding: 40px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
      box-sizing: border-box;
      overflow: hidden;
    `;

    const titleEl = document.createElement("h1");
    titleEl.textContent = localTitle.value || "无标题";
    titleEl.style.cssText = `
      font-size: 28px;
      font-weight: 600;
      color: #333;
      margin: 0 0 20px 0;
      padding-bottom: 15px;
      border-bottom: 2px solid #409eff;
    `;
    tempContainer.appendChild(titleEl);

    if (localCategory.value) {
      const categoryEl = document.createElement("div");
      categoryEl.textContent = `分类: ${localCategory.value}`;
      categoryEl.style.cssText = `
        font-size: 14px;
        color: #666;
        margin-bottom: 20px;
        padding: 6px 12px;
        background: #f0f9ff;
        border-radius: 4px;
        display: inline-block;
      `;
      tempContainer.appendChild(categoryEl);
    }

    const typeEl = document.createElement("div");
    typeEl.textContent =
      currentNote.value.type === "text" ? "文字笔记" : "画板笔记";
    typeEl.style.cssText = `
      font-size: 12px;
      color: #409eff;
      margin-bottom: 20px;
      padding: 4px 8px;
      border: 1px solid #409eff;
      border-radius: 4px;
      display: inline-block;
      margin-left: 10px;
    `;
    tempContainer.appendChild(typeEl);

    const contentEl = document.createElement("div");
    contentEl.style.cssText = `
      margin-top: 30px;
      font-size: 16px;
      line-height: 1.8;
      color: #333;
      word-wrap: break-word;
      overflow-wrap: break-word;
      max-width: 100%;
    `;

    const styleEl = document.createElement("style");
    styleEl.textContent = `
      .exported-content img {
        max-width: 100% !important;
        height: auto !important;
        display: block;
      }
      .exported-content * {
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
    `;
    tempContainer.appendChild(styleEl);
    contentEl.className = "exported-content";

    if (currentNote.value.type === "text") {
      const quillEditor = editorArea.querySelector(".ql-editor");
      if (quillEditor) {
        const clonedContent = quillEditor.cloneNode(true);
        const images = clonedContent.querySelectorAll("img");
        images.forEach((img) => {
          img.style.maxWidth = "100%";
          img.style.height = "auto";
          img.style.display = "block";
        });
        contentEl.innerHTML = clonedContent.innerHTML;
      } else {
        contentEl.textContent = currentNote.value.content || "";
      }
    } else {
      const canvasEl = editorArea.querySelector("canvas");
      if (canvasEl) {
        const imgEl = document.createElement("img");
        imgEl.src = canvasEl.toDataURL("image/png");
        imgEl.style.cssText =
          "max-width: 100%; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);";
        contentEl.appendChild(imgEl);
      }
    }

    tempContainer.appendChild(contentEl);

    const timeEl = document.createElement("div");
    timeEl.textContent = `导出时间: ${new Date().toLocaleString()}`;
    timeEl.style.cssText = `
      margin-top: 40px;
      font-size: 12px;
      color: #999;
      text-align: right;
      padding-top: 20px;
      border-top: 1px solid #eee;
    `;
    tempContainer.appendChild(timeEl);

    document.body.appendChild(tempContainer);

    const canvas = await html2canvas(tempContainer, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      logging: false,
    });

    document.body.removeChild(tempContainer);

    const link = document.createElement("a");
    const fileName = `${localTitle.value || "未命名笔记"}_${Date.now()}.png`;
    link.download = fileName;
    link.href = canvas.toDataURL("image/png");
    link.click();

    ElMessage.success("图片导出成功");
  } catch (error) {
    console.error("导出图片失败:", error);
    ElMessage.error("导出图片失败，请重试");
  }
};
</script>

<style scoped>
.note-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface-bg);
}

.editor-header {
  padding: 20px 30px;
  border-bottom: 1px solid var(--border-color);
  background: linear-gradient(to bottom, var(--panel-subtle-bg), var(--panel-bg));
}

.title-input {
  margin-bottom: 15px;
}

.title-input :deep(.el-input__wrapper) {
  font-size: 22px;
  font-weight: 600;
  box-shadow: none;
  border: none;
  background: transparent !important;
}

.title-input :deep(.el-input__inner) {
  font-weight: 600;
  color: var(--text-primary);
}

.editor-actions {
  display: flex;
  align-items: center;
  gap: 15px;
  flex-wrap: wrap;
}

.editor-actions :deep(.el-select__wrapper),
.editor-actions :deep(.el-button),
.editor-actions :deep(.el-tag) {
  box-shadow: none;
}

.editor-actions :deep(.el-select__wrapper) {
  background: var(--panel-bg) !important;
}

.editor-actions :deep(.el-button:not(.el-button--primary):not(.el-button--success)) {
  background: var(--panel-subtle-bg) !important;
}

.save-status {
  font-size: 13px;
  color: var(--success-color);
}

.last-edited {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-muted);
}

.editor-content {
  flex: 1;
  overflow: hidden;
}

.content-layout {
  display: flex;
  height: 100%;
  transition: all 0.3s ease;
}

.editor-area {
  flex: 1;
  overflow: hidden;
  transition: all 0.3s ease;
}

.content-layout.with-files .editor-area {
  width: 60%;
}

.files-area {
  width: 40%;
  min-width: 400px;
  border-left: 1px solid var(--border-color);
  overflow: hidden;
}

.slide-left-enter-active,
.slide-left-leave-active {
  transition: all 0.3s ease;
}

.slide-left-enter-from {
  transform: translateX(100%);
  opacity: 0;
}

.slide-left-leave-to {
  transform: translateX(100%);
  opacity: 0;
}
</style>
