import { FxCore } from "./fx-core.js";
class FxProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.core = new FxCore(
      sampleRate,
      options.processorOptions?.mode || "beat",
    );
    this.port.onmessage = ({ data }) => {
      for (const k of ["type", "amount", "enabled", "wet", "beats", "bpm"])
        if (data[k] !== undefined) this.core[k] = data[k];
    };
  }
  process(inputs, outputs) {
    if (outputs[0]?.[0])
      this.core.process(
        inputs[0]?.[0],
        inputs[0]?.[1],
        outputs[0][0],
        outputs[0][1] || outputs[0][0],
      );
    return true;
  }
}
registerProcessor("deckroom-fx", FxProcessor);
