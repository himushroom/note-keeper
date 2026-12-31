<template>
  <div class="note-list-container">
    <div class="list-header" v-show="!collapsed">
      <h2 class="app-title">
        <el-icon><Memo /></el-icon>
        我的笔记
      </h2>

      <div class="header-actions">
        <el-tooltip content="窗口置顶" placement="bottom">
          <el-switch
            :model-value="alwaysOnTop"
            @change="handleToggleTop"
            :active-icon="Lock"
            :inactive-icon="Unlock"
            inline-prompt
            size="large"
          />
        </el-tooltip>

        <div class="opacity-control">
          <el-tooltip content="调节窗口透明度" placement="bottom">
            <div class="opacity-slider-wrapper">
              <el-icon class="opacity-icon"><View /></el-icon>
              <el-slider
                :model-value="windowOpacity"
                @input="handleOpacityChange"
                :min="0.3"
                :max="1.0"
                :step="0.05"
                :show-tooltip="true"
                :format-tooltip="formatOpacity"
                style="width: 100px"
              />
            </div>
          </el-tooltip>
        </div>
      </div>

      <div class="action-buttons">
        <el-button
          type="primary"
          :icon="DocumentAdd"
          @click="handleCreate('text')"
          size="small"
        >
          文字笔记
        </el-button>
        <el-button
          type="success"
          :icon="Brush"
          @click="handleCreate('canvas')"
          size="small"
        >
          画板笔记
        </el-button>
      </div>

      <div v-if="selectedIds.length > 0" class="batch-actions">
        <span class="selected-count">已选 {{ selectedIds.length }} 项</span>
        <el-button
          type="danger"
          size="small"
          :icon="Delete"
          @click="handleBatchDelete"
        >
          批量删除
        </el-button>
        <el-button size="small" @click="selectedIds = []">取消</el-button>
      </div>

      <el-input
        v-model="searchKeyword"
        class="global-search"
        placeholder="搜索标题或笔记内容"
        :prefix-icon="Search"
        clearable
      />
    </div>

    <div
      class="category-filter"
      :class="{ collapsed: !categoryExpanded }"
      v-show="!collapsed"
    >
      <div class="category-header" @click="categoryExpanded = !categoryExpanded">
        <div class="category-title">
          <el-icon :class="{ rotated: categoryExpanded }">
            <ArrowRight />
          </el-icon>
          <span>分类</span>
        </div>
        <el-tag v-if="currentCategory" size="small" type="primary">
          {{ currentCategory }}
        </el-tag>
      </div>

      <transition name="category-expand">
        <div v-show="categoryExpanded" class="category-list">
          <div
            class="category-item"
            :class="{ active: currentCategory === null }"
            @click="currentCategory = null"
          >
            <el-icon><FolderOpened /></el-icon>
            <span class="category-name">全部</span>
            <el-tag size="small">{{ notes.length }}</el-tag>
          </div>

          <div
            v-for="cat in categories"
            :key="cat"
            class="category-item"
            :class="{ active: currentCategory === cat }"
            @click="currentCategory = cat"
          >
            <el-icon><Folder /></el-icon>
            <span class="category-name">{{ cat }}</span>
            <div class="category-right">
              <el-tag size="small" class="category-count">
                {{ getNoteCountByCategory(cat) }}
              </el-tag>
              <div class="category-actions" @click.stop>
                <el-icon title="重命名" @click="handleRenameCategory(cat)">
                  <Edit />
                </el-icon>
                <el-icon
                  class="delete-icon"
                  title="删除"
                  @click="handleDeleteCategory(cat)"
                >
                  <Delete />
                </el-icon>
              </div>
            </div>
          </div>

          <div class="category-item add-category" @click="handleAddCategory">
            <el-icon><Plus /></el-icon>
            <span class="category-name">添加分类</span>
          </div>
        </div>
      </transition>
    </div>

    <div class="notes-list" v-show="!collapsed">
      <el-checkbox-group v-model="selectedIds">
        <transition-group name="list" tag="div">
          <div
            v-for="note in filteredNotes"
            :key="note.id"
            class="note-item"
            :class="{
              active: currentNote?.id === note.id,
              selected: selectedIds.includes(note.id),
            }"
            @click="handleSelectNote(note)"
          >
            <div v-if="note.isPinned" class="pinned-indicator" title="已置顶">
              <el-icon><PinIcon /></el-icon>
            </div>
            <el-checkbox :value="note.id" class="note-checkbox" @click.stop />

            <div class="note-content">
              <div class="note-header">
                <el-icon
                  class="note-type-icon"
                  :color="note.type === 'text' ? 'var(--el-color-primary)' : 'var(--el-color-success)'"
                >
                  <Document v-if="note.type === 'text'" />
                  <Brush v-else />
                </el-icon>
                <span class="note-title">{{ note.title || "新笔记" }}</span>
              </div>

              <div class="note-preview">
                {{ getPreview(note) }}
              </div>

              <div class="note-footer">
                <span class="note-time">{{ formatTime(note.updatedAt) }}</span>
                <el-tag
                  v-if="note.category && !currentCategory"
                  class="note-category"
                  size="small"
                  type="primary"
                >
                  {{ note.category }}
                </el-tag>
              </div>
            </div>

            <el-button
              class="pin-btn"
              :icon="PinIcon"
              :title="note.isPinned ? '取消置顶' : '置顶笔记'"
              :aria-label="note.isPinned ? '取消置顶' : '置顶笔记'"
              circle
              size="small"
              @click.stop="handleTogglePin(note)"
            />
            <el-button
              class="delete-btn"
              type="danger"
              :icon="Delete"
              circle
              size="small"
              @click.stop="handleDelete(note.id)"
            />
          </div>
        </transition-group>
      </el-checkbox-group>

      <div v-if="notes.length === 0" class="empty-list">
        <el-empty description="还没有笔记，创建一个吧" :image-size="120" />
      </div>
      <div v-else-if="filteredNotes.length === 0" class="empty-list">
        <el-empty description="没有找到匹配的文字笔记" :image-size="100" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import { useNotesStore } from "../stores/notes";
