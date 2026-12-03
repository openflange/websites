import availability from '../data/availability.json';
import { statusOf, labelOf, groupTools } from '@openflange/ui/lib/availability.mjs';
export { availability };
export const tool = (key) => statusOf(availability, 'tools', key);
export const example = (key) => statusOf(availability, 'examples', key);
/** `ui` is the shared UI translator (useUi(Astro).t): tool names and notes live in the shared dictionary. */
export const toolNote = (key, ui) => ui(`tools.${key}.note`);
export const strip = (keys, ui) => groupTools(availability, keys, ui);
export const toolLabel = (key) => labelOf(availability, 'tools', key);
export const exampleLabel = (key) => labelOf(availability, 'examples', key);
