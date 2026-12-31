<template>
  <el-dialog
    :model-value="modelValue"
    title="Markdown 自动转换说明"
    width="min(580px, 92vw)"
    append-to-body
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="markdown-help">
      <div class="markdown-help-intro">
        开启后，在文字笔记中输入以下语法即可自动转换为富文本格式。
      </div>
      <div v-for="item in examples" :key="item.label" class="markdown-help-row">
        <span class="markdown-help-label">{{ item.label }}</span>
        <span class="markdown-help-example">{{ item.example }}</span>
        <span class="markdown-help-action">{{ item.action }}</span>
      </div>
      <div class="markdown-help-note">
        粘贴内容不会自动转换；在语法字符前输入反斜杠可保留字符。转换后可使用撤销恢复原文。
      </div>
    </div>
  </el-dialog>
</template>

<script setup>
defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["update:modelValue"]);

const examples = [
  { label: "标题", example: "#、##、###", action: "行首输入后按空格" },
  { label: "无序列表", example: "-、*", action: "行首输入后按空格" },
  { label: "有序列表", example: "1.", action: "行首输入后按空格" },
  { label: "引用", example: ">", action: "行首输入后按空格" },
  { label: "代码块", example: "```", action: "行首输入后按回车" },
  { label: "加粗", example: "**文字**", action: "输入结束标记后转换" },
  { label: "斜体", example: "*文字*", action: "输入结束标记后转换" },
  { label: "删除线", example: "~~文字~~", action: "输入结束标记后转换" },
  { label: "链接", example: "[文字](https://网址)", action: "输入右括号后转换" },
];
</script>

<style scoped>
.markdown-help {
  color: var(--text-primary);
}

.markdown-help-intro,
.markdown-help-note {
  color: var(--text-secondary);
  line-height: 1.6;
}

.markdown-help-intro {
  margin-bottom: 14px;
}

.markdown-help-row {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr) 150px;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-muted);
  align-items: center;
}

.markdown-help-label {
  font-weight: 500;
}

.markdown-help-example {
  font-family: Consolas, monospace;
  color: var(--accent-color);
  overflow-wrap: anywhere;
}

.markdown-help-action {
  color: var(--text-secondary);
  font-size: 12px;
}

.markdown-help-note {
  margin-top: 14px;
  font-size: 12px;
}

@media (max-width: 520px) {
  .markdown-help-row {
    grid-template-columns: 60px minmax(0, 1fr);
  }

  .markdown-help-action {
    grid-column: 2;
  }
}
</style>
