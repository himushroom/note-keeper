const categories = [
  { name: "图片", types: ["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg", "ico", "avif", "heic"] },
  { name: "文档", types: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "csv"] },
  { name: "视频", types: ["mp4", "avi", "mkv", "mov", "wmv", "flv", "webm"] },
  { name: "音频", types: ["mp3", "wav", "flac", "aac", "m4a", "ogg"] },
  { name: "压缩包", types: ["zip", "rar", "7z", "tar", "gz"] },
];

export function classifyFile(type) {
  return categories.find((category) => category.types.includes(type.toLowerCase()))?.name || "其他";
}

export function isImageFile(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  return file.type.startsWith("image/") || classifyFile(extension) === "图片";
}
