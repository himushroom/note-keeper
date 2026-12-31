<template>
  <div class="text-editor-container">
    <div class="content-search-bar">
      <el-input
        v-model="searchKeyword"
        placeholder="在当前笔记中搜索"
        :prefix-icon="Search"
        clearable
        @input="handleSearchChange"
        @clear="handleSearchChange"
      />
      <span class="search-count">{{ searchCountLabel }}</span>
      <el-button
        :icon="ArrowUp"
        circle
        title="上一处"
        :disabled="matchPositions.length === 0"
        @click="goToMatch(-1)"
      />
      <el-button
        :icon="ArrowDown"
        circle
        title="下一处"
        :disabled="matchPositions.length === 0"
        @click="goToMatch(1)"
      />
    </div>

    <div ref="editorRef" class="quill-editor"></div>

    <transition name="image-actions">
      <div
        v-if="hoveredImage"
        ref="imageActionsRef"
        class="inline-image-actions"
        :style="imageActionsStyle"
        @mousedown.prevent
        @mouseleave="handleImageActionsLeave"
      >
        <el-button
          :icon="CopyDocument"
          size="small"
          circle
          title="复制图片"
          aria-label="复制图片"
          @click.stop="copyInlineImage"
        />
        <el-button
          :icon="Delete"
          size="small"
          type="danger"
          circle
          title="删除图片"
          aria-label="删除图片"
          @click.stop="deleteInlineImage"
        />
      </div>
    </transition>

    <div class="shortcuts-hint">
      <el-text size="small" type="info">
        快捷键: Ctrl+B(加粗) | Ctrl+I(斜体) | Ctrl+U(下划线) | Ctrl+S(保存)
      </el-text>
      <div class="markdown-controls">
        <span>Markdown 自动转换</span>
        <el-switch
          :model-value="markdownAutoConvert"
          size="small"
          aria-label="Markdown 自动转换"
          @change="handleMarkdownAutoConvertChange"
        />
        <el-button
          :icon="QuestionFilled"
          text
          circle
          size="small"
          aria-label="Markdown 自动转换说明"
          title="查看 Markdown 自动转换说明"
          @click="markdownHelpVisible = true"
        />
      </div>
    </div>

    <MarkdownHelpDialog v-model="markdownHelpVisible" />

    <el-dialog
      v-model="imagePreviewVisible"
      class="image-preview-dialog"
      width="min(1280px, 96vw)"
      :show-close="false"
      append-to-body
      @closed="closeImagePreview"
    >
      <template #header>
        <div class="image-preview-header">
          <span>图片预览 {{ previewImages.length ? `${previewImageIndex + 1} / ${previewImages.length}` : "" }}</span>
          <el-button text @click="closeImagePreview">关闭</el-button>
        </div>
      </template>
      <div class="image-preview-content">
        <el-button
          class="image-preview-nav image-preview-prev"
          :icon="ArrowLeft"
          circle
          :disabled="previewImages.length < 2"
          @click="switchPreviewImage(-1)"
        />
        <div
          ref="previewStageRef"
          class="image-preview-stage"
          :class="{ dragging: isPreviewDragging, movable: previewScale > 1 }"
          @wheel.prevent="handlePreviewWheel"
          @pointerdown.prevent="startPreviewDrag"
          @dragstart.prevent
          @selectstart.prevent
        >
          <img
            v-if="previewImageSrc"
            ref="previewImageRef"
            class="image-preview"
            :src="previewImageSrc"
            :style="previewImageStyle"
            @load="handlePreviewImageLoad"
            alt="笔记图片预览"
            draggable="false"
          />
        </div>
        <el-button
          class="image-preview-nav image-preview-next"
          :icon="ArrowRight"
          circle
          :disabled="previewImages.length < 2"
          @click="switchPreviewImage(1)"
        />
      </div>
      <div class="image-preview-controls">
        <el-tooltip content="缩小" placement="top">
          <el-button :icon="ZoomOut" circle size="small" @click="zoomPreview(1 / 1.2)" />
        </el-tooltip>
        <el-tooltip content="放大" placement="top">
          <el-button :icon="ZoomIn" circle size="small" @click="zoomPreview(1.2)" />
        </el-tooltip>
        <el-tooltip content="左转" placement="top">
          <el-button :icon="RefreshLeft" circle size="small" @click="rotatePreview(-90)" />
        </el-tooltip>
        <el-tooltip content="右转" placement="top">
          <el-button :icon="RefreshRight" circle size="small" @click="rotatePreview(90)" />
        </el-tooltip>
        <el-tooltip content="重置" placement="top">
          <el-button :icon="Refresh" circle size="small" @click="resetPreviewTransform" />
        </el-tooltip>
        <el-button type="primary" size="small" @click="applyPreviewTransform">应用</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, watch, onMounted, onBeforeUnmount } from "vue";
