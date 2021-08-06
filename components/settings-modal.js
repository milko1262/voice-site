import { useEffect, useState } from 'react';
import { pluck as rPluck, propOr, pick } from 'ramda';
import { pluck, distinct, map, distinctUntilChanged } from 'rxjs/operators';
import {
  settings$,
  requestOutputVolume,
  requestInputVolume,
  setOutputVolume,
  setInputVolume,
  requestInputDevice,
  requestOutputDevice,
} from 'observables/settings';
import Select from 'components/select';
import Slider from 'components/slider';
import NavigationArrow from 'icons/NavigationArrow';
import { useObservable } from 'rxjs-hooks';
import SensitivityIndicator from './input-sensitivity';

const findMediaDevicesByKind = async (kind) => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    alert('getUserMedia() is not supported by your browser');
  }

  // Request access to audio
  await navigator.mediaDevices.getUserMedia({ audio: true });

  // Filter devices by kind
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === kind);
};

async function findInputDevices() {
  const inputDevices = await findMediaDevicesByKind('audioinput');
  return rPluck('label', inputDevices);
}

async function findOutputDevices() {
  const outputDevices = await findMediaDevicesByKind('audiooutput');
  return rPluck('label', outputDevices);
}

function Divider() {
  return (
    <div className="mt-2 border border-solid border-primary-100 rounded-lg" />
  );
}

const devicesPipe$ = settings$.pipe(
  map(pick(['inputDevice', 'outputDevice'])),
  distinct()
);

const outputVolume$ = settings$.pipe(
  pluck('outputVolume'),
  distinctUntilChanged(),
  map((outputVolume) => Math.round(outputVolume * 100))
);

const inputVolume$ = settings$.pipe(
  pluck('inputVolume'),
  distinctUntilChanged(),
  map((inputVolume) => Math.round(inputVolume * 100))
);

function SettingsModal() {
  const [deviceList, setDeviceList] = useState({
    input: ['Default'],
    output: ['Default'],
  });
  const devices = useObservable(() => devicesPipe$);
  const outputVolumePercentage = useObservable(() => outputVolume$, 100);
  const inputVolumePercentage = useObservable(() => inputVolume$, 100);

  useEffect(() => {
    let mounted = true;

    async function fetchAudioDevices() {
      const foundInputs = await findInputDevices();
      const foundOutputs = await findOutputDevices();
      if (mounted) {
        setDeviceList((previousList) => ({
          input: [...previousList.input, ...foundInputs],
          output: [...previousList.output, ...foundOutputs],
        }));
      }
    }

    fetchAudioDevices();
    return () => {
      mounted = false;
    };
  }, []);

  function handleOutputVolumeChange(volume) {
    requestOutputVolume(volume);
  }

  function handleInputVolumeChange(volume) {
    requestInputVolume(volume);
  }

  function handleInputSelect(device) {
    requestInputDevice(device);
  }

  function handleOutputSelect(device) {
    requestOutputDevice(device);
  }

  return (
    <div className="relative top-4">
      <NavigationArrow className="absolute h-8 w-8 -top-4 right-2 fill-current text-secondary-300" />
      <div className="p-4 text-primary-text bg-secondary-300 rounded-xl select-none">
        <span className="text-2xl font-bold">Audio Settings</span>
        <Divider />
        <div className="flex flex-col font-semibold">
          <div className="mt-4">
            <span>Master Volume</span>
            <Slider
              className="mt-2"
              initial={outputVolumePercentage}
              min={0}
              max={100}
              onChange={(volume) => setOutputVolume(volume / 100.0)}
              onComplete={handleOutputVolumeChange}
            />
          </div>
          <div className="mt-4">
            <span>Input Volume</span>
            <Slider
              className="mt-2"
              initial={inputVolumePercentage}
              min={0}
              max={100}
              onChange={(volume) => setInputVolume(volume / 100.0)}
              onComplete={handleInputVolumeChange}
            />
          </div>
          <div className="mt-4">
            <span>Output Device</span>
            <Select
              className="mt-2"
              selected={propOr(deviceList.output[0], 'outputDevice', devices)}
              values={deviceList.output}
              onSelect={handleOutputSelect}
            />
          </div>
          <div className="mt-4">
            <span>Input Device</span>
            <Select
              className="mt-2"
              selected={propOr(deviceList.input[0], 'inputDevice', devices)}
              values={deviceList.input}
              onSelect={handleInputSelect}
            />
          </div>
        </div>
        <div className="mt-4">
          <Divider />
        </div>
        <div className="flex flex-col font-semibold">
          <div className="mt-4">
            <span>Input Sensitivity</span>
            <SensitivityIndicator />
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsModal;
