<template>
  <div class="canvas-editor-container">
    <div class="canvas-toolbar">
      <el-button-group>
        <el-tooltip content="选择工具 (V)" placement="top">
          <el-button
            @click="setTool('select')"
            :type="currentTool === 'select' ? 'primary' : ''"
          >
            <el-icon><PointerIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="铅笔 (P)" placement="top">
          <el-button
            @click="setTool('pencil')"
            :type="currentTool === 'pencil' ? 'primary' : ''"
          >
            <el-icon><EditPenIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="直线 (L)" placement="top">
          <el-button
            @click="setTool('line')"
            :type="currentTool === 'line' ? 'primary' : ''"
          >
            <el-icon><LineIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="矩形 (R)" placement="top">
          <el-button
            @click="setTool('rect')"
            :type="currentTool === 'rect' ? 'primary' : ''"
          >
            <el-icon><RectIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="圆形 (C)" placement="top">
          <el-button
            @click="setTool('circle')"
            :type="currentTool === 'circle' ? 'primary' : ''"
          >
            <el-icon><CircleIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="文字 (T)" placement="top">
          <el-button
            @click="setTool('text')"
            :type="currentTool === 'text' ? 'primary' : ''"
          >
            <el-icon><FontIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="橡皮擦 (E)" placement="top">
          <el-button
            @click="setTool('eraser')"
            :type="currentTool === 'eraser' ? 'primary' : ''"
          >
            <el-icon><EraserIcon /></el-icon>
          </el-button>
        </el-tooltip>
      </el-button-group>

      <el-divider direction="vertical" />

      <div class="brush-settings">
        <el-tooltip content="画笔颜色" placement="top">
          <el-color-picker
            v-model="brushColor"
            @change="handleBrushColorChange"
            size="small"
          />
        </el-tooltip>

        <el-tooltip content="画笔粗细" placement="top">
          <el-slider
            v-model="brushWidth"
            :min="1"
            :max="50"
            @change="changeBrushWidth"
            style="width: 150px"
          />
        </el-tooltip>

        <span class="brush-size">{{ brushWidth }}px</span>
      </div>

      <el-divider direction="vertical" />

      <el-button-group>
        <el-tooltip content="撤销 (Ctrl+Z)" placement="top">
          <el-button @click="undo">
            <el-icon><BackIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="重做 (Ctrl+Y)" placement="top">
          <el-button @click="redo">
            <el-icon><RightIcon /></el-icon>
          </el-button>
        </el-tooltip>

        <el-tooltip content="清空画布" placement="top">
          <el-button @click="clearCanvas" type="danger">
            <el-icon><DeleteIcon /></el-icon>
          </el-button>
        </el-tooltip>
      </el-button-group>

      <el-divider direction="vertical" />

      <el-tooltip content="背景颜色" placement="top">
        <el-color-picker
          v-model="backgroundColor"
          @change="changeBackground"
          size="small"
        />
      </el-tooltip>
    </div>

    <div class="canvas-wrapper" ref="canvasWrapper" tabindex="0">
      <canvas ref="canvasRef"></canvas>
    </div>

    <div class="shortcuts-hint">
      <el-text size="small" type="info">
        快捷键: V(选择) | P(铅笔) | L(直线) | R(矩形) | C(圆形) | T(文字) | E(橡皮擦)
        | Ctrl+Z(撤销) | Ctrl+Y(重做) | 选中后 Delete(删除)、方向键(移动)
      </el-text>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch, computed } from "vue";
import { fabric } from "fabric";
import { storeToRefs } from "pinia";
import {
  Pointer as PointerIcon,
  EditPen as EditPenIcon,
  Minus as LineIcon,
  Grid as RectIcon,
  CircleCheck as CircleIcon,
  Delete as DeleteIcon,
  RefreshLeft as BackIcon,
  RefreshRight as RightIcon,
  RemoveFilled as EraserIcon,
  Promotion as FontIcon,
} from "@element-plus/icons-vue";
import { ElMessageBox } from "element-plus";
import { useNotesStore } from "../stores/notes";

const props = defineProps({
  note: {
    type: Object,
    required: true,
  },
});

const emit = defineEmits(["update"]);