import Quill from "quill";
import "quill/dist/quill.snow.css";
import { storeToRefs } from "pinia";
import { useNotesStore } from "../stores/notes";
import { ElMessage, ElMessageBox } from "element-plus";
import { createMarkdownBindings } from "./text-editor/markdown-shortcuts.mjs";
import MarkdownHelpDialog from "./text-editor/MarkdownHelpDialog.vue";
import {
  Search,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  RefreshLeft,
  RefreshRight,
  Refresh,
  QuestionFilled,
  CopyDocument,
  Delete,
} from "@element-plus/icons-vue";

const { ipcRenderer } = window.require("electron");

const props = defineProps({
  note: {
    type: Object,
    required: true,
  },
});

const emit = defineEmits(["update"]);

const notesStore = useNotesStore();
const { noteSearchRequest } = storeToRefs(notesStore);
const editorRef = ref(null);
const searchKeyword = ref("");
const matchPositions = ref([]);
const currentMatchIndex = ref(-1);
const imagePreviewVisible = ref(false);
const previewImages = ref([]);
const previewImageIndex = ref(0);
const previewStageRef = ref(null);
const previewImageRef = ref(null);
const hoveredImage = ref(null);
const imageActionsRef = ref(null);
const imageActionsStyle = ref({});
const previewScale = ref(1);
const previewRotation = ref(0);
const previewTranslateX = ref(0);
const previewTranslateY = ref(0);
const previewNaturalWidth = ref(0);
const previewNaturalHeight = ref(0);
const previewStageSize = ref({ width: 0, height: 0 });
const isPreviewDragging = ref(false);
const markdownHelpVisible = ref(false);
const markdownAutoConvert = computed(() => props.note.markdownAutoConvert !== false);
let quillInstance = null;
let isUpdating = false;
let searchSelectTimer = null;
let previewDragStart = null;
let previewDragTarget = null;
let previewStageObserver = null;

const searchCountLabel = computed(() => {
  if (!searchKeyword.value.trim()) return "";
  if (matchPositions.value.length === 0) return "0/0";
  return `${currentMatchIndex.value + 1}/${matchPositions.value.length}`;
});

const previewImageSrc = computed(() => previewImages.value[previewImageIndex.value] || "");

const previewFitScale = computed(() => {
  const { width, height } = previewStageSize.value;
  if (!width || !height || !previewNaturalWidth.value || !previewNaturalHeight.value) {
    return 1;
  }

  return Math.min(
    1,
    width / previewNaturalWidth.value,
    height / previewNaturalHeight.value,
  );
});

watch(previewStageRef, (stage, previousStage) => {
  if (previousStage && previewStageObserver) {
    previewStageObserver.unobserve(previousStage);
  }
  if (!stage) {
    previewStageSize.value = { width: 0, height: 0 };
    return;
  }
  if (!previewStageObserver) {
    previewStageObserver = new ResizeObserver(() => {
      if (previewStageRef.value) {
        previewStageSize.value = {
          width: previewStageRef.value.clientWidth,
          height: previewStageRef.value.clientHeight,
        };
      }
    });
  }
  previewStageSize.value = { width: stage.clientWidth, height: stage.clientHeight };
  previewStageObserver.observe(stage);
}, { flush: "post" });

