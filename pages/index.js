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
  decibels$,
} from 'observables/audio';
import { janus$, setClient, setStatus } from 'observables/janus';
import { user$ } from 'observables/user';
import { isNil } from 'ramda';
import { useEffect, useState } from 'react';
import { useObservable } from 'rxjs-hooks';
import { pluck } from 'rxjs/operators';
import { createAudioContext, createSpeechNode } from 'util/audio';
import createJanusClient from 'util/janus/client';
import takeLatest from 'util/observable/take-latest';
import createSwitchboardClient from 'util/switchboard/switchboard-client';
import StatusModal from 'components/status-modal';
import ErrorModal from 'components/error-modal';
import { BehaviorSubject } from 'rxjs';

const userToken$ = user$.pipe(pluck('token'));
const audioContext$ = audio$.pipe(pluck('audioContext'));
const janusStatus$ = janus$.pipe(pluck('status'));
const janusError$ = janus$.pipe(pluck('error'));
const clicked = new BehaviorSubject(false);

function Home() {
  const [janusClient, setJanusClient] = useState(null);
  const status = useObservable(() => janusStatus$, 'Starting client...');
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
    if (audioContext.state !== 'suspended' || (await takeLatest(clicked)))
      return;
    clicked.next(true);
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

    async function connectNodes() {
      await audioContext.audioWorklet.addModule(
        'worklets/input-threshold-node.js'
      );
      await audioContext.audioWorklet.addModule('worklets/speech-node.js');
      const thresholdNode = new AudioWorkletNode(
        audioContext,
        'input-threshold-processor'
      );

      thresholdNode.port.onmessage = (event) => {
        const { data } = event;
        decibels$.next(data.decibels);
      };

      const speechNode = createSpeechNode(audioContext);
      setSpeechNode(speechNode);
      setInputGainNode(inputGain);
      setThresholdNode(thresholdNode);

      // Resume audio context within user intereaction on the page
      window.addEventListener('click', handleClickResume);

      // Create output gain node
      const gainNode = audioContext.createGain();
      gainNode.connect(audioContext.destination);
      setOutputGainNode(gainNode);

      // Retrieve user token to connect to janus
      const token = await takeLatest(userToken$);

      // SKip connecting if token is null
      if (!token) {
        console.info('No token provided. Skipping connection step.');
        return;
      }

      // Disconnect from janus if already connected
      if (janusClient && janusClient.isConnected()) {
        console.info('Disconnecting from janus');
        await janusClient.disconnect();
      }

      // Connect to janus client
      console.info('Creating janus client');
      const client = createJanusClient(token);
      console.info('Initializing janus client');
      setStatus('Starting client...');
      await client.initialize();
      console.info('Janus client initialized. Waiting for room assignment...');

      // Assign clients
      setClient(client);
      setJanusClient(client);

      // Connect to switchboard
      console.info('Connecting to switchboard client');
      const switchboardClient = createSwitchboardClient();
      setSwitchboardClient(switchboardClient);
      setStatus('Waiting for room assignment...');
    }

    connectNodes();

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
