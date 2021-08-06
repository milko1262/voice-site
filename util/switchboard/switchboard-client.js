import {
  addClient,
  updateClient,
  getActiveClient,
  clients$,
} from 'observables/clients';
import { clone, equals, isNil, not, prop, props } from 'ramda';
import { audio$, setAudioContext } from 'observables/audio';
import {
  setDeafened,
  setMuted,
  setInputVolume,
  setOutputVolume,
  setUserVolumes,
  settings$,
  setInputSensitivity,
  setInputDevice,
  setOutputDevice,
} from 'observables/settings';
import nextApply from 'util/observable/next-apply';
import { map, pluck, take } from 'rxjs/operators';
import { setRoom, setUsername, user$ } from 'observables/user';
import { forkJoin } from 'rxjs';
import { janus$, setError, stopAllTracks } from 'observables/janus';
import { nodes$, updateNode } from 'observables/nodes';
import takeLatest from 'util/observable/take-latest';
import {
  calculateDistance,
  calculateForwardDirectionVector,
  calculateHeadDirectionVector,
  parseStringPositions,
} from './positions';

function sendConfigMessage(dataChannel, uuid, message) {
  dataChannel.sendDataMessage({
    type: 'clientConfigUpdate',
    uuid,
    client: message,
  });
}

function updateUserPosition(position) {
  audio$.pipe(take(1), map(prop('audioContext'))).subscribe((audioContext) => {
    const newContext = clone(audioContext);
    const headVector = calculateHeadDirectionVector(position);
    const forwardVector = calculateForwardDirectionVector(position);

    // Update listener coordinates
    if (newContext.listener.positionX) {
      newContext.listener.positionX.value = position.x;
      newContext.listener.positionY.value = position.y;
      newContext.listener.positionZ.value = position.z;

      // Update listener head location
      newContext.listener.upX.value = headVector.x;
      newContext.listener.upY.value = headVector.y;
      newContext.listener.upZ.value = headVector.z;

      // Update listener facing direction
      newContext.listener.forwardX.value = forwardVector.x;
      newContext.listener.forwardY.value = forwardVector.y;
      newContext.listener.forwardZ.value = forwardVector.z;
    } else {
      newContext.listener.setPosition(position.x, position.y, position.z);
      newContext.listener.setOrientation(
        forwardVector.x,
        forwardVector.y,
        forwardVector.z,
        headVector.x,
        headVector.y,
        headVector.z
      );
    }

    setAudioContext(newContext);
  });
}

function updatePeerPosition(client, position) {
  if (!client) return;

  const { player: uuid, x, y, z } = position;

  // Don't update position if panner node is not initialized
  nodes$
    .pipe(
      take(1),
      map((nodes) => nodes.find((current) => current.uuid === uuid))
    )
    .subscribe((clientNode) => {
      if (!clientNode || !clientNode.node) return;
      const newNode = clone(clientNode.node);
      const forwardVector = calculateForwardDirectionVector(position);

      // Update coordinates
      newNode.positionX.value = x;
      newNode.positionY.value = y;
      newNode.positionZ.value = z;

      // Update forward direction
      newNode.orientationX.value = forwardVector.x;
      newNode.orientationY.value = forwardVector.y;
      newNode.orientationZ.value = forwardVector.z;

      // Update client node
      updateNode(uuid, { node: newNode });
    });
}

function initializeUserClient(uuid, token, room) {
  // Update user information
  nextApply(user$, { uuid, token, room });

  // Create user client
  addClient({ uuid, room });

  // Initialize user media if available
  if (navigator.mediaDevices.getUserMedia) {
    console.info("Initializing client's own stream");
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then(async (stream) => {
        const { speechNode } = await takeLatest(audio$);
        updateClient(uuid, {
          stream,
          speechNode,
        });
      })
      .catch(() => setError('INVALID_INPUT'));
  }
}

function isWithinDistance(firstPosition, secondPosition) {
  return (
    firstPosition.world === secondPosition.world &&
    firstPosition.server_name === secondPosition.server_name &&
    calculateDistance(firstPosition, secondPosition) <= 80
  );
}

const userUUID$ = user$.pipe(take(1), pluck('uuid'));
const dataChannel$ = janus$.pipe(take(1), pluck('dataChannel'));
const userSettings$ = settings$.pipe(
  take(1),
  map(
    props([
      'muted',
      'deafened',
      'outputVolume',
      'inputVolume',
      'inputThreshold',
      'volumes',
      'inputDevice',
      'outputDevice',
    ])
  )
);

async function cleanUpPeerFeeds() {
  // Detach feeds
  const feeds = await takeLatest(janus$.pipe(pluck('feeds')));
  await Promise.all(feeds.map((feed) => feed.detach()));
  nextApply(janus$, { feeds: [] });

  // Detach publisher
  const videoRoom = await takeLatest(janus$.pipe(pluck('videoRoom')));
  if (videoRoom) {
    videoRoom.send({ message: { request: 'leave' } });
    videoRoom.detach();
    const client = await takeLatest(getActiveClient());
    clients$.next([client]);
  }
}

