/** Query parameters the main process passes when loading a window. */
const params = new URLSearchParams(window.location.search);

export const isBenchmark = params.get('benchmark') === '1';
export const outputId = params.get('outputId') ?? 'output';

/** Development build (not packaged): shows developer helpers. */
export const isDev = params.get('dev') === '1';
