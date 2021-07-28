import { useEffect, useState } from 'react';
import {
  requestInputSensitivty,
  setInputSensitivity,
  settings$,
  toDecibel,
} from 'observables/settings';
import { distinctUntilChanged, pluck } from 'rxjs/operators';
import Slider from './slider';

function SensitivityIndicator() {
  const [sensitivity, setSensitivity] = useState(0);
  const [inital, setInitalValue] = useState(50);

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

  return (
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
  );
}

export default SensitivityIndicator;
