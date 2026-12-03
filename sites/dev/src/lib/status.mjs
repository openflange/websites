import availability from '../data/availability.json';
import { statusOf, labelOf, groupTools } from '@openflange/ui/lib/availability.mjs';
export { availability };
export const tool = (key) => statusOf(availability, 'tools', key);
export const example = (key) => statusOf(availability, 'examples', key);
export const toolInfo = (key) => availability.tools[key];
export const strip = (keys) => groupTools(availability, keys);
export const toolLabel = (key) => labelOf(availability, 'tools', key);
export const exampleLabel = (key) => labelOf(availability, 'examples', key);
