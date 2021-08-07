import {
  compose,
  concat,
  mergeLeft,
  mergeRight,
  not,
  partition,
  propEq,
} from 'ramda';
import { BehaviorSubject, forkJoin } from 'rxjs';
import { map, pluck, take } from 'rxjs/operators';
import takeLatest from 'util/observable/take-latest';
import { user$ } from './user';

// matchesClientUUID :: [BehaviorSubject] => Boolean
const matchesClientUUID = (uuid) => propEq('uuid', uuid);

const clients$ = new BehaviorSubject([]);

// Default options to use when creating a client
const defaultClientOptions = {
  uuid: undefined,
  username: undefined,
  room: undefined,
  stream: undefined,
  volume: {}, // Obsverable
  talking: false,
  muted: false,
  deafened: false,
  speechNode: undefined,
  userSpecificGainNode: undefined,
  update: {}, // Observable
};

/**
 * Creates a new client object that is then wrapped in a {@link BehaviorSubject}.
 * If an option is not provided, it will default to the one given in {@link defaultClientOptions}.
 * @param {object} options Options to use generate client with
 * @returns
 */
function createClient(options = {}) {
  const client = mergeRight(defaultClientOptions, options);
  client.volume = new BehaviorSubject(options.volume);
  client.update = new BehaviorSubject({});
  return client;
}

function updateClient(uuid, options) {
  clients$.pipe(take(1)).subscribe((clients) => {
    const [match, notMatch] = partition(matchesClientUUID(uuid), clients);
    const matchedClients = match.map(mergeLeft(options));
    matchedClients.forEach((client) => {
      console.info('Update client:', client.uuid, client);
      client.update.next(client);
    });
    const newClients = concat(notMatch, matchedClients);
    clients$.next(newClients);
  });
}

/**
 * Retrieves a user by UUID
 * @param {string} uuid User's id
 */
async function findClient(uuid) {
  const clients = await takeLatest(clients$);
  return clients.find(matchesClientUUID(uuid));
}

/**
 * Adds the client provided to the client list.
 * The client provided must have been generated using {@link createClient}.
 * @param {object} client Client to add
 */
async function addClient(client = {}) {
  const clients = await takeLatest(clients$);
  const found = clients.find((current) => current.uuid === client.uuid);
  let newClient;
  let newClients;

  if (found) {
    newClient = mergeLeft(client, found);
    const filteredClients = clients.filter(
      (current) => current.uuid !== client.uuid
    );
    newClients = [...filteredClients, newClient];
  } else if (!found) {
    newClient = createClient(client);
    newClients = [...clients, newClient];
  }

  clients$.next(newClients);
  return newClient;
}

/**
 * Removes any client from the client list who's uuid matches
 * the one provided
 * @param {string} uuid Id of the client to remove
 */
function removeClient(uuid) {
  clients$.pipe(take(1)).subscribe((clients) => {
    const newClients = clients.filter(compose(not, matchesClientUUID(uuid)));

    // Stop stream tracks
    const removed = clients.find(matchesClientUUID(uuid));
    if (removed) {
      removed.stream.getTracks().forEach((track) => track.stop());
    }

    clients$.next(newClients);
  });
}

/**
 * Removes all clients from the client list except the active client
 */
function clearPeerClients() {
  const activeUUID$ = user$.pipe(take(1), pluck('uuid'));
  const currentClients$ = clients$.pipe(take(1));
  forkJoin([activeUUID$, currentClients$]).subscribe(
    ([activeUUID, clients]) => {
      const newClients = clients.filter(matchesClientUUID(activeUUID));
      clients$.next(newClients);
    }
  );
}

/**
 * Retrieves the client currently active in this session
 * @returns Active client
 */
function getActiveClient() {
  const currentClients$ = clients$.pipe(take(1));
  const currentUser$ = user$.pipe(take(1));
  return forkJoin([currentClients$, currentUser$]).pipe(
    map(([clients, user]) => clients.find(matchesClientUUID(user.uuid))),
    take(1)
  );
}

export {
  clients$,
  createClient,
  addClient,
  updateClient,
  removeClient,
  clearPeerClients,
  getActiveClient,
  findClient,
};
