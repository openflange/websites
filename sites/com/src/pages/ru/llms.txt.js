// /ru/llms.txt — the Russian guide. It points at the same /index.json, /index.ndjson and English specification Markdown.
import { llmsText } from '../../lib/llms.mjs';
export const GET = () => llmsText('ru');
