import { heicTo } from "heic-to/next";
self.onmessage = async ({ data }: { data: File }) => {
  try {
    self.postMessage(
      await heicTo({ blob: data, type: "image/jpeg", quality: 0.96 }),
    );
  } catch {
    self.postMessage(null);
  }
};
