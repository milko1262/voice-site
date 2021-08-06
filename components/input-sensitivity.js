import { useEffect, useState } from 'react';
import {
  requestInputSensitivty,
  setInputSensitivity,
  settings$,
  toDecibel,
} from 'observables/settings';
import { distinctUntilChanged, pluck } from 'rxjs/operators';
import { useObservable } from 'rxjs-hooks';
import { decibels$ } from 'observables/audio';
import Slider from './slider';

function SensitivityIndicator() {
  const [sensitivity, setSensitivity] = useState(0);
  const [inital, setInitalValue] = useState(50);
  const decibels = useObservable(() => decibels$);

  function onSensitivityChange(input) {
    setSensitivity(input);
    setInitalValue(input);
    setInputSensitivity(input);
  }

  useEffect(() => {
    const thresholdSub = settings$
      .pipe(pluck('inputThreshold'), distinctUntilChanged())
      .subscribe((inputThreshold) => {
        onSensitivityChange(inputThreshold);
      });

    return () => {
      thresholdSub.unsubscribe();
    };
  }, []);

  const style = {
    width: `calc(100% * ((${decibels} - -100) / 100))`,
    transition: 'width 0.03s ease',
  };

  return (
    <div className="relative">
      <div
        className="absolute bg-gray-300 rounded-full overflow-hidden h-4 z-10 bg-opacity-40"
        style={style}
      />
      <Slider
        className="mt-2"
        initial={inital}
        sensitivity={sensitivity * 100 * 1.4}
        min={0}
        max={100}
        getText={(value) => `${Math.round(toDecibel(value))}dB`}
        onComplete={(value) => requestInputSensitivty(value)}
        onChange={onSensitivityChange}
      />
    </div>
  );
}

export default SensitivityIndicator;
