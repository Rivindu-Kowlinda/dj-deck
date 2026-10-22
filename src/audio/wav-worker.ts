import { encodeWav } from "./math";
self.onmessage = ({
  data,
}: {
  data: {
    chunks: { left: Float32Array; right: Float32Array }[];
    sampleRate: number;
  };
}) => {
  try {
    self.postMessage({ blob: encodeWav(data.chunks, data.sampleRate) });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
