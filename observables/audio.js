import { BehaviorSubject } from 'rxjs';
import { take } from 'rxjs/operators';
import { appendIfNotPresent, remove } from 'util/array';
import nextApply from 'util/observable/next-apply';

const audio$ = new BehaviorSubject({
  session: null,
  switchboardClient: null,
  mediaPublisher: null,
  mediaListener: null,
  audioContext: null,
  outputGainNode: null,
  inputGainNode: null,
  audioMeter: null,
  thresholdNode: null,
  speechNode: null,
});

const decibels$ = new BehaviorSubject(-100);

const applyAudio = nextApply(audio$);

function setThresholdNode(thresholdNode) {
  applyAudio({ thresholdNode });
}

function setSession(session) {
  applyAudio({ session });
}

function setSwitchboardClient(switchboardClient) {
  applyAudio({ switchboardClient });
}

function setMediaPublisher(mediaPublisher) {
  applyAudio({ mediaPublisher });
}

function setMediaListener(mediaListener) {
  applyAudio({ mediaListener });
}

function setAudioContext(audioContext) {
  applyAudio({ audioContext });
}

function addListening(uuid) {
  audio$.pipe(take(1)).subscribe(({ listening }) => {
    const newListening = appendIfNotPresent(uuid, listening);
    applyAudio({ listening: newListening });
  });
}

function setSpeechNode(speechNode) {
  applyAudio({ speechNode });
}

function removeListening(uuid) {
  audio$.pipe(take(1)).subscribe(({ listening }) => {
    const newListening = remove(uuid, listening);
    applyAudio({ listening: newListening });
  });
}

function setOutputGainNode(outputGainNode) {
  applyAudio({ outputGainNode });
}

function setInputGainNode(gainNode) {
  applyAudio({ inputGainNode: gainNode });
}

export {
  audio$,
  decibels$,
  addListening,
  removeListening,
  setSession,
  setSwitchboardClient,
  setMediaPublisher,
  setMediaListener,
  setAudioContext,
  setOutputGainNode,
  setInputGainNode,
  setThresholdNode,
  setSpeechNode,
};
