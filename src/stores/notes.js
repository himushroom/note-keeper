import { defineStore } from "pinia";
import { ref } from "vue";

const { ipcRenderer } = window.require("electron");

export const useNotesStore = defineStore("notes", () => {
  const notes = ref([]);
  const currentNote = ref(null);
  const alwaysOnTop = ref(true);
  const windowOpacity = ref(1.0);
  const categories = ref(["工作", "生活", "学习"]);
  const autoLaunch = ref(true);
  const theme = ref("light");
  const noteSearchRequest = ref({ keyword: "", requestId: 0 });

  const applyTheme = (nextTheme) => {
    const normalizedTheme = nextTheme === "dark" ? "dark" : "light";
    theme.value = normalizedTheme;
    document.body.dataset.theme = normalizedTheme;
    return normalizedTheme;
  };

  const generateId = () => {
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  };

  const loadNotes = async () => {
    const result = await ipcRenderer.invoke("load-notes");
    if (result.success) {
      notes.value = result.data;
    }
  };

  const loadAutoLaunch = async () => {
    const result = await ipcRenderer.invoke("get-auto-launch");
    if (result.success) {
      autoLaunch.value = result.enabled;
    }
  };

  const loadTheme = async () => {
    const result = await ipcRenderer.invoke("get-theme");
    if (result.success) {
      applyTheme(result.theme);
    } else {
      applyTheme("light");
    }
  };

  const setAutoLaunch = async (enabled) => {
    const result = await ipcRenderer.invoke("set-auto-launch", enabled);
    autoLaunch.value = result?.success ? result.enabled : false;
  };

  const setTheme = async (nextTheme) => {
    const normalizedTheme = applyTheme(nextTheme);
    await ipcRenderer.invoke("set-theme", normalizedTheme);
  };

  const toggleTheme = async () => {
    const nextTheme = theme.value === "dark" ? "light" : "dark";
    await setTheme(nextTheme);
  };

  const saveNotesToFile = async () => {
    const serializableNotes = notes.value.map((note) => {
      const attachments = (note.attachments || []).map((att) => ({
        id: att.id,
        name: att.name,
        path: att.path,
        size: att.size,
        type: att.type,
        category: att.category,
        uploadedAt: att.uploadedAt,
      }));

      return {
        id: note.id,
        type: note.type,
        title: note.title,
        content: note.content,
        ...(note.type === "text"
          ? { markdownAutoConvert: note.markdownAutoConvert !== false }
          : {}),
        canvasData: note.canvasData,
        category: note.category || null,
        attachments,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      };
    });

    await ipcRenderer.invoke("save-notes", serializableNotes);
  };

  const createNote = (type = "text") => {
    const defaultCanvasBackground =
      theme.value === "dark" ? "#111827" : "#ffffff";

    const newNote = {
      id: generateId(),
      type,
      title: "新笔记",
      content: type === "text" ? "" : null,
      ...(type === "text" ? { markdownAutoConvert: true } : {}),
      canvasData:
        type === "canvas"
          ? {
              version: "5.3.0",
              objects: [],
              background: defaultCanvasBackground,
            }
          : null,
      category: null,
      attachments: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    notes.value.unshift(newNote);
    currentNote.value = newNote;
    saveNotesToFile();
    return newNote;
  };

  const updateNote = (id, updates) => {
    const index = notes.value.findIndex((n) => n.id === id);
    if (index !== -1) {
      Object.assign(notes.value[index], {
        ...updates,
        updatedAt: new Date().toISOString(),
      });
      saveNotesToFile();
    }
  };

  const deleteNote = (id) => {
    const index = notes.value.findIndex((n) => n.id === id);
    if (index !== -1) {
      notes.value.splice(index, 1);
      if (currentNote.value?.id === id) {
        currentNote.value = notes.value[0] || null;
      }
      saveNotesToFile();
    }
  };

  const deleteNotes = (ids) => {
    notes.value = notes.value.filter((n) => !ids.includes(n.id));
    if (currentNote.value && ids.includes(currentNote.value.id)) {
      currentNote.value = notes.value[0] || null;
    }
    saveNotesToFile();
  };

  const setCurrentNote = (note) => {
    currentNote.value = note;
  };

  const setNoteSearchKeyword = (keyword) => {
    noteSearchRequest.value = {
      keyword: keyword || "",
      requestId: noteSearchRequest.value.requestId + 1,
    };
  };

  const toggleAlwaysOnTop = async (value) => {
    if (value !== undefined) {
      alwaysOnTop.value = value;
    } else {
      alwaysOnTop.value = !alwaysOnTop.value;
    }
    await ipcRenderer.invoke("toggle-always-on-top", alwaysOnTop.value);
  };

  const setWindowOpacity = async (opacity) => {
    const clampedOpacity = Math.max(0.3, Math.min(1.0, opacity));
    windowOpacity.value = clampedOpacity;
    await ipcRenderer.invoke("set-window-opacity", clampedOpacity);
  };

  const addAttachment = (noteId, file) => {
    const note = notes.value.find((n) => n.id === noteId);
    if (note) {
      if (!note.attachments) {
        note.attachments = [];
      }
      note.attachments.push(file);
      note.updatedAt = new Date().toISOString();
      saveNotesToFile();
    }
  };

  const deleteAttachment = async (noteId, fileId) => {
    const note = notes.value.find((n) => n.id === noteId);
    if (note && note.attachments) {
      const fileIndex = note.attachments.findIndex((f) => f.id === fileId);
      if (fileIndex !== -1) {
        const file = note.attachments[fileIndex];
        await ipcRenderer.invoke("delete-file", file.path);
        note.attachments.splice(fileIndex, 1);
        note.updatedAt = new Date().toISOString();
        saveNotesToFile();
      }
    }
  };

  const updateAttachment = (noteId, fileId, updates) => {
    const note = notes.value.find((n) => n.id === noteId);
    if (note && note.attachments) {
      const file = note.attachments.find((f) => f.id === fileId);
      if (file) {
        Object.assign(file, updates);
        note.updatedAt = new Date().toISOString();
        saveNotesToFile();
      }
    }
  };

  const addCategory = (name) => {
    if (name && !categories.value.includes(name)) {
      categories.value.push(name);
    }
  };

  const deleteCategory = (name) => {
    const index = categories.value.indexOf(name);
    if (index > -1) {
      categories.value.splice(index, 1);
      notes.value.forEach((note) => {
        if (note.category === name) {
          note.category = null;
        }
      });
      saveNotesToFile();
    }
  };

  const renameCategory = (oldName, newName) => {
    if (!newName || oldName === newName) return;
    const index = categories.value.indexOf(oldName);
    if (index > -1) {
      categories.value[index] = newName;
      notes.value.forEach((note) => {
        if (note.category === oldName) {
          note.category = newName;
        }
      });
      saveNotesToFile();
    }
  };

  return {
    notes,
    currentNote,
    alwaysOnTop,
    windowOpacity,
    autoLaunch,
    theme,
    noteSearchRequest,
    categories,
    loadNotes,
    loadAutoLaunch,
    loadTheme,
    setAutoLaunch,
    setTheme,
    toggleTheme,
    createNote,
    updateNote,
    deleteNote,
    deleteNotes,
    setCurrentNote,
    setNoteSearchKeyword,
    toggleAlwaysOnTop,
    setWindowOpacity,
    saveNotesToFile,
    addAttachment,
    deleteAttachment,
    updateAttachment,
    addCategory,
    deleteCategory,
    renameCategory,
  };
});
