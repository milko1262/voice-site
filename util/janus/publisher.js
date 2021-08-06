import {
  janus$,
  removeFeed,
  setDataChannel,
  setId,
  setPrivateId,
  setStatus,
  setStream,
  setVideoRoom,
} from 'observables/janus';
import { settings$ } from 'observables/settings';
import { map, pluck, take } from 'rxjs/operators';
import { isNil, props } from 'ramda';
import takeLatest from 'util/observable/take-latest';
import {
  findDeviceByLabel,
  getDeviceMediaStream,
  getMediaStream,
} from 'util/audio';
import { audio$ } from 'observables/audio';
import Janus from './janus';
import attachToRemoteFeed from './listener';
import createConfigChannel from './config-channel';

const simulcast = false;
const simulcast2 = false;

const acodec = null;
const vcodec = null;
var currentSource = null;
var currentStream = null;
var currentDestination = null;

async function getStream() {
  const deviceLabel = await takeLatest(settings$.pipe(pluck('inputDevice')));
  const device = await findDeviceByLabel(deviceLabel);
  return await (!isNil(device)
    ? getDeviceMediaStream(device)
    : getMediaStream({ audio: true, video: false }));
}

export async function getStreamWithGainNode() {
  const stream = await getStream();
  const [audioContext, thresholdNode, inputGainNode, speechNode] =
    await takeLatest(
      audio$.pipe(
        map(
          props([
            'audioContext',
            'thresholdNode',
            'inputGainNode',
            'speechNode',
          ])
        )
      )
    );

  const source = audioContext.createMediaStreamSource(stream);
  const destination =
    currentDestination || audioContext.createMediaStreamDestination();
  source
    .connect(inputGainNode)
    .connect(thresholdNode)
    .connect(speechNode)
    .connect(destination);
  currentSource = source;
  currentStream = destination.stream;
  currentDestination = destination;
  return destination.stream;
}

export async function resetInputStream() {
  currentSource.disconnect();
  await getStreamWithGainNode();
}

async function publishOwnFeed(videoRoom, useAudio) {
  videoRoom.createOffer({
    // Add data:true here i f you want to publish datachannels as well
    // Publishers are sendonly
    media: {
      audioRecv: false,
      videoRecv: false,
      audioSend: useAudio,
      videoSend: false,
      data: true,
    },
    stream: currentStream || (await getStreamWithGainNode()),
    simulcast,
    simulcast2,
    success(jsep) {
      Janus.debug('Got publisher SDP!', jsep);
      const publish = { request: 'configure', audio: useAudio, video: false };
      // You can force a specific codec to use when publishing by using the
      // audiocodec and videocodec properties, for instance:
      // 		publish.audiocodec = "opus"
      // to force Opus as the audio codec to use, or:
      // 		publishvideocodec = "vp9"
      // to force VP9 as the videocodec to use. In both case, though, forcing
      // a codec will only work if: (1) the codec is actually in the SDP (and
      // so the browser supports it), and (2) the codec is in the list of
      // allowed codecs in a room. With respect to the point (2) above,
      // refer to the text in janus.plugin.videoroom.jcfg for more details.
      // We allow people to specify a codec via query string, for demo purposes
      if (acodec) publish.audiocodec = acodec;
      if (vcodec) publish.videocodec = vcodec;
      videoRoom.send({ message: publish, jsep });
    },
    error(error) {
      Janus.error('WebRTC error:', error);
      if (useAudio) {
        publishOwnFeed(videoRoom, false);
      } else {
        window.alert(`WebRTC error... ${error.message}`);
        // TODO: add republish button
        // publishOwnFeed(videoRoom, true);
      }
    },
  });
}

async function joinAsPublisher(room, display, token) {
  const { videoRoom } = await takeLatest(janus$);
  const register = {
    request: 'join',
    ptype: 'publisher',
    room,
    display,
    token,
  };
  videoRoom.send({ message: register });
}

function attachToPublishers(publishers) {
  publishers.forEach(({ id, display, audio_codec: audio }) => {
    Janus.debug(`  >> [${id}] ${display} (audio: ${audio})`);
    attachToRemoteFeed(id, display, audio);
  });
}

async function handleRemoteJsep(msg, jsep) {
  const { videoRoom, stream } = await takeLatest(janus$);
  videoRoom.handleRemoteJsep({ jsep });

  // Check if any of the media we wanted to publish has
  // been rejected (e.g., wrong or unsupported codec)
  const audio = msg.audio_codec;
  if (
    stream &&
    stream.getAudioTracks() &&
    stream.getAudioTracks().length > 0 &&
    !audio
  ) {
    // Audio has been rejected
    Janus.warning("Our audio stream has been rejected, viewers won't hear us");
  }
}

