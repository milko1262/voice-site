export default class Node {
  constructor(audioContext, size) {
    const scriptNode = audioContext.createScriptProcessor(size || 512, 1, 1);
    scriptNode.clipping = false;
    scriptNode.lastClip = 0;
    scriptNode.volume = 1;
    scriptNode.clipLevel = 0.98;
    scriptNode.averaging = 0.95;
    scriptNode.clipLag = 750;

    this.getNode = () => scriptNode;

    return this;
  }
}
