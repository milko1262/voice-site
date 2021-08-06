class SpeechNode extends AudioWorkletProcessor {
  constructor(context) {
    super(context, 'speech-node');
    this.callbacks = {};
    this.isSpeaking = false;

    this.port.onmessage = (event) => {
      const { data } = event;
      switch (data.type) {
        case 'speaking':
          this.isSpeaking = data.speaking;
          break;
        case 'callback':
          this.on(data.callbackType, data.id);
          break;
        default:
          break;
      }
    };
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
    const arr = this.callbacks[type] || [];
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

    for (let channel = 0; channel < input.length; channel += 1) {
      const inputChannel = input[channel];
      const outputChannel = output[channel];

      let total = 0;
      for (let i = 0; i < inputChannel.length; i += 1) {
        const val = inputChannel[i];
        total += Math.abs(val);
        outputChannel[i] = val;
      }

      // Root mean square calculation (RMS)
      const rms = Math.sqrt(total / inputChannel.length);

      // Calculate decibels (dB)
      const decibels = 20 * (Math.log(rms) / Math.log(10));
      if (decibels < threshold) {
        if (this.isSpeaking && Date.now() - this.startedSpeaking > 750) {
          this.call('speech_end');
          this.isSpeaking = false;
        }
      } else if (!this.isSpeaking) {
        this.isSpeaking = true;
        this.startedSpeaking = Date.now();
        this.call('speech_start');
      }
    }

    return true;
  }
}

registerProcessor('speech-processor', SpeechNode);
