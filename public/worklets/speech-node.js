class SpeechNode extends AudioWorkletProcessor {
  constructor() {
    super();
    this.callbacks = {};
    this.isSpeaking = false;

    this.port.onmessage = (event) => {
      const data = event.data;
      switch (data.type) {
        case 'speaking':
          setSpeaking(data.speaking);
          break;
        case 'callback':
          this.on(data.callbackType, data.id);
          break;
      }
      // Handling data from the node.
      console.log(event.data);
    };
  }

  setSpeaking(speaking) {
    isSpeaking = speaking;
  }

  on(type, id) {
    let arr = this.callbacks[type];
    if (!arr) {
      arr = [];
      this.callbacks[type] = arr;
    }
    arr.push(id);
  }

  call(type) {
    let arr = this.callbacks[type] || [];
    this.port.postMessage({
      type: 'callbacks',
      callbackType: type,
      callbacks: arr,
    });
  }

  process(inputs, outputs) {
    const threshold = -50;
    const input = inputs[0];
    const output = outputs[0];
    for (let channel = 0; channel < input.length; channel++) {
      const inputChannel = input[channel];
      const outputChannel = output[channel];

      let total = 0;
      for (let i = 0; i < inputChannel.length; i++) {
        const val = inputChannel[i];
        total += Math.abs(val);
        outputChannel[i] = val;
      }

      const rms = Math.sqrt(total / inputChannel.length);
      const decibels = 20 * (Math.log(rms) / Math.log(10));
      if (decibels < threshold) {
        if (this.isSpeaking) {
          this.call('speech_end');
        }
        this.isSpeaking = false;
        continue;
      }
      if (this.isSpeaking) continue;
      this.isSpeaking = true;
      this.call('speech_start');
    }
    return true;
  }
}

registerProcessor('speech-processor', SpeechNode);
