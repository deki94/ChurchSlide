// `core` targets both Node.js and browsers, so it includes neither the DOM nor the Node typings.
// Declare only the cross-platform globals it is allowed to use.
declare const crypto: {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
};
