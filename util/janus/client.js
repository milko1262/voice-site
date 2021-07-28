import { setStatus } from 'observables/janus';
import Janus from './janus';
import publishFeed from './publisher';

export default function createJanusClient(token) {
  let janus;

  async function initialize() {
    setStatus('Initializing client...');
    return new Promise((resolve) =>
      Janus.init({
        debug: true,
        dependencies: Janus.useDefaultDependencies(),
        callback: () => resolve(),
      })
    );
  }

  async function connect() {
    setStatus('Connecting...');
    janus = new Janus({
      token,
      server: 'wss://vapi.veltpvp.com/janus',
      iceServers: [
        {
          urls: 'stun:stun.veltpvp.com:19302',
        },
      ],
      success: () => publishFeed(janus),
      error: () => Janus.error('Failed to connect to janus'),
      destroyed: () => Janus.error('Janus client was destroyed'),
    });
  }

  function disconnect() {
    return janus.hangup();
  }

  function isConnected() {
    return janus.destroy();
  }

  function getClient() {
    return janus;
  }

  return { initialize, connect, disconnect, isConnected, getClient };
}
