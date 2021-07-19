import { isNil } from 'ramda';
import Janus from './janus';

export default function createConfigChannel() {
  let videoRoom;

  function initialize(roomHandle) {
    videoRoom = roomHandle;
  }

  function sendDataMessage(message) {
    videoRoom.data({
      label: 'sendDataChannel',
      data: message,
      success: () => Janus.log('Sent config message:', message),
      error: () => Janus.log('Failed to send config message:', message),
    });
  }

  function isOpen() {
    return !isNil(videoRoom) && !videoRoom.detached;
  }

  return { initialize, isOpen, sendDataMessage };
}
