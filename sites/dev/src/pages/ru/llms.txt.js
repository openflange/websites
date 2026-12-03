// /ru/llms.txt — the Russian index: Russian pages of openflange.dev plus the English specification Markdown on openflange.org.
import { llmsTxt } from '../../lib/llms.mjs';
export const GET = () => llmsTxt('ru');
