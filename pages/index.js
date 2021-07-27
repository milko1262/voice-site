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
  setSpeechNode,
} from 'observables/audio';
import { janus$, setClient, setStatus } from 'observables/janus';
import { user$ } from 'observables/user';
import { isNil } from 'ramda';
import { useEffect, useState } from 'react';
import { useObservable } from 'rxjs-hooks';
import { pluck, take } from 'rxjs/operators';
import { createAudioContext } from 'util/audio';
import InputThresholdNode from 'util/nodes/input-threshold-node';
import createJanusClient from 'util/janus/client';
import SpeechNode from 'util/nodes/speech-node';
import takeLatest from 'util/observable/take-latest';
import createSwitchboardClient from 'util/switchboard/switchboard-client';
import StatusModal from 'components/status-modal';
import ErrorModal from 'components/error-modal';

const userToken$ = user$.pipe(pluck('token'));
const audioContext$ = audio$.pipe(pluck('audioContext'));
const janusStatus$ = janus$.pipe(pluck('status'));
const janusError$ = janus$.pipe(pluck('error'));

function Home() {
  const [janusClient, setJanusClient] = useState(null);
  const status = useObservable(() => janusStatus$, 'Initializing client...');
  const error = useObservable(() => janusError$);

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

    // Initialize input gain
    const inputGain = audioContext.createGain();
    const thresholdNode = new InputThresholdNode(audioContext, 0);
    inputGain.connect(thresholdNode.getNode());
    const speechNode = new SpeechNode(audioContext, -50);
    setSpeechNode(speechNode);
    inputGain.gain.value = 1;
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
      setStatus('Waiting to join room...');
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
            !isNil(status) || !isNil(error),
        })}
      >
        {!isNil(error) && <ErrorModal error={error} />}
        {!isNil(status) && isNil(error) && <StatusModal status={status} />}
        {isNil(status) && isNil(error) && (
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