import { storeToRefs } from "pinia";
import { ElMessageBox, ElMessage } from "element-plus";
import {
  DocumentAdd,
  Brush,
  Delete,
  Document,
  Memo,
  Lock,
  Unlock,
  View,
  Folder,
  FolderOpened,
  Plus,
  ArrowRight,
  Edit,
  Search,
} from "@element-plus/icons-vue";
import PinIcon from "./icons/PinIcon.vue";

defineProps({
  collapsed: {
    type: Boolean,
    default: false,
  },
});

const notesStore = useNotesStore();
const { notes, currentNote, alwaysOnTop, windowOpacity, categories } =
  storeToRefs(notesStore);

const selectedIds = ref([]);
const currentCategory = ref(null);
const categoryExpanded = ref(false);
const searchKeyword = ref("");

const filteredNotes = computed(() => {
  const keyword = searchKeyword.value.trim().toLocaleLowerCase();

  return notes.value
    .filter((note) => {
      if (keyword) {
        if (note.type !== "text") return false;
        const title = (note.title || "").toLocaleLowerCase();
        const content = getPlainText(note.content).toLocaleLowerCase();
        return title.includes(keyword) || content.includes(keyword);
      }
      return currentCategory.value === null || note.category === currentCategory.value;
    })
    .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
});

const handleTogglePin = async (note) => {
  try {
    await notesStore.toggleNotePin(note.id);
  } catch (error) {
    ElMessage.error(`保存失败：${error.message}`);
  }
};

const getPlainText = (content) => {
  if (!content) return "";
  if (!content.startsWith("<")) return content;

  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = content;
  return tempDiv.textContent || tempDiv.innerText || "";
};

const getNoteCountByCategory = (category) => {
  return notes.value.filter((note) => note.category === category).length;
};

const handleToggleTop = (value) => {
  notesStore.toggleAlwaysOnTop(value);
};

const handleOpacityChange = (value) => {
  notesStore.setWindowOpacity(value);
};

const formatOpacity = (value) => `${Math.round(value * 100)}%`;

const handleCreate = (type) => {
  const newNote = notesStore.createNote(type);
  if (currentCategory.value) {
    notesStore.updateNote(newNote.id, { category: currentCategory.value });
  }
  selectedIds.value = [];
};

const handleSelectNote = (note) => {
  notesStore.setCurrentNote(note);
  notesStore.setNoteSearchKeyword(searchKeyword.value.trim());
};

const handleDelete = async (id) => {
  try {
    await ElMessageBox.confirm("确定要删除这个笔记吗？", "提示", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      type: "warning",
    });
    notesStore.deleteNote(id);
    ElMessage.success("删除成功");
  } catch {}
};

