class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.active = false;
    this.left = new Float32Array(4096);
    this.right = new Float32Array(4096);
    this.offset = 0;
    this.token = 0;
    this.port.onmessage = ({ data: m }) => {
      if (m.type === "start") {
        this.token = m.token;
        this.active = true;
        this.offset = 0;
      }
      if (m.type === "pause") this.active = false;
      if (m.type === "resume") this.active = true;
      if (m.type === "stop" && m.token === this.token) {
        this.active = false;
        this.flush();
        this.port.postMessage({ type: "stopped", token: this.token });
      }
    };
  }
  flush() {
    if (!this.offset) return;
    const left = this.left.slice(0, this.offset),
      right = this.right.slice(0, this.offset);
    this.port.postMessage({ type: "chunk", left, right, token: this.token }, [
      left.buffer,
      right.buffer,
    ]);
    this.offset = 0;
  }
  process(inputs, outputs) {
    const input = inputs[0],
      output = outputs[0];
    for (let ch = 0; ch < output.length; ch++) {
      if (input[ch]) output[ch].set(input[ch]);
      else output[ch].fill(0);
    }
    if (this.active && input[0]) {
      for (let i = 0; i < input[0].length; i++) {
        this.left[this.offset] = input[0][i];
        this.right[this.offset] = input[1]?.[i] ?? input[0][i];
        if (++this.offset === 4096) this.flush();
      }
    }
    return true;
  }
}
registerProcessor("deckroom-recorder", RecorderProcessor);
