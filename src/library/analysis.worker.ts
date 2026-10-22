import { analyzePCM } from "./analysis";
import { createDemoWav } from "./demos";

self.onmessage = (
  event: MessageEvent<{
    id: number;
    type: "analyze" | "demo";
    samples?: Float32Array;
    sampleRate?: number;
    index?: number;
  }>,
) => {
  const { id, type } = event.data;
  try {
    if (type === "demo") {
      const buffer = createDemoWav(event.data.index!);
      self.postMessage({ id, result: buffer }, { transfer: [buffer] });
    } else {
      const result = analyzePCM(event.data.samples!, event.data.sampleRate!);
      self.postMessage(
        { id, result },
        {
          transfer: [
            result.peaks.buffer,
            result.lowPeaks.buffer,
            result.midPeaks.buffer,
            result.highPeaks.buffer,
          ],
        },
      );
    }
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
