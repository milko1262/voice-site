import { partition } from 'ramda';
import { map, pluck, take } from 'rxjs/operators';
import { appendIfNotPresent } from 'util/array';
import nextApply from 'util/observable/next-apply';

const { BehaviorSubject } = require('rxjs');

const janus$ = new BehaviorSubject({
  client: null,
  videoRoom: null,
  id: null,
  privateId: null,
  stream: null,
  feeds: [],
});
const applyJanus = nextApply(janus$);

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

export {
  janus$,
  setClient,
  setVideoRoom,
  setId,
  setPrivateId,
  setStream,
  addFeed,
  removeFeed,
  findFeedById,
};
