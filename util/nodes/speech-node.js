import Node from './node';

export default class SpeechNode extends Node {
  constructor(audioContext, threshold) {
    super(audioContext);
    const callbacks = {};
    var isSpeaking = false;

    this.getNode().onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      var total = 0;
      for (var i = 0; i < input.length; i++) {
        total += Math.abs(input[i]);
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
      var arr = callbacks[type] || [];
      arr.forEach((callback) => callback());
    };

    this.on = (type, callback) => {
      var arr = callbacks[type];
      if (!arr) {
        arr = [];
        callbacks[type] = arr;
      }
      arr.push(callback);
    };
  }
}