const notesStore = useNotesStore();
const { theme } = storeToRefs(notesStore);

const canvasRef = ref(null);
const canvasWrapper = ref(null);
const canvas = ref(null);
const currentTool = ref("pencil");
const brushWidth = ref(5);

const defaultCanvasBackground = computed(() => {
  return theme.value === "dark" ? "#111827" : "#ffffff";
});

const backgroundColor = ref(defaultCanvasBackground.value);
const brushColor = ref(theme.value === "dark" ? "#f3f4f6" : "#000000");

let isDrawing = false;
let currentShape = null;
let hasCustomBrushColor = false;

onMounted(() => {
  initCanvas();
  loadCanvasData();
  window.addEventListener("keydown", handleKeydown);
});

onBeforeUnmount(() => {
  if (canvas.value) {
    canvas.value.dispose();
  }
  window.removeEventListener("keydown", handleKeydown);
});

watch(
  () => props.note.id,
  () => {
    hasCustomBrushColor = false;
    loadCanvasData();
  },
);

watch(theme, () => {
  if (!canvas.value) return;
  if (!props.note.canvasData) {
    applyCanvasBackground(defaultCanvasBackground.value, false);
  }
  syncDefaultBrushColor();
});

const getDefaultBrushColor = (background) => {
  if (typeof background !== "string") {
    return theme.value === "dark" ? "#f3f4f6" : "#000000";
  }

  const [red, green, blue, alpha] = new fabric.Color(background).getSource();
  const fallback = theme.value === "dark" ? [17, 24, 39] : [255, 255, 255];
  const opacity = alpha ?? 1;
  const brightness =
    (red * opacity + fallback[0] * (1 - opacity)) * 0.299 +
    (green * opacity + fallback[1] * (1 - opacity)) * 0.587 +
    (blue * opacity + fallback[2] * (1 - opacity)) * 0.114;

  return brightness < 160 ? "#f3f4f6" : "#000000";
};

const syncDefaultBrushColor = () => {
  if (!hasCustomBrushColor) {
    brushColor.value = getDefaultBrushColor(backgroundColor.value);
    if (currentTool.value !== "eraser" && canvas.value?.freeDrawingBrush) {
      canvas.value.freeDrawingBrush.color = brushColor.value;
    }
  }
};

const initCanvas = () => {
  const wrapper = canvasWrapper.value;
  const canvasEl = canvasRef.value;

  canvasEl.width = wrapper.clientWidth;
  canvasEl.height = wrapper.clientHeight;

  canvas.value = new fabric.Canvas(canvasEl, {
    isDrawingMode: true,
    backgroundColor: backgroundColor.value,
    selection: false,
    skipTargetFind: true,
  });

  canvas.value.freeDrawingBrush.color = brushColor.value;
  canvas.value.freeDrawingBrush.width = brushWidth.value;

  canvas.value.on("object:added", saveCanvas);
  canvas.value.on("object:modified", saveCanvas);
  canvas.value.on("object:removed", saveCanvas);

  canvas.value.on("mouse:down", handleMouseDown);
  canvas.value.on("mouse:move", handleMouseMove);
  canvas.value.on("mouse:up", handleMouseUp);
};

const getStoredBackground = () => {
  const noteBackground =
    props.note.canvasData?.background ?? props.note.canvasData?.backgroundColor;

  return noteBackground || defaultCanvasBackground.value;
};

const applyCanvasBackground = (color, shouldSave = true) => {
  if (!canvas.value) return;
  backgroundColor.value = color;
  canvas.value.backgroundColor = color;
  canvas.value.renderAll();
  if (shouldSave) {
    saveCanvas();
  }
};

const loadCanvasData = () => {
  if (!canvas.value) return;

  const storedBackground = getStoredBackground();
  backgroundColor.value = storedBackground;
  syncDefaultBrushColor();

  if (props.note.canvasData) {
    try {
      canvas.value.loadFromJSON(props.note.canvasData, () => {
        canvas.value.backgroundColor = storedBackground;
        if (currentTool.value === "select") {
          canvas.value.getObjects().forEach((object) => {
            object.set("selectable", true);
          });
        }
        canvas.value.renderAll();
      });
    } catch (error) {
      console.error("加载画布数据失败:", error);
    }
  } else {
    canvas.value.clear();
    canvas.value.backgroundColor = storedBackground;
    canvas.value.renderAll();
  }

  if (currentTool.value === "eraser") {
    changeBrushColor(backgroundColor.value);
  }
};