const previewRenderedScale = computed(() => previewFitScale.value * previewScale.value);

const previewImageStyle = computed(() => ({
  width: previewNaturalWidth.value ? `${previewNaturalWidth.value}px` : "auto",
  height: previewNaturalHeight.value ? `${previewNaturalHeight.value}px` : "auto",
  transform: `translate(${previewTranslateX.value}px, ${previewTranslateY.value}px) rotate(${previewRotation.value}deg) scale(${previewRenderedScale.value})`,
}));

const quillOptions = {
  theme: "snow",
  placeholder:
    "开始记录你的想法...\n\n快捷键提示：\n• Ctrl+B: 加粗\n• Ctrl+I: 斜体\n• Ctrl+U: 下划线\n• Ctrl+S: 保存",
  modules: {
    keyboard: {
      bindings: createMarkdownBindings(
        Quill.import("delta"),
        () => markdownAutoConvert.value,
        Quill.import("modules/keyboard").DEFAULTS.bindings["list autofill"],
      ),
    },
    toolbar: {
      container: [
        [{ header: [1, 2, 3, false] }],
        ["bold", "italic", "underline", "strike"],
        [{ color: [] }, { background: [] }],
        [{ list: "ordered" }, { list: "bullet" }],
        ["blockquote", "code-block"],
        [{ align: [] }],
        ["link", "image"],
        ["clean"],
      ],
    },
  },
};

onMounted(() => {
  if (!editorRef.value) return;

  quillInstance = new Quill(editorRef.value, quillOptions);

  if (props.note.content) {
    if (props.note.content.startsWith("<")) {
      quillInstance.root.innerHTML = props.note.content;
    } else {
      quillInstance.setText(props.note.content);
    }
  }
  // 同步初始化产生的 DOM 变更，避免打开笔记时被当作编辑。
  quillInstance.update("silent");

  quillInstance.on("text-change", () => {
    if (!isUpdating) {
      emit("update", { content: quillInstance.root.innerHTML });
      refreshSearchResults();
    }
  });

  quillInstance.root.addEventListener("click", handleEditorClick);
  quillInstance.root.addEventListener("mouseover", handleImageMouseOver);
  quillInstance.root.addEventListener("mouseout", handleImageMouseOut);
  quillInstance.root.addEventListener("scroll", hideImageActions);
  window.addEventListener("resize", hideImageActions);
  ipcRenderer.on("undo-text-editor", handleContextMenuUndo);
  document.addEventListener("keydown", handlePreviewKeydown);
  window.addEventListener("pointermove", movePreviewDrag, { passive: false });
  window.addEventListener("pointerup", endPreviewDrag);
  window.addEventListener("pointercancel", endPreviewDrag);

  quillInstance.keyboard.addBinding({
    key: "S",
    ctrlKey: true,
    handler: () => {
      emit("update", { content: quillInstance.root.innerHTML });
      return false;
    },
  });

  setTimeout(() => {
    setChineseTooltips();
  }, 100);

  quillInstance.focus();
});

const handleMarkdownAutoConvertChange = (enabled) => {
  emit("update", { markdownAutoConvert: enabled });
};

const handleContextMenuUndo = () => {
  quillInstance?.history.undo();
};

