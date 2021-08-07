import { clone, isNil } from 'ramda';
import { filter, pluck, take } from 'rxjs/operators';
import { resetInputStream } from 'util/janus/publisher';
import nextApply from 'util/observable/next-apply';
import takeLatest from 'util/observable/take-latest';
import { audio$ } from './audio';
import { findClient, updateClient } from './clients';
import { janus$ } from './janus';
import { user$ } from './user';

const { BehaviorSubject } = require('rxjs');

const settings$ = new BehaviorSubject({
  muted: false,
  deafened: false,
  wasMutedOffDeafend: false,
  inputVolume: 1,
  outputVolume: 1,
  inputThreshold: 0,
  inputDevice: 'Default',
  outputDevice: 'Default',
  volumes: {},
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

async function updateSelfClient(settings) {
  const { uuid } = await takeLatest(user$);
  updateClient(uuid, settings);
}

function mute(muted) {
  updateSelfClient({ muted });
  janus$
    .pipe(
      take(1),
      filter((janus) => !!janus.videoRoom && janus.videoRoom.webrtcStuff.pc)
    )
    .subscribe(({ videoRoom }) => {
      console.info('Updated muted:', muted);
      if (muted) videoRoom.muteAudio();
      else videoRoom.unmuteAudio();
    });
}

function deafen(deafened) {
  updateSelfClient({ deafened });
  audio$
    .pipe(
      take(1),
      filter(({ audioContext }) => !!audioContext)
    )
    .subscribe(async ({ audioContext }) => {
      if (deafened && audioContext.state === 'running') {
        audioContext.suspend();
      } else if (!deafened && audioContext.state === 'suspended') {
        audioContext.resume();
      }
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
    const parsedVolume = parseFloat(volume);
    if (Number.isFinite(parsedVolume)) {
      console.info('Set input node:', parsedVolume);
      inputGainNode.gain.setValueAtTime(parsedVolume, audioContext.currentTime);
    }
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
    const parsedVolume = parseFloat(volume);
    if (Number.isFinite(parsedVolume)) {
      console.info('Set output node:', parsedVolume);
      outputGainNode.gain.setValueAtTime(
        parsedVolume,
        audioContext.currentTime
      );
    }
  });
  applySetting({ outputVolume: volume });
}

function setInputDevice(inputDevice) {
  applySetting({ inputDevice });
  resetInputStream();
}

function requestInputDevice(inputDevice) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('inputDevice', inputDevice);
  });
}

function requestOutputDevice(outputDevice) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('outputDevice', outputDevice);
  });
}

function setOutputDevice(outputDevice) {
  applySetting({ outputDevice });
}

function toDecibel(percentage) {
  return -100 + (percentage / 100) * 100;
}

function setInputSensitivity(inputThreshold) {
  audio$
    .pipe(
      take(1),
      filter(({ thresholdNode }) => !!thresholdNode)
    )
    .subscribe(({ thresholdNode }) => {
      const newTreshold = parseFloat(toDecibel(inputThreshold));
      if (Number.isFinite(newTreshold)) {
        // eslint-disable-next-line no-param-reassign
        thresholdNode.parameters.get('threshold').value = newTreshold;
      }
    });
  applySetting({ inputThreshold });
}

function requestInputSensitivty(inputThreshold) {
  audio$.pipe(take(1)).subscribe(({ switchboardClient }) => {
    switchboardClient.requestConfigUpdate('inputThreshold', inputThreshold);
  });
}

async function requestUserVolume(uuid, volume) {
  const settings = await takeLatest(settings$);

  audio$
    .pipe(take(1), pluck('switchboardClient'))
    .subscribe((switchboardClient) => {
      const newVolumes = clone(settings.volumes) || {};
      newVolumes[uuid] = volume;
      switchboardClient.requestConfigUpdate(`volumes`, newVolumes, 'SSET');
    });
}

async function setVolumeClient(client, volume, uuid) {
  const { volumes } = await takeLatest(settings$);
  volumes[uuid] = volume;
  if (isNil(client) || !client.userSpecificGainNode) return;
  const activeUserUUID = await takeLatest(user$.pipe(pluck('uuid')));
  if (activeUserUUID === client.uuid) return;
  const { audioContext } = await takeLatest(audio$);
  client.volume.next(volume * 100.0);
  console.log(`Set volume: ${volume}`, client);
  client.userSpecificGainNode.gain.setValueAtTime(
    volume,
    audioContext.currentTime
  );
}

async function setVolume(uuid, volume) {
  const client = await findClient(uuid);
  return setVolumeClient(client, volume, uuid);
}

async function setUserVolumes(newVolumes) {
  const { volumes } = await takeLatest(settings$);
  const entries = Object.entries(newVolumes);
  entries.forEach(([uuid, volume]) => {
    if (volume === volumes[uuid]) return;
    setVolume(uuid, volume);
  });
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
  requestUserVolume,
  setUserVolumes,
  requestOutputVolume,
  requestInputVolume,
  setVolumeClient,
  setVolume,
  setInputSensitivity,
  requestInputSensitivty,
  toDecibel,
  updateSelfClient,
  requestInputDevice,
  requestOutputDevice,
};