const handleBatchDelete = async () => {
  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${selectedIds.value.length} 个笔记吗？`,
      "批量删除",
      {
        confirmButtonText: "确定",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
    notesStore.deleteNotes(selectedIds.value);
    selectedIds.value = [];
    ElMessage.success("批量删除成功");
  } catch {}
};

const getPreview = (note) => {
  if (note.type === "text") {
    if (!note.content) return "空笔记";

    if (note.content.startsWith("<")) {
      const text = getPlainText(note.content);
      return text.trim().slice(0, 50) + (text.length > 50 ? "..." : "");
    }

    return note.content.slice(0, 50) + (note.content.length > 50 ? "..." : "");
  }

  return "画板笔记";
};

const formatTime = (time) => {
  const date = new Date(time);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return "刚刚";
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;

  return `${date.getMonth() + 1}/${date.getDate()}`;
};

const handleAddCategory = async () => {
  try {
    const { value } = await ElMessageBox.prompt("请输入分类名称", "添加分类", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      inputPattern: /\S+/,
      inputErrorMessage: "分类名称不能为空",
    });

    if (value) {
      notesStore.addCategory(value.trim());
      ElMessage.success("添加成功");
    }
  } catch {}
};

const handleRenameCategory = async (category) => {
  try {
    const { value } = await ElMessageBox.prompt("请输入新的分类名称", "重命名分类", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      inputValue: category,
      inputPattern: /\S+/,
      inputErrorMessage: "分类名称不能为空",
    });

    if (value && value.trim() !== category) {
      notesStore.renameCategory(category, value.trim());
      if (currentCategory.value === category) {
        currentCategory.value = value.trim();
      }
      ElMessage.success("重命名成功");
    }
  } catch {}
};

const handleDeleteCategory = async (category) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除分类“${category}”吗？该分类下的笔记将变为无分类。`,
      "删除分类",
      {
        confirmButtonText: "确定",
        cancelButtonText: "取消",
        type: "warning",
      },
    );
    notesStore.deleteCategory(category);
    if (currentCategory.value === category) {
      currentCategory.value = null;
    }
    ElMessage.success("删除成功");
  } catch {}
};
</script>

<style scoped>
.note-list-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: transparent;
}

.list-header {
  padding: 20px;
  border-bottom: 1px solid var(--sidebar-header-border);
  background: var(--sidebar-header-bg);
  color: #ffffff;
}

.app-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 24px;
  margin-bottom: 15px;
  font-weight: 600;
  line-height: 1;
  color: var(--sidebar-header-title);
}

.app-title .el-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  color: var(--sidebar-header-icon);
  transform: translateY(1px);
}

.header-actions {
  margin-bottom: 15px;
  display: flex;
  align-items: center;
  gap: 15px;
}

.opacity-control {
  flex: 1;
  max-width: 200px;
}

.opacity-control :deep(.el-slider) {
  width: calc(100% - 40px) !important;
  margin-left: 5px;
}

.opacity-slider-wrapper {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  background: var(--sidebar-header-soft-bg);
  border-radius: 8px;
}

.opacity-icon {
  font-size: 18px;
  color: #ffffff;
}

.action-buttons {
  display: flex;
  gap: 10px;
}

.action-buttons .el-button {
  flex: 1;
}

.batch-actions {
  margin-top: 15px;
  padding: 10px;
  background: var(--sidebar-header-soft-bg);
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.global-search {
  margin-top: 15px;
}

.selected-count {
  flex: 1;
  font-weight: 600;
}

.category-filter {
  border-bottom: 1px solid var(--border-color);
  background: var(--panel-bg);
  transition: all 0.3s ease;
}

.category-filter.collapsed {
  border-bottom-color: transparent;
}

.category-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  cursor: pointer;
  transition: background 0.2s;
}

.category-header:hover {
  background: var(--panel-hover-bg);
}

.category-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.category-title .el-icon {
  transition: transform 0.3s ease;
  color: var(--text-muted);
}

.category-title .el-icon.rotated {
  transform: rotate(90deg);
}

.category-list {
  padding: 0 10px 10px;
  max-height: 200px;
  overflow-y: auto;
}

.category-expand-enter-active,
.category-expand-leave-active {
  transition: all 0.3s ease;
  overflow: hidden;
}

.category-expand-enter-from,
.category-expand-leave-to {
  max-height: 0;
  opacity: 0;
  padding: 0 10px;
}

.category-expand-enter-to,
.category-expand-leave-from {
  max-height: 200px;
  opacity: 1;
}

.category-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 4px;
  background: transparent;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 14px;
  color: var(--text-secondary);
  position: relative;
}

.category-item .category-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.category-item .category-right {
  display: flex;
  align-items: center;
  margin-left: auto;
  position: relative;
  min-width: 60px;
  justify-content: flex-end;
}

