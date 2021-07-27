export default class InputThresholdNode {
  constructor(audioContext, threshold) {
    this.threshold = threshold;

    this.setThreshold = (threshold) => {
      this.threshold = threshold;
    };

    const scriptNode = audioContext.createScriptProcessor(4096, 1, 1);
    scriptNode.clipping = false;
    scriptNode.lastClip = 0;
    scriptNode.volume = 1;
    scriptNode.clipLevel = 0.98;
    scriptNode.averaging = 0.95;
    scriptNode.clipLag = 750;

    scriptNode.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const output = event.outputBuffer.getChannelData(0);
      var total = 0;
      for (var i = 0; i < input.length; i++) {
        const val = input[i];
        output[i] = val;
        total += Math.abs(val);
      }
      const rms = Math.sqrt(total / input.length);
      const decibels = 20 * (Math.log(rms) / Math.log(10));
      if (decibels < this.threshold) {
        for (var i = 0; i < input.length; i++) {
          output[i] = 0;
        }
      }
    };

    this.getNode = () => scriptNode;

    return this;
  }
}
