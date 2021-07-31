class InputThresholdNode extends AudioWorkletProcessor {
  constructor() {
    super();
  }

  static get parameterDescriptors() {
    return [
      {
        name: 'threshold',
        defaultValue: -100,
      },
      {
        name: 'max',
        defaultValue: 800,
      },
    ];
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    let total = 0;
    for (let channel = 0; channel < input.length; channel++) {
      const inputChannel = input[channel];
      const outputChannel = output[channel];

      for (let i = 0; i < inputChannel.length; i++) {
        const val = inputChannel[i];
        outputChannel[i] = val;
        total += Math.abs(val);
      }
      // Root mean square calculation (RMS)
      const rms = Math.sqrt(total / input.length);
      // Calculate decibels (dB)
      const decibels = 20 * (Math.log(rms) / Math.log(10));
      if (decibels < parameters.threshold || rms * 100 >= parameters.max) {
        for (let i = 0; i < outputChannel.length; i++) {
          outputChannel[i] = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('input-threshold-processor', InputThresholdNode);
