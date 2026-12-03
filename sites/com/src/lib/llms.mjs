// /llms.txt (English, at the root) and /ru/llms.txt (Russian guide). Both point at the same machine files:
// /index.json, /index.ndjson and the English specification Markdown. Pipe metadata is shown as published.
import { loadRegistry } from './registry.mjs';

const BASE = 'https://openflange.com';
const TEXT = {
  en: {
    title: '# OpenFlange registry',
    intro: '> openflange.com is the public directory of OpenFlange pipes: reusable data-processing steps that each declare their inputs, outputs, licence and where their code lives. The directory is generated from a Git repository. It is a set of static files: there is no search API and no account system.',
    empty: 'This build contains no registry data, so no pipes and no index files are published.',
    sample: 'WARNING: this build uses synthetic sample data. The pipes listed do not exist.',
    readIndex: '## Read the index',
    indexJson: 'the whole registry as one JSON document: `{spec, generatedAt, commit, pipes: [entry, …]}`.',
    indexNd: 'the same entries, one JSON object per line.',
    spec: '- [Registry format specification](https://openflange.org/registry/v0.1.md): the normative definition of an entry.',
    schema: '- [Registry index JSON Schema](https://openflange.org/schemas/registry-index-v0.1.schema.json)',
    shape: 'Entry shape: `id` ("publisher/name"), `publisher`, `name`, `title`, `description`, `license` (SPDX, chosen by the publisher), `keywords`, `languages`, `runtimes`, `mediaTypes`, `distribution` (`type`: git | npm | http | pypi | cran | oci, plus `url`/`package`/`path`), `deprecated` (false or `{reason, replacedBy}`), `latest` (a version string), and `versions` (each with `version`, an immutable `manifest` URL, `revision`, `integrity` as sha256, `publishedAt`). An entry that carries `x-openflange-unpublished` is not yet published: its revision and integrity are placeholders.',
    cors: 'Both index files are served with `Access-Control-Allow-Origin: *`. To reference a pipe in a pipeline write `pipe: <publisher>/<name>@<range>`.',
    pages: '## Pages',
    directory: 'Directory', directoryDesc: 'every pipe, with client-side search and filters by language, runtime, licence, distribution and media type.',
    etl: 'Building blocks for your ETL', etlDesc: 'the same directory sorted into extract, transform and load: registry pipes plus the standard pipes that ship with every runner, with the gaps stated. Not a scheduler, not a warehouse, not a catalogue of hundreds of connectors.',
    faq: 'Questions about the registry', faqDesc: 'direct answers: what OpenFlange and this directory are, whether the registry is required (no), how to add a pipe, standard pipes, the registry as data, private registries (planned), metadata licence (CC0-1.0), use by AI agents.',
    data: 'The registry is a database', dataDesc: 'the registry is plain YAML files in Git (an inGitDB database); read the files, fetch index.json, or query with the inGitDB CLI. Access through OpenVaultDB is prepared and not yet live.',
    add: 'Add a pipe', addDesc: 'one YAML record in a GitHub pull request (`pipes/$records/<publisher>~2F<name>.yaml`).',
    private: 'Private registries', privateDesc: 'hosted private registries are planned and do not exist; the format works from your own Git repository today.',
    other: 'Russian version of this guide', otherHref: `${BASE}/ru/llms.txt`,
    pipes: '## Pipes', latest: 'Latest', deprecated: 'Deprecated.', unpublished: 'Not yet published.',
    optional: '## Optional',
    specs: '- [OpenFlange specifications](https://openflange.org/llms.txt)',
    dev: '- [Developer documentation](https://openflange.dev/llms.txt)',
  },
  ru: {
    title: '# Реестр OpenFlange',
    intro: '> openflange.com — публичный каталог пайпов OpenFlange. Пайп — переиспользуемый шаг обработки данных, у которого объявлены входы, выходы, лицензия и место, где лежит код. Каталог генерируется из Git-репозитория и состоит из статических файлов: нет ни поискового API, ни учётных записей. Машиночитаемые файлы и спецификации существуют в одном экземпляре, на английском языке; метаданные пайпов показаны так, как их опубликовал автор.',
    empty: 'В этой сборке нет данных реестра, поэтому ни пайпы, ни индексные файлы не опубликованы.',
    sample: 'ВНИМАНИЕ: эта сборка использует синтетические тестовые данные. Перечисленных пайпов не существует.',
    readIndex: '## Как прочитать индекс',
    indexJson: 'весь реестр одним JSON-документом: `{spec, generatedAt, commit, pipes: [entry, …]}`.',
    indexNd: 'те же записи, по одному JSON-объекту в строке.',
    spec: '- [Спецификация формата реестра](https://openflange.org/registry/v0.1.md): нормативное определение записи (на английском).',
    schema: '- [JSON Schema индекса реестра](https://openflange.org/schemas/registry-index-v0.1.schema.json)',
    shape: 'Поля записи: `id` ("publisher/name"), `publisher`, `name`, `title`, `description`, `license` (SPDX, выбирает издатель), `keywords`, `languages`, `runtimes`, `mediaTypes`, `distribution` (`type`: git | npm | http | pypi | cran | oci, а также `url`/`package`/`path`), `deprecated` (false или `{reason, replacedBy}`), `latest` (строка с версией) и `versions` (у каждой — `version`, неизменяемый адрес `manifest`, `revision`, `integrity` в виде sha256, `publishedAt`). Запись с полем `x-openflange-unpublished` ещё не опубликована: её ревизия и контрольная сумма — заглушки.',
    cors: 'Оба индексных файла отдаются с заголовком `Access-Control-Allow-Origin: *`. Чтобы сослаться на пайп в пайплайне, напишите `pipe: <publisher>/<name>@<range>`.',
    pages: '## Страницы',
    directory: 'Каталог', directoryDesc: 'все пайпы, с поиском в браузере и фильтрами по языку, среде выполнения, лицензии, способу распространения и типу данных.',
    etl: 'Строительные блоки для вашего ETL', etlDesc: 'тот же каталог, разложенный на извлечение, преобразование и загрузку: пайпы реестра и стандартные пайпы, которые поставляются с каждым раннером; пробелы названы прямо. Это не планировщик, не хранилище данных и не каталог из сотен коннекторов.',
    faq: 'Вопросы о реестре', faqDesc: 'прямые ответы: что такое OpenFlange и этот каталог, обязателен ли реестр (нет), как добавить пайп, стандартные пайпы, реестр как данные, приватные реестры (запланированы), лицензия метаданных (CC0-1.0), использование ИИ-агентами.',
    data: 'Реестр — это база данных', dataDesc: 'реестр — обычные YAML-файлы в Git (база данных inGitDB); читайте файлы, получайте index.json или делайте запросы через inGitDB CLI. Доступ через OpenVaultDB подготовлен, но ещё не запущен.',
    add: 'Добавить пайп', addDesc: 'одна YAML-запись в pull request на GitHub (`pipes/$records/<publisher>~2F<name>.yaml`).',
    private: 'Приватные реестры', privateDesc: 'размещаемые приватные реестры запланированы и пока не существуют; формат уже работает из вашего собственного Git-репозитория.',
    other: 'Английская версия этого руководства', otherHref: `${BASE}/llms.txt`,
    pipes: '## Пайпы', latest: 'Последняя версия:', deprecated: 'Устарел.', unpublished: 'Ещё не опубликован.',
    optional: '## Дополнительно',
    specs: '- [Спецификации OpenFlange](https://openflange.org/llms.txt)',
    dev: '- [Документация для разработчиков](https://openflange.dev/llms.txt)',
  },
};