const refreshSearchResults = (shouldLocate = false) => {
  const keyword = searchKeyword.value.trim();
  if (!quillInstance || !keyword) {
    matchPositions.value = [];
    currentMatchIndex.value = -1;
    return;
  }

  const text = quillInstance.getText().toLocaleLowerCase();
  const normalizedKeyword = keyword.toLocaleLowerCase();
  const positions = [];
  let startIndex = 0;
  let matchIndex = text.indexOf(normalizedKeyword, startIndex);

  while (matchIndex !== -1) {
    positions.push(matchIndex);
    startIndex = matchIndex + normalizedKeyword.length;
    matchIndex = text.indexOf(normalizedKeyword, startIndex);
  }

  matchPositions.value = positions;
  currentMatchIndex.value = positions.length ? 0 : -1;
  if (shouldLocate && positions.length) {
    selectCurrentMatch();
  }
};

const selectCurrentMatch = () => {
  const position = matchPositions.value[currentMatchIndex.value];
  const length = searchKeyword.value.trim().length;
  if (position === undefined || !length || !quillInstance) return;

  quillInstance.setSelection(position, length, "silent");
  centerCurrentMatch(position, length);
};

const centerCurrentMatch = (position, length) => {
  const scrollContainer = quillInstance?.root;
  const quillContainer = editorRef.value;
  if (!scrollContainer || !quillContainer || !quillInstance) return;

  requestAnimationFrame(() => {
    const bounds = quillInstance.getBounds(position, length);
    if (!bounds) return;

    const rootTop =
      scrollContainer.getBoundingClientRect().top -
      quillContainer.getBoundingClientRect().top;
    const targetTop = Math.max(
      0,
      scrollContainer.scrollTop + bounds.top - rootTop -
        (scrollContainer.clientHeight - bounds.height) / 2,
    );
    scrollContainer.scrollTop = targetTop;
  });
};

const handleSearchChange = () => {
  refreshSearchResults();
  clearTimeout(searchSelectTimer);

  if (matchPositions.value.length) {
    searchSelectTimer = setTimeout(() => {
      selectCurrentMatch();
    }, 350);
  }
};

const goToMatch = (direction) => {
  const total = matchPositions.value.length;
  if (!total) return;

  currentMatchIndex.value = (currentMatchIndex.value + direction + total) % total;
  selectCurrentMatch();
};

watch(
  noteSearchRequest,
  async ({ keyword }) => {
    searchKeyword.value = keyword;
    clearTimeout(searchSelectTimer);
    if (!keyword) {
      matchPositions.value = [];
      currentMatchIndex.value = -1;
      return;
    }

    await nextTick();
    refreshSearchResults(true);
  },
  { immediate: true, flush: "post" },
);

const handleEditorClick = (event) => {
  if (!(event.target instanceof HTMLImageElement)) return;

  hideImageActions();
  const images = Array.from(quillInstance.root.querySelectorAll("img"));
  const imageIndex = images.indexOf(event.target);
  if (imageIndex === -1) return;

  previewImages.value = images.map((image) => image.src);
  previewImageIndex.value = imageIndex;
  resetPreviewImageSize();
  resetPreviewTransform();
  imagePreviewVisible.value = true;
};

const hideImageActions = () => {
  hoveredImage.value = null;
};

const handleImageMouseOver = (event) => {
  if (!(event.target instanceof HTMLImageElement)) return;
  const image = event.target;
  const rect = image.getBoundingClientRect();
  const editorRect = quillInstance.root.getBoundingClientRect();
  const right = Math.min(rect.right, editorRect.right, window.innerWidth);
  const top = Math.max(rect.top, editorRect.top, 0);
  if (right <= rect.left || top >= rect.bottom) return;
  hoveredImage.value = image;
  imageActionsStyle.value = {
    left: `${Math.max(editorRect.left, right - 66)}px`,
    top: `${top + 4}px`,
  };
};

const handleImageMouseOut = (event) => {
  if (event.target !== hoveredImage.value) return;
  if (imageActionsRef.value?.contains(event.relatedTarget)) return;
  hideImageActions();
};

const handleImageActionsLeave = (event) => {
  if (event.relatedTarget === hoveredImage.value) return;
  hideImageActions();
};

