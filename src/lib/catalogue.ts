export const METHODS = [
  'Computer Vision',
  'Object Detection',
  'NLP',
  'Predictive Analytics',
  'Behavioral Analytics',
  'Human Recognition',
  'Deep Learning',
] as const;
export type Method = (typeof METHODS)[number];

/** What the pins do while a model of this kind is selected. */
export const METHOD_NOTES: Record<Method, string> = {
  'Computer Vision': 'The pins are scanning the object line by line, the way a vision model reads an image.',
  'Object Detection': 'The raised frame is a bounding box: the model finds a thing and marks where it is.',
  NLP: 'Each ridge is a line of language, rising and falling like speech or text being read.',
  'Predictive Analytics': 'The ridge is the past. Where it widens, the model is estimating what comes next.',
  'Behavioral Analytics': 'Every bump is a person moving through the frame. The tall one is behaving differently.',
  'Human Recognition': 'The raised points are facial landmarks, the measurements a recognition model works from.',
  'Deep Learning': 'Columns of nodes pass a signal from left to right, one layer at a time.',
};

export const SHAPES = [
  'phone', 'temple', 'people', 'briefcase', 'newspaper',
  'heartbeat', 'plane', 'car', 'coins', 'bag',
] as const;
export type Shape = (typeof SHAPES)[number];

export interface Palette { deep: string; mid: string; tip: string; rim: string }

export const HERO_PALETTE: Palette = { deep: '#5a0c0a', mid: '#e23a22', tip: '#ffe2d2', rim: '#ffc06a' };