const saveCanvas = () => {
  if (!canvas.value) return;
  const data = canvas.value.toJSON();
  data.background = backgroundColor.value;
  emit("update", { canvasData: data });
};

const setTool = (tool) => {
  currentTool.value = tool;
  canvas.value.skipTargetFind = !["select", "text"].includes(tool);

  if (tool === "select") {
    canvas.value.getObjects().forEach((object) => {
      object.set("selectable", true);
    });
  } else {
    canvas.value.discardActiveObject();
    canvas.value.requestRenderAll();
  }

  if (tool === "select") {
    canvas.value.isDrawingMode = false;
    canvas.value.selection = true;
  } else if (tool === "pencil") {
    canvas.value.isDrawingMode = true;
    canvas.value.selection = false;
    canvas.value.freeDrawingBrush = new fabric.PencilBrush(canvas.value);
    canvas.value.freeDrawingBrush.color = brushColor.value;
    canvas.value.freeDrawingBrush.width = brushWidth.value;
  } else if (tool === "eraser") {
    canvas.value.isDrawingMode = true;
    canvas.value.selection = false;
    canvas.value.freeDrawingBrush = new fabric.PencilBrush(canvas.value);
    canvas.value.freeDrawingBrush.color = backgroundColor.value;
    canvas.value.freeDrawingBrush.width = brushWidth.value * 2;
  } else {
    canvas.value.isDrawingMode = false;
    canvas.value.selection = false;
  }
};

const handleMouseDown = (options) => {
  if (currentTool.value === "select" && !canvas.value.getActiveObject()?.isEditing) {
    canvasWrapper.value?.focus({ preventScroll: true });
  }

  if (["pencil", "eraser", "select"].includes(currentTool.value)) {
    return;
  }

  isDrawing = true;
  const pointer = canvas.value.getPointer(options.e);
  const { x, y } = pointer;

  switch (currentTool.value) {
    case "line":
      currentShape = new fabric.Line([x, y, x, y], {
        stroke: brushColor.value,
        strokeWidth: brushWidth.value,
        selectable: true,
      });
      break;
    case "rect":
      currentShape = new fabric.Rect({
        left: x,
        top: y,
        width: 0,
        height: 0,
        fill: "transparent",
        stroke: brushColor.value,
        strokeWidth: brushWidth.value,
        selectable: true,
      });
      break;
    case "circle":
      currentShape = new fabric.Circle({
        left: x,
        top: y,
        radius: 0,
        fill: "transparent",
        stroke: brushColor.value,
        strokeWidth: brushWidth.value,
        selectable: true,
      });
      break;
    case "text": {
      const text = new fabric.IText("双击编辑文字", {
        left: x,
        top: y,
        fill: brushColor.value,
        fontSize: brushWidth.value * 4,
      });
      canvas.value.add(text);
      canvas.value.setActiveObject(text);
      text.enterEditing();
      return;
    }
  }

  if (currentShape) {
    canvas.value.add(currentShape);
  }
};

const handleMouseMove = (options) => {
  if (!isDrawing || !currentShape) return;

  const pointer = canvas.value.getPointer(options.e);
  const { x, y } = pointer;

  switch (currentTool.value) {
    case "line":
      currentShape.set({ x2: x, y2: y });
      break;
    case "rect": {
      const width = x - currentShape.left;
      const height = y - currentShape.top;
      currentShape.set({ width: Math.abs(width), height: Math.abs(height) });
      if (width < 0) currentShape.set({ left: x });
      if (height < 0) currentShape.set({ top: y });
      break;
    }
    case "circle": {
      const radius = Math.sqrt(
        Math.pow(x - currentShape.left, 2) + Math.pow(y - currentShape.top, 2),
      );
      currentShape.set({ radius });
      break;
    }
  }

  canvas.value.renderAll();
};

