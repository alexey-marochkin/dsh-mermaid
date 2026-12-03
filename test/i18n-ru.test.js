import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { normalizeLocale, resolveLocale, translate } from '../src/i18n.js';
import { normalizeLocale as normalizeInstallerLocale, resolveLocale as resolveInstallerLocale, translate as translateInstaller } from '../bin/locale.mjs';

// Читает словарь для проверки полноты переводов без расширения публичного API.
async function dictionaries(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const expression = source.match(/^const MESSAGES = ([\s\S]*?);\r?\n\r?\nfunction normalizeLocale/)[1];
  return Function(`return (${expression});`)();
}

test('русская локаль определяется с учётом регистра и региона', () => {
  for (const locale of ['ru', 'ru-RU', 'ru-BY', ' RU-ru ', 'ru_RU']) {
    assert.equal(normalizeLocale(locale), 'ru');
    assert.equal(normalizeInstallerLocale(locale), 'ru');
  }
  assert.equal(normalizeLocale('russian'), 'en');
  assert.equal(resolveLocale('ru-RU', ['en-US']), 'ru');
  assert.equal(resolveLocale('', ['ru-RU', 'en-US']), 'ru');
  assert.equal(resolveLocale('en-US', ['ru-RU']), 'en');
});

test('установщик учитывает русские системные локали и приоритет переменных', () => {
  for (const locale of ['ru_RU.UTF-8', 'ru_RU@variant', 'ru_RU:en_US']) {
    assert.equal(normalizeInstallerLocale(locale), 'ru');
  }
  assert.equal(resolveInstallerLocale({ DSH_MERMAID_LANG: 'ru', DSH_LANG: 'en' }, 'en'), 'ru');
  assert.equal(resolveInstallerLocale({ DSH_LANG: 'ru_RU.UTF-8', LANG: 'en_US' }, 'en'), 'ru');
  assert.equal(resolveInstallerLocale({ LC_ALL: 'C.UTF-8', LANG: 'POSIX' }, 'ru-RU'), 'ru');
  assert.equal(resolveInstallerLocale({ LANG: 'ru_RU.UTF-8' }, 'en-US'), 'ru');
  assert.equal(resolveInstallerLocale({ DSH_MERMAID_LANG: 'en', LANG: 'ru_RU.UTF-8' }, 'ru'), 'en');
});

test('русские словари полны и сохраняют параметры английских строк', async () => {
  for (const path of ['../src/i18n.js', '../bin/locale.mjs']) {
    const messages = await dictionaries(path);
    assert.deepEqual(Object.keys(messages.ru).sort(), Object.keys(messages.en).sort());
    for (const [key, english] of Object.entries(messages.en)) {
      assert.deepEqual(messages.ru[key].match(/\{\w+\}/g) || [], english.match(/\{\w+\}/g) || [], key);
      assert.ok(messages.ru[key].trim(), key);
    }
  }
  assert.equal(translate('ru', 'diagramTitle', { type: 'flowchart' }), 'Диаграмма Mermaid: flowchart');
  assert.equal(translate('ru', 'renderFailedLine', { line: 12, reason: 'Ошибка' }), 'Синтаксическая ошибка Mermaid возле строки 12. Ошибка');
  assert.equal(translate('ru', 'unknownKey'), 'unknownKey');
  assert.equal(translateInstaller('ru', 'missingValue', { option: '--profile' }), 'Для --profile требуется значение');
});

test('справка и ошибки CLI выводятся по-русски', () => {
  const env = { ...process.env, DSH_MERMAID_LANG: 'ru_RU.UTF-8' };
  const help = spawnSync(process.execPath, ['bin/dsh-mermaid.mjs', '--help'], { encoding: 'utf8', env });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /Использование:/);
  const error = spawnSync(process.execPath, ['bin/dsh-mermaid.mjs', 'install', '--profile'], { encoding: 'utf8', env });
  assert.equal(error.status, 1, error.stderr);
  assert.match(error.stderr, /Для --profile требуется значение/);
});

test('метаданные плагина доступны на трёх языках', async () => {
  for (const language of ['en', 'zh', 'ru']) {
    const { meta } = JSON.parse(await readFile(new URL(`../locale/${language}.json`, import.meta.url), 'utf8'));
    assert.ok(meta.title.trim());
    assert.ok(meta.description.trim());
  }
});
