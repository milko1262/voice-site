import { compose, concat, mergeLeft, not, partition } from 'ramda';
import { BehaviorSubject } from 'rxjs';
import { take } from 'rxjs/operators';
import { appendIfNotPresent } from 'util/array';

const nodes$ = new BehaviorSubject([]);

function addNode(node) {
  nodes$.pipe(take(1)).subscribe((nodes) => {
    const newNodes = appendIfNotPresent(node, nodes);
    nodes$.next(newNodes);
  });
}

function removeNode(uuid) {
  nodes$.pipe(take(1)).subscribe((nodes) => {
    const newNodes = nodes.filter(
      compose(not, (current) => current.uuid === uuid)
    );
    nodes$.next(newNodes);
  });
}

function updateNode(uuid, options) {
  nodes$.pipe(take(1)).subscribe((nodes) => {
    const [match, notMatch] = partition(
      (current) => current.uuid === uuid,
      nodes
    );
    const newNodes = concat(notMatch, match.map(mergeLeft(options)));
    nodes$.next(newNodes);
  });
}

export { nodes$, addNode, removeNode, updateNode };