async function handleMessage(event) {
  let message = event.data;

  try {
    // Parse message
    message = JSON.parse(message);
  } catch (err) {
    console.error('Invalid json message:', message);
    return;
  }

  switch (message.cmd) {
    case 'info': {
      const {
        uuid: defaultUUID,
        token: defaultToken,
        room: defaultRoom,
      } = await takeLatest(user$);
      const {
        player: uuid = defaultUUID,
        token = defaultToken,
        room = defaultRoom,
      } = message;

      console.info('Initializing user client');
      initializeUserClient(uuid, token, room);

      // Join previous room if present
      if (isNil(room)) return;

      console.info('Joining previously connected room:', room);
      const { client } = await takeLatest(janus$);

      // Remove any previously attached peers
      await cleanUpPeerFeeds();

      // Disconnect from old client
      if (client.isConnected()) await client.disconnect();

      // Connect client to new room
      await client.connect();
      await client.getPublisher().joinAndPublish(room, uuid, token);
      break;
    }
    case 'updatePositions': {
      const positions = parseStringPositions(message.positions);
      getActiveClient().subscribe((activeClient) => {
        const userPosition = positions.find(
          ({ player: currentUUID }) => currentUUID === activeClient.uuid
        );

        if (isNil(userPosition)) return;

        // Initialize active client username
        if (isNil(activeClient.username)) {
          const playerUsername = userPosition.player_name;
          updateClient(activeClient.uuid, { username: playerUsername });
          setUsername(playerUsername);
        }

        updateUserPosition(userPosition);

        positions
          .filter(({ player }) => not(equals(player, activeClient.uuid)))
          .forEach((position) => {
            if (isNil(position)) return;

            // Check if player is within the distance threshold
            if (!isWithinDistance(position, userPosition)) return;

            const { player: uuid, player_name: username } = position;

            clients$.pipe(take(1)).subscribe(async (clients) => {
              const currentClient = clients.find(
                (client) => client.uuid === uuid
              );

              if (isNil(currentClient)) return;

              // Update client if username not present
              if (!currentClient.username) updateClient(uuid, { username });

              // Update positions
              updatePeerPosition(currentClient, position);
            });
          });
      });
      break;
    }
    case 'joinRoom': {
      console.info('Message to join room:', message.room);
      const { room } = message;
      const { client } = await takeLatest(janus$);
      const { uuid, token } = await takeLatest(user$);

      // Remove any previously attached peers
      await cleanUpPeerFeeds();

      // Disconnect from old client
      if (client.isConnected()) await client.disconnect();

      // Assign new room
      setRoom(room);

      // Connect client to new room
      if (!isNil(room)) {
        await client.connect();
        await client.getPublisher().joinAndPublish(room, uuid, token);
      }
      break;
    }
    case 'updateConfig': {
      const {
        inputVolume,
        outputVolume,
        inputThreshold,
        volumes,
        inputDevice,
        outputDevice,
      } = message.config;
      let { muted, deafened } = message.config;
      console.info('Received message to update config:', message.config);
      // Convert values
      // They all come as strings in the config so need manually converted
      muted = muted === 'true'; // Convert to boolean
      deafened = deafened === 'true'; // Convert to boolean

      forkJoin([dataChannel$, userUUID$, userSettings$]).subscribe(
        async ([dataChannel, uuid, settings]) => {
          const [
            currentMuted,
            currentDeafened,
            currentOutputVolume,
            currentInputVolume,
            currentInputThreshold,
            currentVolumes,
            currentInputDevice,
            currentOutputDevice,
          ] = settings;

          if (currentInputDevice !== inputDevice) {
            setInputDevice(inputDevice);
          }

          if (currentOutputDevice !== outputDevice) {
            setOutputDevice(outputDevice);
          }

          if (currentInputThreshold !== inputThreshold) {
            setInputSensitivity(inputThreshold);
          }

          // Update volumes
          if (volumes !== currentVolumes && !isNil(volumes)) {
            setUserVolumes(volumes);
          }

          const dataChannelOpen = !!dataChannel && dataChannel.isOpen();
          if (outputVolume !== currentOutputVolume) {
            // Update volume
            setOutputVolume(outputVolume);
          }

          if (currentInputVolume !== inputVolume) {
            // Update input volume
            setInputVolume(inputVolume);
          }

          if (!dataChannel || !dataChannel.isOpen()) {
            setMuted(muted);
            setDeafened(deafened);
            console.info('Data channel not open.');
            return;
          }

          // Handle muted
          if (muted !== currentMuted) {
            if (dataChannelOpen)
              sendConfigMessage(dataChannel, uuid, { muted });
            setMuted(muted);
          }

          // Handle deafened
          if (deafened !== currentDeafened) {
            if (dataChannelOpen)
              sendConfigMessage(dataChannel, uuid, { deafened });
            setDeafened(deafened);
          }
        }
      );
      break;
    }
    default:
      break;
  }
}

export async function sendAllConfigMessages(client) {
  const { dataChannel } = await takeLatest(janus$);
  const { muted, deafened } = client;
  sendConfigMessage(dataChannel, client.uuid, { muted, deafened });
}

function handleOpen(event) {
  console.info('Switchboard socket open');
  console.info('Event:', event);
}

function handleClose(event) {
  console.info('Connection closed');
  console.info(event);
}

function handleError(error) {
  console.info('Socket error ocurred');
  console.info('Error:', error);
}

export default function createSwitchboardClient() {
  const socket = new WebSocket('wss://vapi.veltpvp.com');
  socket.onopen = handleOpen;
  socket.onmessage = handleMessage;
  socket.onclose = handleClose;
  socket.onerror = handleError;

  function requestConfigUpdate(key, value, operation = 'SET') {
    const valueStr = value.toString();
    const message = JSON.stringify({
      topic: 'requestConfigUpdate',
      command: {
        operation,
        key,
        value: value.toString() === '[object Object]' ? value : valueStr, // Config stores everything as strings
      },
    });
    socket.send(message);
  }

  function close() {
    socket.close(1000);
  }

  return { socket, close, requestConfigUpdate };
}