function onAttach(pluginHandle) {
  const videoRoom = pluginHandle;
  Janus.log(
    `Plugin attached! (${videoRoom.getPlugin()}, id=${videoRoom.getId()})`
  );
  Janus.log('  -- This is a publisher/manager');
  setVideoRoom(videoRoom);
}

function onAttachError(error) {
  Janus.error('  -- Error attaching plugin...', error);
}

function onConsentDialog(on) {
  Janus.debug(`Consent dialog should be ${on ? 'on' : 'off'} now`);
}

function onIceState(state) {
  Janus.log(`ICE state changed to ${state}`);
}

function onMediaState(medium, on) {
  Janus.log(`Janus ${on ? 'started' : 'stopped'} receiving our ${medium}`);
}

function onWebrtcState(on) {
  Janus.log(
    `Janus says our WebRTC PeerConnection is ${on ? 'up' : 'down'} now`
  );
}

async function onJoin(msg) {
  // Assign id and private id
  setId(msg.id);
  setPrivateId(msg.private_id);
  Janus.log(`Successfully joined room ${msg.room} with ID ${msg.id}`);

  // Retrieve video room plugin
  const { videoRoom } = await takeLatest(janus$);

  // Publish client feed
  await publishOwnFeed(videoRoom, true);

  // Create configuration data channel
  const configChannel = createConfigChannel();
  configChannel.initialize(videoRoom);
  setDataChannel(configChannel);

  // Listen to existing feeds
  if (msg.publishers) {
    const list = msg.publishers;
    Janus.debug('Got a list of available publishers/feeds:', list);
    attachToPublishers(list);
  }

  // Clear status
  setStatus(null);
}

function onEvent(msg) {
  // Attach to new publishers
  if (msg.publishers) {
    const list = msg.publishers;
    Janus.debug('Got a list of available publishers/feeds:', list);
    attachToPublishers(list);
  }

  // Remove leaving publishers
  if (msg.leaving) {
    const { leaving } = msg;
    Janus.log(`Publisher left: ${leaving}`);
    removeFeed(leaving);
  }

  // Remove unpublished feeds
  if (msg.unpublished) {
    const { unpublished } = msg;
    Janus.log(`Publisher left: ${unpublished}`);

    // Hang up if we are the publisher
    if (unpublished === 'ok') {
      janus$.pipe(take(1)).subscribe(({ videoRoom }) => {
        videoRoom.hangup();
      });
      return;
    }

    removeFeed(unpublished);
  }

  if (!msg.error) return;

  // This is a "no such room" error: give a more meaningful description
  if (msg.error_code === 426) {
    window.alert('Error 426');
    return;
  }

  window.alert(msg.error);
}

function onDestroyed() {
  Janus.warn('The room has been destroyed!');
}

async function onMessage(msg, jsep) {
  Janus.debug(' ::: Got a message (publisher) :::', msg);
  if (jsep) {
    Janus.debug('Handling SDP as well...', jsep);
    await handleRemoteJsep(msg, jsep);
  }

  const event = msg.videoroom;
  Janus.debug(`Event: ${event}`);
  if (!event) return;

  switch (event) {
    case 'joined': {
      onJoin(msg);
      break;
    }
    case 'event':
      onEvent(msg);
      break;
    case 'destroyed':
      onDestroyed();
      break;
    default:
      break;
  }
}

function onLocalStream(stream) {
  Janus.debug(' ::: Got a local stream :::', stream);
  setStream(stream);
}

function onCleanUp() {
  Janus.log(' ::: Got a cleanup notification: we are unpublished now :::');
  setStream(null);
}

export function JanusPublisher(janus) {
  this.attach = () => {
    console.info('Connected to Janus socket. Attaching plugin...');
    return new Promise((resolve, reject) => {
      janus.attach({
        plugin: 'janus.plugin.videoroom',
        success: (plugin) => {
          onAttach(plugin);
          resolve();
        },
        error: (error) => {
          onAttachError(error);
          reject(error);
        },
        consentDialog: onConsentDialog,
        iceState: onIceState,
        mediaState: onMediaState,
        webrtcState: onWebrtcState,
        ondataopen: (label, protocol) => {
          console.info(`Opened channel ${label} using protocol ${protocol}`);
        },
        ondata: (data, label) => {
          console.info(`Got data from channel ${label}`);
          console.info('Data:', data);
        },
        onmessage: onMessage,
        onlocalstream: onLocalStream,
        oncleanup: onCleanUp,
      });
    });
  };

  this.joinAndPublish = async (room, display, token) => {
    setStatus('Joining voice room...');
    await joinAsPublisher(room, display, token);
  };
}
