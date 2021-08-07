import { isNil, partition } from 'ramda';
import { map, pluck, take } from 'rxjs/operators';
import { appendIfNotPresent } from 'util/array';
import { getStreamWithGainNode } from 'util/janus/publisher';
import nextApply from 'util/observable/next-apply';
import takeLatest from 'util/observable/take-latest';

const { BehaviorSubject } = require('rxjs');

const janus$ = new BehaviorSubject({
  client: null,
  videoRoom: null,
  id: null,
  privateId: null,
  stream: null,
  dataChannel: null,
  status: null,
  feeds: [],
  status: null,
  error: null,
});
const applyJanus = nextApply(janus$);

function stopAllTracks(stream) {
  stream.getAudioTracks().forEach((track) => {
    stream.removeTrack(track);
    track.stop();
  });
  stream.getVideoTracks().forEach((track) => {
    stream.removeTrack(track);
    track.stop();
  });
}

function setClient(client) {
  applyJanus({ client });
}

function setVideoRoom(videoRoom) {
  applyJanus({ videoRoom });
}

function setId(id) {
  applyJanus({ id });
}

function setPrivateId(privateId) {
  applyJanus({ privateId });
}

function setStream(stream) {
  applyJanus({ stream });
}

function setStatus(status) {
  applyJanus({ status });
}

function setError(error) {
  applyJanus({ error });
}

function addFeed(feed) {
  janus$.pipe(take(1), pluck('feeds')).subscribe((feeds) => {
    const newFeeds = appendIfNotPresent(feed, feeds);
    applyJanus({ feeds: newFeeds });
  });
}

function removeFeed(feed) {
  janus$.pipe(take(1), pluck('feeds')).subscribe((feeds) => {
    const [foundFeeds, notFeeds] = partition(
      (current) => current.rfid === feed,
      feeds
    );
    foundFeeds.map((feed) => feed.detach());
    applyJanus({ feeds: notFeeds });
  });
}

function findFeedById(feed) {
  return janus$.pipe(
    take(1),
    pluck('feeds'),
    map((feeds) => feeds.find((current) => current.rfid === feed))
  );
}

function setDataChannel(dataChannel) {
  applyJanus({ dataChannel });
}

async function sendAllConfigMessages(client) {
  const { dataChannel } = await takeLatest(janus$);
  sendConfigMessage(dataChannel, client.uuid, {
    muted: client.muted || false,
    deafened: client.deafened || false,
  });
}

function sendConfigMessage(dataChannel, uuid, message) {
  dataChannel.sendDataMessage({
    type: 'clientConfigUpdate',
    uuid,
    client: message,
  });
}

export {
  janus$,
  setClient,
  setVideoRoom,
  setId,
  setPrivateId,
  setStream,
  setStatus,
  sendAllConfigMessages,
  setError,
  addFeed,
  removeFeed,
  findFeedById,
  stopAllTracks,
  sendConfigMessage,
  setDataChannel,
};
