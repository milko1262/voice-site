import Node from './node';

export default class SpeechNode extends Node {
  constructor(audioContext, threshold) {
    super(audioContext);
    const callbacks = {};
    let isSpeaking = false;

    this.getNode().onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const output = event.outputBuffer.getChannelData(0);

      let total = 0;
      for (let i = 0; i < input.length; i++) {
        const val = input[i];
        total += Math.abs(val);
        output[i] = val;
      }

      const rms = Math.sqrt(total / input.length);
      const decibels = 20 * (Math.log(rms) / Math.log(10));
      if (decibels < threshold) {
        if (isSpeaking) {
          this.call('speech_end');
        }
        isSpeaking = false;
        return;
      }
      if (isSpeaking) return;
      isSpeaking = true;
      this.call('speech_start');
    };

    this.setSpeaking = (speaking) => {
      isSpeaking = speaking;
    };

    this.call = (type) => {
      let arr = callbacks[type] || [];
      arr.forEach((callback) => callback());
    };

    this.on = (type, callback) => {
      let arr = callbacks[type];
      if (!arr) {
        arr = [];
        callbacks[type] = arr;
      }
      arr.push(callback);
    };
  }
}
