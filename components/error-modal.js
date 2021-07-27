import clsx from 'clsx';
import ExclamationCircle from 'icons/ExclamationCircle';
import { useEffect, useRef, useState } from 'react';

const errorMappings = {
  INVALID_INPUT: {
    title: 'Could not detect a microphone',
    message: 'Connect your microphone and join the client again',
  },
};

export default function ErrorModal({ error: code }) {
  const [error, setError] = useState();
  const iconRef = useRef();

  useEffect(() => {
    if (!code) setError(null);
    setError(errorMappings[code]);
  }, [code]);

  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center bg-secondary-200 py-12 px-16 shadow-md rounded-xl'
      )}
    >
      <ExclamationCircle ref={iconRef} className="w-7 h-7 text-yellow-400" />
      <p className="mt-4 text-primary-text font-bold text-xl">{error?.title}</p>
      <p className="text-white mt-2">{error?.message}</p>
    </div>
  );
}