const switchPreviewImage = (direction) => {
  const total = previewImages.value.length;
  if (total < 2) return;
  previewImageIndex.value = (previewImageIndex.value + direction + total) % total;
  resetPreviewImageSize();
  resetPreviewTransform();
};

const closeImagePreview = () => {
  imagePreviewVisible.value = false;
  previewImages.value = [];
  previewImageIndex.value = 0;
  resetPreviewImageSize();
  resetPreviewTransform();
};

const clampPreviewScale = (value) => Math.max(0.25, Math.min(5, value));

const resetPreviewTransform = () => {
  if (
    previewDragTarget &&
    previewDragStart &&
    previewDragTarget.hasPointerCapture(previewDragStart.pointerId)
  ) {
    previewDragTarget.releasePointerCapture(previewDragStart.pointerId);
  }
  previewScale.value = 1;
  previewRotation.value = 0;
  previewTranslateX.value = 0;
  previewTranslateY.value = 0;
  isPreviewDragging.value = false;
  previewDragStart = null;
  previewDragTarget = null;
};

const resetPreviewImageSize = () => {
  previewNaturalWidth.value = 0;
  previewNaturalHeight.value = 0;
};

const handlePreviewImageLoad = () => {
  const image = previewImageRef.value;
  if (!image) return;

  previewNaturalWidth.value = image.naturalWidth;
  previewNaturalHeight.value = image.naturalHeight;
};

const copyInlineImage = async () => {
  const image = hoveredImage.value;
  if (!image?.complete || !image.naturalWidth) {
    ElMessage.warning("图片尚未加载完成");
    return;
  }

  try {
    let imageData = image.currentSrc || image.src;
    if (!imageData.startsWith("data:image/")) {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("无法读取图片");
      context.drawImage(image, 0, 0);
      imageData = canvas.toDataURL("image/png");
    }

    const result = await ipcRenderer.invoke("copy-image-to-clipboard", imageData);
    if (!result.success) throw new Error(result.error);
    ElMessage.success("图片已复制");
  } catch (error) {
    ElMessage.error(`复制图片失败：${error.message}`);
  }
};

const deleteInlineImage = async () => {
  const editor = quillInstance;
  const noteId = props.note.id;
  const image = hoveredImage.value;
  if (!editor || !image) {
    ElMessage.warning("未找到要删除的图片");
    return;
  }

  try {
    await ElMessageBox.confirm("确定要从笔记中删除这张图片吗？", "删除图片", {
      confirmButtonText: "删除",
      cancelButtonText: "取消",
      type: "warning",
    });
  } catch {
    return;
  }

  if (props.note.id !== noteId || quillInstance !== editor || !editor.root.contains(image)) {
    ElMessage.warning("笔记内容已变化，请重新选择图片");
    return;
  }
  const blot = Quill.find(image);
  if (!blot) {
    ElMessage.error("未找到要删除的图片");
    return;
  }
  const index = editor.getIndex(blot);
  editor.history.cutoff();
  editor.deleteText(index, 1, "user");
  editor.history.cutoff();

  hideImageActions();
  ElMessage.success("图片已删除");
};

const updatePreviewScale = (nextScale, pointerX = 0, pointerY = 0) => {
  const scale = clampPreviewScale(nextScale);
  const ratio = scale / previewScale.value;

  previewTranslateX.value = pointerX - ratio * (pointerX - previewTranslateX.value);
  previewTranslateY.value = pointerY - ratio * (pointerY - previewTranslateY.value);
  previewScale.value = scale;
};

const zoomPreview = (factor) => {
  updatePreviewScale(previewScale.value * factor);
};

const handlePreviewWheel = (event) => {
  const stage = previewStageRef.value;
  if (!stage) return;

  const rect = stage.getBoundingClientRect();
  const pointerX = event.clientX - rect.left - rect.width / 2;
  const pointerY = event.clientY - rect.top - rect.height / 2;
  const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
  updatePreviewScale(previewScale.value * factor, pointerX, pointerY);
};