export function llmsText(locale) {
  const s = TEXT[locale];
  const pre = locale === 'en' ? '' : `/${locale}`;
  const r = loadRegistry();
  const L = [s.title, '', s.intro, ''];
  if (r.state === 'empty') L.push(s.empty, '');
  if (r.sample) L.push(s.sample, '');
  L.push(s.readIndex, '');
  if (r.state !== 'empty') {
    L.push(`- [index.json](${BASE}/index.json): ${s.indexJson}`);
    L.push(`- [index.ndjson](${BASE}/index.ndjson): ${s.indexNd}`);
  }
  L.push(s.spec, s.schema, '', s.shape, '', s.cors, '', s.pages, '');
  L.push(`- [${s.directory}](${BASE}${pre}/): ${s.directoryDesc}`);
  L.push(`- [${s.etl}](${BASE}${pre}/etl/): ${s.etlDesc}`);
  L.push(`- [${s.data}](${BASE}${pre}/registry-data/): ${s.dataDesc}`);
  L.push(`- [${s.add}](${BASE}${pre}/contribute/): ${s.addDesc}`);
  L.push(`- [${s.private}](${BASE}${pre}/private-registries/): ${s.privateDesc}`);
  L.push(`- [${s.faq}](${BASE}${pre}/faq/): ${s.faqDesc}`);
  if (r.pipes.length) {
    L.push('', s.pipes, '');
    for (const p of r.pipes) L.push(`- [${p.id}](${BASE}${pre}${p.href}): ${p.description || p.title}${p.latestVersion ? ` ${s.latest} ${p.latestVersion}.` : ''}${p.deprecated ? ` ${s.deprecated}` : ''}${p.unpublished ? ` ${s.unpublished}` : ''}`);
  }
  L.push('', s.optional, '', s.specs, s.dev, `- [${s.other}](${s.otherHref})`, '');
  return new Response(L.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
