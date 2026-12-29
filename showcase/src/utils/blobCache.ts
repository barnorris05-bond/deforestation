export function createBlobCache() {
  const controller = new AbortController();
  const urls = new Map<string, string>();
  const pending = new Map<string, Promise<string | null>>();

  return {
    peek: (src: string) => urls.get(src),
    load(src: string): Promise<string | null> {
      const ready = urls.get(src);
      if (ready) return Promise.resolve(ready);
      let job = pending.get(src);
      if (!job) {
        job = fetch(src, { signal: controller.signal })
          .then((res) => {
            if (!res.ok) throw new Error(`Clip ${res.status}: ${src}`);
            return res.blob();
          })
          .then((blob) => {
            if (controller.signal.aborted) return null;
            const url = URL.createObjectURL(blob);
            urls.set(src, url);
            return url;
          })
          .catch(() => null)
          .finally(() => pending.delete(src));
        pending.set(src, job);
      }
      return job;
    },
    dispose() {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    },
  };
}
