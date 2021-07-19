import { isNil } from 'ramda';
import { take } from 'rxjs/operators';
import nextApply from 'util/observable/next-apply';
import { audio$ } from './audio';

const { BehaviorSubject } = require('rxjs');

const settings$ = new BehaviorSubject({
  muted: false,
  deafened: false,
  inputVolume: 1,
  outputVolume: 1,
  inputDevice: 'Default',
  outputDevice: 'Default',
});

const applySetting = nextApply(settings$);

function requestMute(muted) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('muted', muted);
  });
}

function setMuted(muted) {
  applySetting({ muted });
}

function requestDeafen(deafened) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('deafened', deafened);
  });
}

function setDeafened(deafened) {
  applySetting({ deafened });
}

function requestInputVolume(volume) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('inputVolume', volume / 100.0);
  });
}

function setInputVolume(volume) {
  audio$.pipe(take(1)).subscribe(({ inputGainNode, audioContext }) => {
    inputGainNode.gain.setValueAtTime(volume, audioContext.currentTime);
  });
  applySetting({ inputVolume: volume });
}

function requestOutputVolume(volume) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate(
      'outputVolume',
      Math.max(volume / 100.0, 0)
    );
  });
}

function setOutputVolume(volume) {
  audio$.pipe(take(1)).subscribe(({ audioContext, outputGainNode }) => {
    console.info('Set output node:', volume);
    outputGainNode.gain.setValueAtTime(volume, audioContext.currentTime);
  });
  applySetting({ outputVolume: volume });
}

function setInputDevice(inputDevice) {
  applySetting({ inputDevice });
}

function setOutputDevice(outputDevice) {
  applySetting({ outputDevice });
}

export {
  settings$,
  requestMute,
  setMuted,
  requestDeafen,
  setDeafened,
  setInputDevice,
  setInputVolume,
  setOutputDevice,
  setOutputVolume,
  requestOutputVolume,
  requestInputVolume,
};
