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
} from 'observables/audio';
import { setClient } from 'observables/janus';
import { user$ } from 'observables/user';
import { prop } from 'ramda';
import { useEffect, useState } from 'react';
import { map, pluck, take } from 'rxjs/operators';
import { createAudioContext } from 'util/audio';
import createJanusClient from 'util/janus/client';
import takeLatest from 'util/observable/take-latest';
import createSwitchboardClient from 'util/switchboard/switchboard-client';

const userToken$ = user$.pipe(map(prop('token')));
const audioContext$ = audio$.pipe(pluck('audioContext'));

function Home() {
  const [janusClient, setJanusClient] = useState(null);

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
    setInputGainNode(inputGain);

    // Resume audio context within user intereaction on the page
    window.addEventListener('click', handleClickResume);

    const gainNode = audioContext.createGain();
    gainNode.gain.value = 1.0;
    gainNode.connect(audioContext.destination);
    setOutputGainNode(gainNode);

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
      <main className="bg-primary-100">
        <Navigation />
        <ClientListView closeSession={closeSession} />
        <Footer />
      </main>
    </div>
  );
}

export default Home;