const startPreviewDrag = (event) => {
  if (previewScale.value <= 1) return;

  event.preventDefault();
  event.currentTarget.setPointerCapture(event.pointerId);
  previewDragTarget = event.currentTarget;
  isPreviewDragging.value = true;
  previewDragStart = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    translateX: previewTranslateX.value,
    translateY: previewTranslateY.value,
  };
};

const movePreviewDrag = (event) => {
  if (!previewDragStart || previewDragStart.pointerId !== event.pointerId) return;

  event.preventDefault();
  previewTranslateX.value = previewDragStart.translateX + event.clientX - previewDragStart.clientX;
  previewTranslateY.value = previewDragStart.translateY + event.clientY - previewDragStart.clientY;
};

const endPreviewDrag = (event) => {
  if (!previewDragStart || previewDragStart.pointerId !== event.pointerId) return;

  if (previewDragTarget?.hasPointerCapture(event.pointerId)) {
    previewDragTarget.releasePointerCapture(event.pointerId);
  }
  isPreviewDragging.value = false;
  previewDragStart = null;
  previewDragTarget = null;
};

const rotatePreview = (degrees) => {
  previewRotation.value = (previewRotation.value + degrees + 360) % 360;
};

const applyPreviewTransform = () => {
  const stage = previewStageRef.value;
  const image = previewImageRef.value;
  if (!stage || !image || !image.complete || !image.naturalWidth) {
    ElMessage.error("图片尚未加载完成，请稍后重试");
    return;
  }

  try {
    const outputScale = Math.min(
      2,
      Math.max(
        1,
        image.naturalWidth / Math.max(1, image.naturalWidth * previewRenderedScale.value),
        image.naturalHeight / Math.max(1, image.naturalHeight * previewRenderedScale.value),
      ),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(stage.clientWidth * outputScale);
    canvas.height = Math.round(stage.clientHeight * outputScale);

    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法创建图片画布");

    context.scale(outputScale, outputScale);
    context.translate(
      stage.clientWidth / 2 + previewTranslateX.value,
      stage.clientHeight / 2 + previewTranslateY.value,
    );
    context.rotate((previewRotation.value * Math.PI) / 180);
    context.scale(previewRenderedScale.value, previewRenderedScale.value);
    context.drawImage(
      image,
      -image.offsetWidth / 2,
      -image.offsetHeight / 2,
      image.offsetWidth,
      image.offsetHeight,
    );

    const nextSrc = canvas.toDataURL("image/png");
    const images = quillInstance?.root.querySelectorAll("img");
    const targetImage = images?.[previewImageIndex.value];
    if (!targetImage) throw new Error("未找到要应用的笔记图片");

    targetImage.src = nextSrc;
    quillInstance.update("silent");
    previewImages.value.splice(previewImageIndex.value, 1, nextSrc);
    emit("update", { content: quillInstance.root.innerHTML });
    resetPreviewTransform();
    ElMessage.success("图片编辑已应用");
  } catch (error) {
    console.error("应用图片编辑失败:", error);
    ElMessage.error("无法应用图片编辑，请确认图片允许处理");
  }
};

const handlePreviewKeydown = (event) => {
  if (!imagePreviewVisible.value) return;

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    switchPreviewImage(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    switchPreviewImage(1);
  } else if (event.key === "Escape") {
    event.preventDefault();
    closeImagePreview();
  }
};

const setChineseTooltips = () => {
  const toolbar = editorRef.value?.querySelector(".ql-toolbar");
  if (!toolbar) return;

  const headerPicker = toolbar.querySelector(".ql-header");
  if (headerPicker) {
    headerPicker.setAttribute("title", "标题");
    const options = toolbar.querySelectorAll(".ql-header .ql-picker-item");
    options.forEach((option) => {
      const value = option.getAttribute("data-value");
      if (value === "1") option.textContent = "标题1";
      else if (value === "2") option.textContent = "标题2";
      else if (value === "3") option.textContent = "标题3";
      else option.textContent = "正文";
    });
  }

  toolbar.querySelector(".ql-bold")?.setAttribute("title", "加粗 (Ctrl+B)");
  toolbar.querySelector(".ql-italic")?.setAttribute("title", "斜体 (Ctrl+I)");
  toolbar
    .querySelector(".ql-underline")
    ?.setAttribute("title", "下划线 (Ctrl+U)");
  toolbar.querySelector(".ql-strike")?.setAttribute("title", "删除线");
  toolbar.querySelector(".ql-blockquote")?.setAttribute("title", "引用");
  toolbar.querySelector(".ql-code-block")?.setAttribute("title", "代码块");
  toolbar.querySelector(".ql-color")?.setAttribute("title", "字体颜色");
  toolbar.querySelector(".ql-background")?.setAttribute("title", "背景颜色");

  const listButtons = toolbar.querySelectorAll(".ql-list");
  listButtons.forEach((btn) => {
    const value = btn.getAttribute("value");
    if (value === "ordered") btn.setAttribute("title", "有序列表");
    else if (value === "bullet") btn.setAttribute("title", "无序列表");
  });

  toolbar.querySelector(".ql-align")?.setAttribute("title", "对齐方式");
  toolbar.querySelector(".ql-link")?.setAttribute("title", "插入链接");
  toolbar.querySelector(".ql-image")?.setAttribute("title", "插入图片");
  toolbar.querySelector(".ql-clean")?.setAttribute("title", "清除格式");
};

watch(
  () => props.note.id,
  (newId, oldId) => {
    if (quillInstance && newId !== oldId) {
      if (imagePreviewVisible.value) closeImagePreview();
      hideImageActions();
      isUpdating = true;
      quillInstance.setText("");

      if (props.note.content) {
        if (props.note.content.startsWith("<")) {
          quillInstance.root.innerHTML = props.note.content;
        } else {
          quillInstance.setText(props.note.content);
        }
      }

      quillInstance.update("silent");
      quillInstance.setSelection(0, 0);
      isUpdating = false;
      refreshSearchResults(true);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  previewStageObserver?.disconnect();
  clearTimeout(searchSelectTimer);
  quillInstance?.root.removeEventListener("click", handleEditorClick);
  quillInstance?.root.removeEventListener("mouseover", handleImageMouseOver);
  quillInstance?.root.removeEventListener("mouseout", handleImageMouseOut);
  quillInstance?.root.removeEventListener("scroll", hideImageActions);
  window.removeEventListener("resize", hideImageActions);
  ipcRenderer.removeListener("undo-text-editor", handleContextMenuUndo);
  document.removeEventListener("keydown", handlePreviewKeydown);
  window.removeEventListener("pointermove", movePreviewDrag);
  window.removeEventListener("pointerup", endPreviewDrag);
  window.removeEventListener("pointercancel", endPreviewDrag);
  quillInstance = null;
});
</script>

<style scoped>
.text-editor-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface-bg);
}

