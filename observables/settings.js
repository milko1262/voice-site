import { isNil } from 'ramda';
import { pluck, take, takeWhile } from 'rxjs/operators';
import nextApply from 'util/observable/next-apply';
import { audio$ } from './audio';
import { janus$ } from './janus';

const { BehaviorSubject } = require('rxjs');

const settings$ = new BehaviorSubject({
  muted: false,
  deafened: false,
  wasMutedOffDeafend: false,
  inputVolume: 1,
  outputVolume: 1,
  inputDevice: 'Default',
  outputDevice: 'Default',
});

const applySetting = nextApply(settings$);

function requestDeafen(deafened) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('deafened', deafened);
  });
}

function requestMute(muted) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('muted', muted);
  });
}

function mute(muted) {
  janus$
    .pipe(takeWhile(({ videoRoom }) => !isNil(videoRoom)))
    .subscribe(({ videoRoom }) => {
      if (muted) videoRoom.muteAudio();
      else videoRoom.unmuteAudio();
    });
}

function deafen(deafened) {
  audio$.pipe(take(1), pluck('audioContext')).subscribe((audioContext) => {
    if (deafened && audioContext.state === 'running') audioContext.suspend();
    else if (!deafened && audioContext.state === 'suspended')
      audioContext.resume();
  });
}

function setMuted(muted) {
  mute(muted);
  applySetting({ muted });

  if (!muted) {
    settings$.pipe(take(1)).subscribe(({ wasMutedOffDeafend }) => {
      if (!wasMutedOffDeafend) return;
      deafen(false);
      applySetting({ deafened: false });
      requestDeafen(false);
      applySetting({ wasMutedOffDeafend: false });
    });
  }
}

function setDeafened(deafened) {
  settings$.pipe(take(1)).subscribe(({ muted, wasMutedOffDeafend }) => {
    if (!deafened) {
      if (wasMutedOffDeafend && muted) {
        mute(false);
        applySetting({ muted: false });
        requestMute(false);
      }
      applySetting({ wasMutedOffDeafend: false });
      return;
    }
    if (muted) return;
    mute(true);
    applySetting({ muted: true });
    requestMute(true);
    applySetting({ wasMutedOffDeafend: true });
  });

  applySetting({ deafened });
  deafen(deafened);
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
