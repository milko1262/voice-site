import { memo, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { equals, isNil, prop } from 'ramda';
import { audio$ } from 'observables/audio';
import { user$ } from 'observables/user';
import { settings$ } from 'observables/settings';
import { distinctUntilChanged, map, pluck } from 'rxjs/operators';
import { useObservable } from 'rxjs-hooks';
import { findDeviceByLabel } from 'util/audio';
import takeLatest from 'util/observable/take-latest';
import Microphone from 'icons/Microphone';
import MicrophoneMuted from 'icons/MicrophoneMuted';
import VolumeMuted from 'icons/VolumeMuted';
import Volume from 'icons/Volume';
import ClientStatus from './client-status';
import ClientAvatar from './client-avatar';
import ClientInput from './client-input';

const activeMuted$ = settings$.pipe(map(prop('muted')), distinctUntilChanged());
const activeDeafened$ = settings$.pipe(
  map(prop('deafened')),
  distinctUntilChanged()
);
const activeUUID$ = user$.pipe(map(prop('uuid')), distinctUntilChanged());
const audioContext$ = audio$.pipe(
  map(prop('audioContext')),
  distinctUntilChanged()
);

const outputDevice$ = settings$.pipe(
  pluck('outputDevice'),
  distinctUntilChanged()
);

function ClientDisplay({ client, closeSession }) {
  const activeUUID = useObservable(() => activeUUID$);
  const isUser = equals(activeUUID, client.uuid);
  const clientType = isUser ? 'self' : 'peer';

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [showStatus, setShowStatus] = useState(true);
  const [userVolume, setUserVolume] = useState(client.volume);
  const activeDeafened = useObservable(() => activeDeafened$);
  const activeMuted = useObservable(() => activeMuted$, false);
  const [muted, setMuted] = useState(isUser ? activeMuted : client.muted);
  const [deafened, setDeafened] = useState(
    isUser ? activeDeafened : client.deafened
  );
  const containerRef = useRef();
  const analyzerRef = useRef();
  const audioRef = useRef();
  const { speechNode } = client;

  useEffect(() => {
    const client$ = client.update.pipe(distinctUntilChanged());

    const clientSub = client$.subscribe(
      ({ muted: isMuted, deafened: isDeafened }) => {
        if (isMuted === muted && isDeafened === deafened) return;
        setMuted(isMuted);
        if (isMuted) setIsSpeaking(false);
        else if (speechNode) speechNode.setSpeaking(false);
        setDeafened(isDeafened);
      }
    );

    return () => {
      clientSub.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    const clientVolumeSub = client.volume
      .pipe(distinctUntilChanged())
      .subscribe((volume) => setUserVolume(Math.round(volume)));

    return () => {
      clientVolumeSub.unsubscribe();
    };
  }, [speechNode]);

  // Handle stream change
  useEffect(() => {
    const { stream } = client;
    console.info('Running stream attach effect for:', client);
    console.info('Stream:', stream);
    if (!stream) return undefined;

    async function attachStream() {
      const audioContext = await takeLatest(audioContext$);
      console.info('Started speech analyzer');

      speechNode.on('speech_start', () => {
        setIsSpeaking(!muted);
      });
      speechNode.on('speech_end', () => {
        setIsSpeaking(false);
      });

      if (!audioRef.current) {
        console.info('No audio ref. Skipping audio.');
        return;
      }

      console.info('Playing audio stream:', stream);
      audioRef.current.srcObject = stream;

      if (audioContext.state === 'suspended') {
        console.info('Resuming audio context');
        audioContext.resume();
      }
    }

    attachStream();
    return () => {
      // Stop analyzer
      clearTimeout(analyzerRef.current);
    };
  }, [client.stream]);

  useEffect(() => {
    // Handle output device change
    const outputDeviceSubscription = outputDevice$.subscribe(
      async (outputDevice) => {
        if (isNil(outputDevice)) return;
        let device = await findDeviceByLabel(outputDevice);

        if (!device || !device.deviceId) {
          const [firstDevice] = await navigator.mediaDevices.enumerateDevices();
          if (!firstDevice || !firstDevice.deviceId) return;
          device = firstDevice;
        }
        if (isNil(audioRef.current)) {
          return;
        }
        await audioRef.current.setSinkId(device.deviceId);
      }
    );

    return () => {
      // Unsubscribe
      outputDeviceSubscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!containerRef) return;
    setTimeout(() => setShowStatus(false), 10000);
  }, [isUser]);

  function toggleVolumeSlider() {
    if (isUser) return;
    setShowVolumeSlider(!showVolumeSlider);
  }

  const Muted = muted ? MicrophoneMuted : Microphone;
  const Deafened = deafened ? VolumeMuted : Volume;

  return (
    <div
      ref={containerRef}
      className={clsx(
        'mt-3 z-10 p-2 justify-between items-center rounded-lg shadow-sm bg-primary-200',
        'sm:m-0',
        'lg:px-4',
        {
          'fixed left-12 bottom-8 w-96 z-10': isUser,
          'ring-2 ring-green-700':
            (isUser && !muted && isSpeaking) || (!isUser && isSpeaking),
        }
      )}
      onMouseEnter={() => setShowStatus(true)}
      onMouseLeave={() => setShowStatus(false)}
    >
      {isUser && (
        <div
          className={clsx('block transition-all duration-75', {
            'opacity-100': showStatus,
            'opacity-0': !showStatus,
          })}
        >
          <ClientStatus />
        </div>
      )}
      <div className="flex items-center">
        <div className="flex items-center flex-1 min-w-0">
          <ClientAvatar
            client={client}
            clientType={clientType}
            onClick={toggleVolumeSlider}
          />
          <span
            className={clsx(
              'px-2 py-1 ml-2',
              'text-sm font-bold rounded-md',
              'xl:px-4 xl:py-2',
              'xl:rounded-xl xl:px-4 xl:py-2 xl:text-lg',
              'truncate min-w-0',
              {
                'bg-primary-text text-secondary-text ': clientType === 'self',
                'bg-secondary-200 text-primary-text': clientType === 'peer',
              }
            )}
          >
            {client.username}
          </span>
        </div>

        {!isUser && !showVolumeSlider && deafened && (
          <div
            className={clsx(
              'p-2 md:p-2 lg:p-3 mx-2',
              'rounded-full outline-none transition-all ease-linear focus:outline-none',
              {
                'text-primary-text bg-red-500': deafened,
                'bg-primary-text text-secondary-text': !deafened,
              }
            )}
          >
            <Deafened
              className="h-3 md:h-4 lg:h-5"
              aria-label="This user is deafened."
            />
          </div>
        )}

        {!isUser && !showVolumeSlider && muted && (
          <div
            className={clsx(
              'p-2 md:p-2 lg:p-3 mx-2',
              'rounded-full outline-none transition-all ease-linear focus:outline-none',
              {
                'text-primary-text bg-red-500': muted,
                'bg-primary-text text-secondary-text': !muted,
              }
            )}
          >
            <Muted
              className="h-3 md:h-4 lg:h-5"
              aria-label="This user is muted."
            />
          </div>
        )}

        <ClientInput
          client={client}
          volume={userVolume}
          setShowVolumeSlider={setShowVolumeSlider}
          type={clientType}
          closeSession={closeSession}
        />
      </div>
      {clientType === 'peer' && (
        <audio
          ref={audioRef}
          className="fixed hidden w-0 h-0"
          controls={false}
          autoPlay
          muted
          playsInline
        />
      )}
    </div>
  );
}

export default memo(ClientDisplay);
