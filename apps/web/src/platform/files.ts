/**
 * Saving exported files. On the web this downloads; on iOS the native layer
 * replaces it with the share sheet (see platform/native.ts).
 */
export interface FileSaver {
  save(name: string, blob: Blob): Promise<void>;
}

export const webFileSaver: FileSaver = {
  async save(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 250);
  },
};

let saver: FileSaver = webFileSaver;
export const setFileSaver = (s: FileSaver) => {
  saver = s;
};
export const saveFile = (name: string, blob: Blob) => saver.save(name, blob);
