// Browser versions of files.ts: "share" is a download, and picking uses a file input.

export const canSaveToFolder = false;
export const canPickFile = true;
export const shareVerb = 'Download';

export async function shareTextFile(name: string, mimeType: string, content: string, _title: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveTextFileToFolder(_name: string, _mimeType: string, _content: string): Promise<boolean> {
  return false;
}

export function pickTextFile(mimeTypes: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = [...mimeTypes, '.json', '.txt'].join(',');
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) resolve(null);
      else file.text().then(resolve, () => resolve(null));
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
