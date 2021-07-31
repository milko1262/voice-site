function enumerateMediaDevices() {
  return navigator.mediaDevices.enumerateDevices();
}

async function findDeviceByLabel(name) {
  const devices = await enumerateMediaDevices();
  return devices.find((device) => device.label === name);
}

function getMediaStream(constraints) {
  return navigator.mediaDevices.getUserMedia(constraints);
}

function generateId() {
  let s4 = () => {
    return Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .substring(1);
  };
  //return id of format 'aaaaaaaa'-'aaaa'-'aaaa'-'aaaa'-'aaaaaaaaaaaa'
  return (
    s4() +
    s4() +
    '-' +
    s4() +
    '-' +
    s4() +
    '-' +
    s4() +
    '-' +
    s4() +
    s4() +
    s4()
  );
}

function createSpeechNode(audioContext) {
  const speechNode = new AudioWorkletNode(audioContext, 'speech-processor');
  const callbacks = {};
  speechNode.port.onmessage = (event) => {
    const data = event.data;
    switch (data.type) {
      case 'callbacks':
        data.callbacks.forEach((id) => callbacks[id]());
        break;
    }
  };
  speechNode.on = (type, callback) => {
    const id = generateId();
    callbacks[id] = callback;
    speechNode.port.postMessage({ callbackType: type, type: 'callback', id });
  };
  speechNode.setSpeaking = (value) => {
    speechNode.port.postMessage({ type: 'speaking', speaking: value });
  };
  return speechNode;
}

function getDeviceMediaStream(device) {
  return getMediaStream({
    audio: {
      deviceId: device.deviceId,
      noiseSuppression: true, // WARNING: this is not supported on Safari
      echoCancellation: true, // This is supported on all browsers (but internet explorer)
    },
  });
}

function createAudioContext() {
  const AudioContext = window?.AudioContext ?? window?.webkitAudioContext;
  return new AudioContext();
}

function createDefaultListener() {
  const audioContext = createAudioContext();

  // Set default listener position
  if (audioContext.listener.positionX) {
    audioContext.listener.positionX.value = 0;
    audioContext.listener.positionY.value = 0;
    audioContext.listener.positionZ.value = 0;
    audioContext.listener.forwardX.value = 0;
    audioContext.listener.forwardY.value = 0;
    audioContext.listener.forwardZ.value = 0;
    audioContext.listener.upX.value = 0;
    audioContext.listener.upY.value = 0;
    audioContext.listener.upZ.value = 0;
  } else {
    audioContext.listener.setPosition(0, 0, 0);
    audioContext.listener.setOrientation(0, 0, 0, 0, 0, 0);
  }

  return audioContext;
}

export {
  enumerateMediaDevices,
  findDeviceByLabel,
  getMediaStream,
  getDeviceMediaStream,
  createAudioContext,
  createDefaultListener,
  createSpeechNode,
};
