import Node from './node';

export default class InputThresholdNode extends Node {
  constructor(audioContext, threshold, max) {
    super(audioContext, 8192);
    this.threshold = threshold;

    this.setThreshold = (threshold) => {
      this.threshold = threshold;
    };

    this.getNode().onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const output = event.outputBuffer.getChannelData(0);
      let total = 0;
      for (let i = 0; i < input.length; i++) {
        const val = input[i];
        output[i] = val;
        total += Math.abs(val);
      }
      // Root mean square calculation (RMS)
      const rms = Math.sqrt(total / input.length);
      // Calculate decibels (dB)
      const decibels = 20 * (Math.log(rms) / Math.log(10));
      if (decibels < this.threshold || rms * 100 >= max) {
        for (let i = 0; i < input.length; i++) {
          output[i] = 0;
        }
      }
    };

    return this;
  }
}
