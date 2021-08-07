import { audio$ } from 'observables/audio';
import {
  addClient,
  findClient,
  removeClient,
  updateClient,
} from 'observables/clients';
import {
  addFeed,
  findFeedById,
  janus$,
  sendAllConfigMessages,
} from 'observables/janus';
import { addNode, removeNode } from 'observables/nodes';
import {
  settings$,
  setUserVolumes,
  setVolumeClient,
} from 'observables/settings';
import { user$ } from 'observables/user';
import { isNil, mergeRight, props, isEmpty } from 'ramda';
import { forkJoin } from 'rxjs';
import { pluck, take } from 'rxjs/operators';
import { createSpeechNode } from 'util/audio';
import takeLatest from 'util/observable/take-latest';
import Janus from './janus';

const userRoom$ = user$.pipe(pluck('room'));

var audioPhysicsConfig = {
  directionalAudio: true,
  panningModel: 'HRTF', // human head
  distanceModel: 'inverse', // inverse, linear, or exponential
  maxDistance: 80, // max distance for audio rolloff
  rolloffFactor: 0.5, // higher means faster volume loss
  refDistance: 1, // reference distance for reducing volume
};

export function setPhysicsConfig(config) {
  if (!isNil(config))
    audioPhysicsConfig = mergeRight(audioPhysicsConfig, config);
}

async function addPeerClient(uuid, stream) {
  if (!isNil(await findClient(uuid))) {
    console.warn('Duplicate client stream:', uuid, stream);
    return;
  }
  const { audioContext, outputGainNode } = await takeLatest(audio$);
  // Create panner node
  const userSpecificGainNode = audioContext.createGain();
  const speechNode = createSpeechNode(audioContext);
  const audioSource = audioContext.createMediaStreamSource(stream);
  const { volumes } = await takeLatest(settings$);
  const volume = volumes[uuid] || 1;
  const node = new PannerNode(audioContext, audioPhysicsConfig);
  userSpecificGainNode.gain.setValueAtTime(volume, audioContext.currentTime);

  // default position is zero, facing south.
  // note that for default cone values, orientation of speaker
  // isn't significant
  node.positionX.value = 0;
  node.positionY.value = 0;
  node.positionZ.value = 0;

  // Hook everything up
  audioSource
    .connect(userSpecificGainNode)
    .connect(node)
    .connect(speechNode)
    .connect(outputGainNode);

  // Add panner node
  addNode({ uuid, node });

  // Create and display client
  const client = await addClient({
    uuid,
    stream,
    userSpecificGainNode,
    speechNode,
    volume: volume * 100.0,
  });

  setVolumeClient(client, volume, uuid);

  setTimeout(() => sendAllConfigMessages(client), 500);
}

function subscribeToFeed(remoteFeed, id, privateId, room, video) {
  // We wait for the plugin to send us an offer
  const subscribe = {
    request: 'join',
    ptype: 'subscriber',
    feed: id,
    private_id: privateId,
    room,
  };

  // In case you don't want to receive audio, video or data, even if the
  // publisher is sending them, set the 'offer_audio', 'offer_video' or
  // 'offer_data' properties to false (they're true by default), e.g.:
  // 		subscribe["offer_video"] = false;
  // For example, if the publisher is VP8 and this is Safari, let's avoid video
  if (
    Janus.webRTCAdapter.browserDetails.browser === 'safari' &&
    (video === 'vp9' || (video === 'vp8' && !Janus.safariVp8))
  ) {
    Janus.warning(
      `Publisher is using ${video}, but Safari doesn't support it: disabling video`
    );
    subscribe.offer_video = false;
  }

  remoteFeed.send({ message: subscribe });
}

function answerSDP(remoteFeed, jsep, room) {
  remoteFeed.createAnswer({
    jsep,
    // Add data:true here if you want to subscribe to datachannels as well
    // (obviously only works if the publisher offered them in the first place)
    media: { audioSend: false, videoSend: false, data: true },
    success(answerJsep) {
      Janus.debug('Got SDP!', answerJsep);
      const body = { request: 'start', room };
      remoteFeed.send({ message: body, jsep: answerJsep });
    },
    error(error) {
      Janus.error('WebRTC error:', error);
      window.alert(`WebRTC error... ${error.message}`);
    },
  });
}