.inline-image-actions {
  position: fixed;
  z-index: 10;
  display: flex;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--panel-bg);
  box-shadow: 0 2px 8px var(--shadow-soft);
}

.image-actions-enter-active,
.image-actions-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.image-actions-enter-from,
.image-actions-leave-to {
  opacity: 0;
  transform: translateY(5px) scale(0.96);
}

.image-actions-leave-active {
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .image-actions-enter-active,
  .image-actions-leave-active {
    transition: none;
  }
}

.inline-image-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.content-search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--border-color);
  background: var(--panel-bg);
}

.content-search-bar :deep(.el-input) {
  flex: 1;
}

.content-search-bar :deep(.el-button) {
  flex: 0 0 auto;
}

.search-count {
  min-width: 36px;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
}

.quill-editor {
  flex: 1;
  display: flex;
  flex-direction: column;
}

:deep(.ql-container) {
  flex: 1;
  font-size: 16px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
    "Helvetica Neue", Arial, sans-serif;
  border: none;
  overflow-y: auto;
  background: var(--surface-bg);
}

:deep(.ql-editor) {
  padding: 30px;
  min-height: 100%;
  line-height: 1.8;
  color: var(--text-primary);
}

:deep(.ql-editor.ql-blank::before) {
  color: var(--quill-placeholder);
  font-style: normal;
  left: 30px;
}

