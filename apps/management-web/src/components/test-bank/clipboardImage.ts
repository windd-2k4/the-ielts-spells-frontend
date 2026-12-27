export function clipboardImageFile(clipboard: DataTransfer): File | null {
  const item = Array.from(clipboard.items).find((entry) => entry.kind === "file" && entry.type.startsWith("image/"));
  const source = item?.getAsFile() ?? Array.from(clipboard.files).find((file) => file.type.startsWith("image/"));
  if (!source) return null;

  const extension = source.type === "image/jpeg" ? "jpg" : source.type === "image/webp" ? "webp" : "png";
  return new File([source], `clipboard-${Date.now()}.${extension}`, { type: source.type });
}
