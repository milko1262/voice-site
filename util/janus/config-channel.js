import { isNil } from 'ramda';
import Janus from './janus';

export default function createConfigChannel() {
  let videoRoom;

  function initialize(roomHandle) {
    videoRoom = roomHandle;
  }

  function sendDataMessage(obj) {
    videoRoom.data({
      text: JSON.stringify(obj),
      success: () => Janus.log('Sent config message:', obj),
      error: () => Janus.log('Failed to send config message:', obj),
    });
  }

  function isOpen() {
    return !isNil(videoRoom) && !videoRoom.detached;
  }

  return { initialize, isOpen, sendDataMessage };
}
