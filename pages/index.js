import clsx from 'clsx';
import ClientListView from 'components/client/client-list-view';
import Footer from 'components/footer';
import Navigation from 'components/navigation';
import Head from 'next/head';
import {
  audio$,
  setAudioContext,
  setOutputGainNode,
  setInputGainNode,
  setSwitchboardClient,
  setThresholdNode,
} from 'observables/audio';
import { janus$, setClient } from 'observables/janus';
import { user$ } from 'observables/user';
import { isNil } from 'ramda';
import { useEffect, useState } from 'react';
import { useObservable } from 'rxjs-hooks';
import { pluck, take } from 'rxjs/operators';
import { createAudioContext } from 'util/audio';
import InputThresholdNode from 'util/input-threshold-node';
import createJanusClient from 'util/janus/client';
import takeLatest from 'util/observable/take-latest';
import createSwitchboardClient from 'util/switchboard/switchboard-client';

const userToken$ = user$.pipe(pluck('token'));
const audioContext$ = audio$.pipe(pluck('audioContext'));
const janusStatus$ = janus$.pipe(pluck('status'));

function Status({ status }) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center bg-secondary-200 py-12 px-16 shadow-md rounded-xl',
        {
          hidden: isNil(status),
          block: !isNil(status),
        }
      )}
    >
      <svg className="animate-spin h-10 text-primary-100" viewBox="0 0 24 24">
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      <p className="mt-4 text-xl text-white font-bold tracking-wide">
        {status}
      </p>
    </div>
  );
}

function Home() {
  const [janusClient, setJanusClient] = useState(null);
  const status = useObservable(() => janusStatus$, 'Initializing client...');

  // Disconnects the janus client
  function closeSession() {
    if (!janusClient || !janusClient.isConnected()) {
      return;
    }

    janusClient.disconnect();
    setJanusClient(null);
  }

  async function handleClickResume() {
    const audioContext = await takeLatest(audioContext$);
    if (audioContext.state !== 'suspended') return;
    await audioContext.resume();
  }

  useEffect(() => {
    console.info('Initializing voice client');

    // Initialize audio context
    console.info('Creating audio context');
    const audioContext = createAudioContext();
    setAudioContext(audioContext);
    const inputGain = audioContext.createGain();
    const thresholdNode = new InputThresholdNode(audioContext, 0);
    inputGain.connect(thresholdNode.getNode());
    setInputGainNode(inputGain);
    setThresholdNode(thresholdNode);

    // Resume audio context within user intereaction on the page
    window.addEventListener('click', handleClickResume);

    const gainNode = audioContext.createGain();
    gainNode.gain.value = 1.0;
    gainNode.connect(audioContext.destination);
    setOutputGainNode(gainNode);

    // Resume audio context within user intereaction on the page
    window.addEventListener('click', handleClickResume);

    // Resume audio context within user intereaction on the page
    window.addEventListener('click', handleClickResume);

    // Connect to switchboard
    console.info('Connecting to switchboard client');
    const switchboardClient = createSwitchboardClient();
    setSwitchboardClient(switchboardClient);

    // Connect to janus
    userToken$.pipe(take(1)).subscribe(async (token) => {
      if (!token) {
        console.info('No token provided. Skipping connection step.');
        return;
      }

      if (janusClient && janusClient.isConnected()) {
        console.info('Disconnecting from janus');
        await janusClient.disconnect();
      }

      console.info('Creating janus client');
      const client = createJanusClient(token);

      console.info('Connecting to janus');
      await client.initialize();
      console.info('Janus client initialized. Waiting for room assignment...');

      // Initialize clients
      setClient(client);
      setJanusClient(client);
    });

    return () => {
      window.removeEventListener('click', handleClickResume);
      closeSession();
    };
  }, []);

  return (
    <div>
      <Head>
        <title>Velt Voice</title>
        <link rel="icon" href="/favicon.ico" />
      </Head>
      <main
        className={clsx('bg-primary-100', {
          'flex items-center justify-center min-h-screen max-h-full':
            !isNil(status),
        })}
      >
        {!isNil(status) && <Status status={status} />}
        {isNil(status) && (
          <>
            <Navigation />
            <ClientListView closeSession={closeSession} />
            <Footer />
          </>
        )}
      </main>
    </div>
  );
}

export default Home;