:deep(.ql-editor img) {
  cursor: zoom-in;
}

:deep(.ql-toolbar) {
  border: none;
  border-bottom: 1px solid var(--border-color);
  background: var(--quill-toolbar-bg);
  padding: 15px 20px;
}

:deep(.ql-toolbar .ql-stroke) {
  stroke: var(--quill-toolbar-icon);
}

:deep(.ql-toolbar .ql-fill) {
  fill: var(--quill-toolbar-icon);
}

:deep(.ql-toolbar .ql-picker) {
  color: var(--quill-toolbar-icon);
}

:deep(.ql-toolbar button:hover),
:deep(.ql-toolbar button:focus),
:deep(.ql-toolbar button.ql-active),
:deep(.ql-toolbar .ql-picker-label:hover),
:deep(.ql-toolbar .ql-picker-label.ql-active) {
  color: var(--accent-color);
}

:deep(.ql-toolbar button:hover .ql-stroke),
:deep(.ql-toolbar button:focus .ql-stroke),
:deep(.ql-toolbar button.ql-active .ql-stroke),
:deep(.ql-toolbar .ql-picker-label:hover .ql-stroke),
:deep(.ql-toolbar .ql-picker-label.ql-active .ql-stroke) {
  stroke: var(--accent-color);
}

:deep(.ql-toolbar button:hover .ql-fill),
:deep(.ql-toolbar button:focus .ql-fill),
:deep(.ql-toolbar button.ql-active .ql-fill),
:deep(.ql-toolbar .ql-picker-label:hover .ql-fill),
:deep(.ql-toolbar .ql-picker-label.ql-active .ql-fill) {
  fill: var(--accent-color);
}

:deep(.ql-picker-options) {
  background: var(--dropdown-bg);
  border: 1px solid var(--border-color);
  box-shadow: 0 2px 12px var(--shadow-soft);
}

:deep(.ql-picker-item:hover) {
  color: var(--accent-color);
}

.shortcuts-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 10px 20px;
  background: var(--panel-subtle-bg);
  border-top: 1px solid var(--border-color);
  text-align: center;
}

.markdown-controls {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}

.image-preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-right: 32px;
  color: var(--text-primary);
}

:global(.image-preview-dialog.el-dialog) {
  display: flex;
  flex-direction: column;
  height: 96vh;
  margin: 2vh auto;
}

:global(.image-preview-dialog .el-dialog__header) {
  flex: none;
}

:global(.image-preview-dialog .el-dialog__body) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.image-preview-content {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 0 56px;
}

.image-preview-stage {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  cursor: zoom-in;
  touch-action: none;
}

.image-preview-stage.movable {
  cursor: grab;
}

.image-preview-stage.dragging {
  cursor: grabbing;
}

.image-preview {
  display: block;
  max-width: none;
  max-height: none;
  transform-origin: center center;
  user-select: none;
  pointer-events: none;
  will-change: transform;
}

.image-preview-nav {
  position: absolute;
  top: 50%;
  z-index: 1;
  transform: translateY(-50%);
}

.image-preview-prev {
  left: 10px;
}

.image-preview-next {
  right: 10px;
}

.image-preview-controls {
  display: flex;
  flex: none;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}
</style>
