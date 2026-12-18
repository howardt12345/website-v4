import type * as am5 from '@amcharts/amcharts5';

type Rgb = [number, number, number];
type ChannelInverse = Int16Array;

interface GhostLayer {
  getImageData: (...args: unknown[]) => ImageData;
}

interface HitTestRenderer {
  _ghostLayer?: GhostLayer;
  _colorMap?: Record<string, unknown>;
}

const CHANNEL_LEVELS = 256;
const UNMEASURED = -1;
const READBACK_NOISE_TOLERANCE = 3;
const BACKGROUND: Rgb = [0, 0, 0];

const hitColorKey = ([r, g, b]: Rgb): string => `rgba(${r}, ${g}, ${b}, 1)`;

const parseHitColorKey = (key: string): Rgb => {
  const [r = 0, g = 0, b = 0] = key.slice(key.indexOf('(') + 1).split(',').map(Number);
  return [r, g, b];
};

const channelDistance = (a: Rgb, b: Rgb): number =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

const readGrayRamp = (): Uint8ClampedArray | undefined => {
  const canvas = document.createElement('canvas');
  canvas.width = CHANNEL_LEVELS;
  canvas.height = 1;
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!context) return undefined;
  for (let level = 0; level < CHANNEL_LEVELS; level++) {
    context.fillStyle = `rgb(${level}, ${level}, ${level})`;
    context.fillRect(level, 0, 1, 1);
  }
  return context.getImageData(0, 0, CHANNEL_LEVELS, 1).data;
};

const measureChannelInverses = (): ChannelInverse[] | undefined => {
  const ramp = readGrayRamp();
  if (!ramp) return undefined;
  const inverses = [0, 1, 2].map(() => new Int16Array(CHANNEL_LEVELS).fill(UNMEASURED));
  let isIdentity = true;
  for (let level = 0; level < CHANNEL_LEVELS; level++) {
    inverses.forEach((inverse, channel) => {
      const readValue = ramp[level * 4 + channel] ?? level;
      inverse[readValue] = level;
      if (readValue !== level) isIdentity = false;
    });
  }
  return isIdentity ? undefined : inverses;
};

const undoChannelTransform = (data: Uint8ClampedArray, inverses: ChannelInverse[]): void => {
  inverses.forEach((inverse, channel) => {
    const drawnValue = inverse[data[channel] ?? 0] ?? UNMEASURED;
    if (drawnValue !== UNMEASURED) data[channel] = drawnValue;
  });
};

const nearestHitColor = (pixel: Rgb, colorMap: Record<string, unknown>): Rgb | undefined => {
  const candidates = [BACKGROUND, ...Object.keys(colorMap).map(parseHitColorKey)];
  let nearest: Rgb | undefined;
  let nearestDistance = READBACK_NOISE_TOLERANCE + 1;
  for (const candidate of candidates) {
    const distance = channelDistance(pixel, candidate);
    if (distance < nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }
  return nearest;
};

const snapToHitColor = (data: Uint8ClampedArray, colorMap: Record<string, unknown>): void => {
  const pixel: Rgb = [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0];
  if (channelDistance(pixel, BACKGROUND) === 0 || hitColorKey(pixel) in colorMap) return;
  const nearest = nearestHitColor(pixel, colorMap);
  if (nearest) data.set(nearest);
};

// Some browsers alter canvas readback (fixed per-channel offsets, Brave-style per-pixel noise), and amCharts 5 hit-tests by exact ghost-canvas colour.
export const correctCanvasReadback = (root: am5.Root): void => {
  const renderer = (root as unknown as { _renderer?: HitTestRenderer })._renderer;
  const ghostLayer = renderer?._ghostLayer;
  const colorMap = renderer?._colorMap;
  if (!ghostLayer || !colorMap) return;

  const channelInverses = measureChannelInverses();
  const readPixel = ghostLayer.getImageData.bind(ghostLayer);
  ghostLayer.getImageData = (...args) => {
    const imageData = readPixel(...args);
    if (channelInverses) undoChannelTransform(imageData.data, channelInverses);
    snapToHitColor(imageData.data, colorMap);
    return imageData;
  };
};