.category-item .category-count {
  position: absolute;
  right: 0;
  transition: opacity 0.2s;
}

.category-item .category-actions {
  display: flex;
  gap: 6px;
  opacity: 0;
  transition: opacity 0.2s;
}

.category-item:hover .category-count {
  opacity: 0;
  pointer-events: none;
}

.category-item:hover .category-actions {
  opacity: 1;
}

.category-item .category-actions .el-icon {
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13px;
  color: var(--text-secondary);
}

.category-item .category-actions .el-icon:hover {
  color: var(--accent-color);
}

.category-item .category-actions .delete-icon:hover {
  color: var(--danger-color);
}

.category-item:hover {
  background: var(--panel-hover-bg);
}

.category-item.active {
  background: var(--panel-active-bg);
  color: var(--accent-color);
  font-weight: 500;
}

.category-item.active .el-icon {
  color: var(--accent-color);
}

.category-item.add-category {
  color: var(--text-muted);
  border: 1px dashed var(--border-color);
}

.category-item.add-category:hover {
  border-color: var(--accent-color);
  color: var(--accent-color);
  background: var(--panel-hover-bg);
}

.category-item .el-icon {
  font-size: 16px;
  flex-shrink: 0;
}

.notes-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
  background: transparent;
}

.note-item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 15px;
  margin-bottom: 10px;
  background: var(--note-card-bg);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.3s ease;
  border: 1px solid var(--note-card-border);
  box-shadow: 0 2px 10px var(--note-card-gap-shadow);
  backdrop-filter: blur(10px);
}

.note-item:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 18px var(--shadow-soft);
  border-color: var(--note-card-hover-border);
}

.pinned-indicator {
  position: absolute;
  top: 16px;
  right: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--accent-color);
  color: #ffffff;
  font-size: 11px;
  pointer-events: none;
}

.note-item:hover .pinned-indicator,
.note-item:has(.pin-btn:focus-visible) .pinned-indicator {
  opacity: 0;
}

.note-item.active {
  border-color: var(--accent-color);
  background: linear-gradient(135deg, var(--accent-soft-bg) 0%, rgba(169, 140, 255, 0.08) 100%);
}

.note-item.selected {
  border-color: var(--accent-color);
  background: var(--panel-active-bg);
}

.note-checkbox {
  margin-top: 5px;
}

.note-checkbox :deep(.el-checkbox__inner) {
  background: var(--checkbox-bg);
  border-color: var(--checkbox-border);
}

.note-content {
  flex: 1;
  min-width: 0;
}

.note-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  min-height: 24px;
}

.note-type-icon {
  font-size: 18px;
  flex-shrink: 0;
}

.note-category {
  position: absolute;
  right: 10px;
  bottom: 8px;
}

.note-title {
  flex: 1;
  font-weight: 600;
  font-size: 15px;
  line-height: 1.5;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-height: 22px;
}

.note-preview {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
  margin-bottom: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.note-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.note-time {
  font-size: 12px;
  color: var(--text-muted);
}

.pin-btn.el-button {
  position: absolute;
  top: 15px;
  right: 48px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
  color: #409eff !important;
  background: var(--tag-primary-bg) !important;
  border-color: var(--tag-primary-border) !important;
}

.pin-btn.el-button:hover,
.pin-btn.el-button:focus {
  color: #409eff !important;
  background: var(--accent-soft-bg) !important;
  border-color: #409eff !important;
}

.pin-btn :deep(.el-icon) {
  color: #409eff;
}

.note-item:hover .pin-btn,
.pin-btn:focus-visible {
  opacity: 1;
  pointer-events: auto;
}

.delete-btn {
  opacity: 0;
  transition: opacity 0.3s, background-color 0.2s ease, border-color 0.2s ease,
    color 0.2s ease;
  background: var(--danger-soft-bg);
  border-color: var(--danger-soft-border);
  color: var(--danger-soft-text);
}

.delete-btn:hover,
.delete-btn:focus {
  background: var(--danger-soft-hover-bg);
  border-color: var(--danger-soft-hover-border);
  color: var(--danger-soft-hover-text);
}

.note-item:hover .delete-btn {
  opacity: 1;
}

.empty-list {
  padding: 60px 20px;
  text-align: center;
}

.list-enter-active,
.list-leave-active {
  transition: all 0.3s ease;
}

.list-enter-from {
  opacity: 0;
  transform: translateX(-30px);
}

.list-leave-to {
  opacity: 0;
  transform: translateX(30px);
}
</style>
