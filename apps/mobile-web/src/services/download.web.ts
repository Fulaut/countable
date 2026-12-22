interface Downloads { save(file: { filename: string; data: string }): Promise<unknown> }

export async function saveTextFile(name: string, text: string): Promise<void> {
  // A Claude artifact blocks ordinary downloads and offers its own.
  const host = (globalThis as { claude?: { use?: (name: string) => Promise<unknown> } }).claude;
  if (host?.use) {
    const downloads = (await host.use('downloads')) as Downloads | null;
    if (!downloads) throw new Error('Downloads are not available here');
    await downloads.save({ filename: name, data: text });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