const handleMouseUp = () => {
  isDrawing = false;
  currentShape = null;
};

const changeBrushColor = (color) => {
  if (!color) return;
  if (currentTool.value !== "eraser") {
    brushColor.value = color;
  }
  if (canvas.value?.freeDrawingBrush) {
    canvas.value.freeDrawingBrush.color =
      currentTool.value === "eraser" ? backgroundColor.value : color;
  }
};

const handleBrushColorChange = (color) => {
  if (!color) return;
  hasCustomBrushColor = true;
  changeBrushColor(color);
};

const changeBrushWidth = (width) => {
  if (canvas.value?.freeDrawingBrush) {
    canvas.value.freeDrawingBrush.width =
      currentTool.value === "eraser" ? width * 2 : width;
  }
};

const changeBackground = (color) => {
  if (!color) return;
  applyCanvasBackground(color);
  syncDefaultBrushColor();
  if (currentTool.value === "eraser" && canvas.value?.freeDrawingBrush) {
    canvas.value.freeDrawingBrush.color = color;
  }
};

const undo = () => {
  const objects = canvas.value.getObjects();
  if (objects.length > 0) {
    canvas.value.remove(objects[objects.length - 1]);
  }
};

const redo = () => {};

const clearCanvas = async () => {
  try {
    await ElMessageBox.confirm("确定要清空画布吗？", "提示", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      type: "warning",
    });
    canvas.value.clear();
    applyCanvasBackground(backgroundColor.value);
  } catch {}
};

const handleKeydown = (e) => {
  const target = e.target;
  const isInputTarget =
    target instanceof Element &&
    target.closest(
      "input, textarea, select, button, [contenteditable='true'], [role='textbox'], [role='dialog']",
    );
  const activeObject = canvas.value?.getActiveObject();
  if (e.defaultPrevented || e.isComposing || isInputTarget || activeObject?.isEditing) {
    return;
  }

  if (
    currentTool.value === "select" &&
    activeObject &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  ) {
    if (e.key === "Delete") {
      e.preventDefault();
      const selectedObjects = canvas.value.getActiveObjects();
      canvas.value.discardActiveObject();
      selectedObjects.forEach((object) => canvas.value.remove(object));
      canvas.value.requestRenderAll();
      return;
    }

    const directions = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    const direction = directions[e.key];
    if (direction) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      activeObject.set({
        left: activeObject.left + direction[0] * step,
        top: activeObject.top + direction[1] * step,
      });
      activeObject.setCoords();
      canvas.value.requestRenderAll();
      saveCanvas();
      return;
    }
  }

  if (e.ctrlKey && e.key === "z") {
    e.preventDefault();
    undo();
    return;
  }

  if (e.ctrlKey && e.key === "y") {
    e.preventDefault();
    redo();
    return;
  }

  const toolKeys = {
    v: "select",
    p: "pencil",
    l: "line",
    r: "rect",
    c: "circle",
    t: "text",
    e: "eraser",
  };

  if (toolKeys[e.key.toLowerCase()]) {
    e.preventDefault();
    setTool(toolKeys[e.key.toLowerCase()]);
  }
};
</script>

<style scoped>
.canvas-editor-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface-muted);
}

.canvas-toolbar {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 15px 20px;
  background: var(--panel-bg);
  border-bottom: 1px solid var(--border-color);
  flex-wrap: wrap;
}

.brush-settings {
  display: flex;
  align-items: center;
  gap: 15px;
}

.brush-size {
  font-size: 13px;
  color: var(--text-secondary);
  min-width: 40px;
}

.canvas-wrapper {
  flex: 1;
  padding: 20px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    linear-gradient(90deg, var(--editor-grid) 1px, transparent 0),
    linear-gradient(180deg, var(--editor-grid) 1px, transparent 0);
  background-size: 20px 20px;
}

.canvas-wrapper canvas {
  box-shadow: 0 4px 20px var(--shadow-soft);
  border-radius: 8px;
  background: var(--canvas-default-bg);
}

.shortcuts-hint {
  padding: 10px 20px;
  background: var(--panel-subtle-bg);
  border-top: 1px solid var(--border-color);
  text-align: center;
}
</style>
