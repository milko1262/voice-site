import { setStatus } from 'observables/janus';
import Janus from './janus';
import { JanusPublisher } from './publisher';

export default function createJanusClient(token) {
  let janus;
  let publisher;

  function initialize() {
    setStatus('Starting client...');
    return new Promise((resolve) =>
      Janus.init({
        debug: true,
        dependencies: Janus.useDefaultDependencies(),
        callback: () => resolve(),
      })
    );
  }

  function connect() {
    return new Promise((resolve, reject) => {
      setStatus('Connecting client...');
      janus = new Janus({
        token,
        server: 'wss://vapi.veltpvp.com/janus',
        iceServers: [
          {
            urls: 'stun:stun.veltpvp.com:19302',
          },
        ],
        success: async () => {
          setStatus('Waiting to join room...');
          publisher = new JanusPublisher(janus);
          await publisher.attach();
          resolve();
        },
        error: () => {
          setStatus('Failed to connect to Velt Voice!');
          Janus.error('Failed to connect to janus');
          reject();
        },
        destroyed: () => Janus.error('Janus client was destroyed'),
      });
    });
  }

  function disconnect() {
    return janus.destroy();
  }

  function isConnected() {
    return janus && janus.isConnected();
  }

  function getPublisher() {
    return publisher;
  }

  function getClient() {
    return janus;
  }

  return {
    initialize,
    connect,
    disconnect,
    isConnected,
    getPublisher,
    getClient,
  };
}