export function attachToRemoteFeed(id, video) {
  forkJoin([userRoom$.pipe(take(1)), janus$.pipe(take(1))]).subscribe(
    ([room, { client: janus, privateId }]) => {
      const localVideo = video?.toUpperCase();
      let remoteFeed = null;

      // Handle plugin attached
      function onSuccess(pluginHandle) {
        remoteFeed = pluginHandle;
        remoteFeed.simulcastStarted = false;
        remoteFeed.videoCodec = localVideo;
        Janus.log(
          `Plugin attached! (${remoteFeed.getPlugin()}, id=${remoteFeed.getId()})`
        );
        Janus.log('  -- This is a subscriber');
        subscribeToFeed(remoteFeed, id, privateId, room, localVideo);
      }

      // Handle plugin attach error
      function onError(error) {
        Janus.error('  -- Error attaching plugin...', error);
        window.alert(`Error attaching plugin... ${error}`);
      }

      // Handle remote feed attach
      function onAttach(msg) {
        // Subscriber created and attached
        remoteFeed.rfid = msg.id;
        remoteFeed.rfdisplay = msg.display;
        addFeed(remoteFeed);
        Janus.log(
          `Successfully attached to feed ${remoteFeed.rfid} (${remoteFeed.rfdisplay}) in room ${msg.room}`
        );
      }

      // Handle remote feed event
      function onEvent({ temporal, substream }) {
        // TODO: Birtate
        // Check if we got a simulcast-related event from this publisher
        if (isNil(substream) || isNil(temporal)) return;

        // Add bitrate selector
        if (!remoteFeed.simulcastStarted) {
          remoteFeed.simulcastStarted = true;
        }
        // We just received notice that there's been a switch
      }

      // Handle message events
      function onMessage(msg, jsep) {
        Janus.debug(' ::: Got a message (subscriber) :::', msg);
        const event = msg.videoroom;
        Janus.debug(`Event: ${event}`);

        if (msg.error) {
          window.alert(msg.error);
          return;
        }

        if (jsep) {
          Janus.debug('Handling SDP as well...', jsep);
          answerSDP(remoteFeed, jsep, room);
        }

        if (!event) return;

        switch (event) {
          case 'attached': {
            onAttach(msg);
            break;
          }
          case 'event': {
            onEvent(msg);
            break;
          }
          default:
            break;
        }
      }

      // Handle ice state
      function onIceState(state) {
        Janus.log(
          `ICE state of this WebRTC PeerConnection (feed #${remoteFeed.rfid}) changed to ${state}`
        );
      }

      // Handle webrtc state
      function onWebrtcState(on) {
        Janus.log(
          `Janus says this WebRTC PeerConnection (feed #${
            remoteFeed.rfid
          }) is ${on ? 'up' : 'down'} now`
        );
      }

      // Handle remote stream
      function onRemoteStream(stream) {
        const uuid = remoteFeed.rfdisplay;
        Janus.debug(`Remote feed #${remoteFeed.rfid}, stream:`, stream);
        addPeerClient(uuid, stream);
      }

      // Handle clean up
      function onCleanUp() {
        Janus.log(` ::: Got a cleanup notification (remote feed ${id}) :::`);
        findFeedById(id).subscribe(({ rfdisplay: uuid }) => {
          removeClient(uuid);
          removeNode(uuid);
        });
      }

      function onData(event, label) {
        if (isNil(event) || isEmpty(event)) return;
        let data;

        try {
          data = JSON.parse(event);
        } catch (err) {
          return;
        }

        Janus.log(`Got data from feed ${id}:`, data, label);
        switch (data.type) {
          case 'clientConfigUpdate':
            updateClient(data.uuid, data.client);
            break;
          default:
            break;
        }
      }

      janus.getClient().attach({
        plugin: 'janus.plugin.videoroom',
        success: onSuccess,
        error: onError,
        onmessage: onMessage,
        iceState: onIceState,
        webrtcState: onWebrtcState,
        ondata: onData,
        onremotestream: onRemoteStream,
        oncleanup: onCleanUp,
        ondataopen: onData,
      });
    }
  );
}
