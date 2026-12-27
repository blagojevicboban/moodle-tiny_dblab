// This file is part of Moodle - http://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

/**
 * Node unit tests for the insert dialog of tiny_dblab: reading and writing the embed configuration.
 *
 * @copyright  2026 Boban Blagojević
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ui = await import(pathToFileURL(path.join(repoRoot, 'amd/src/ui-lazy.js')).href);
const {readEmbedConfig, escapeHtml, buildEmbedHtml, readFormConfig, syncEngineVisibility, fillDatasets, buildPresetGroups,
    ENGINES} = ui;
const {PRESETS} = await import('filter_dblab/presets-lazy');
const {NOSQL_MODELS, listNosqlDatasets} = await import('filter_dblab/nosql_datasets-lazy');

/**
 * A form: fields by data-field name, each {value, checked}; sections for syncEngineVisibility.
 *
 * @param {Object} fields Fields by name
 * @param {Array} sections Sections {section, hidden}
 * @returns {Object}
 */
const form = (fields, sections = []) => ({
    querySelector: (sel) => fields[sel.match(/data-field="(\w+)"/)[1]] ?? null,
    querySelectorAll: (sel) => sections.filter((s) => '[data-section="' + s.section + '"]' === sel),
});

/**
 * An embed element as TinyMCE gives it.
 *
 * @param {string} json Configuration
 * @param {boolean} fallback True: only the hidden pre.dblab-config has it
 * @returns {Object}
 */
const embed = (json, fallback = false) => ({
    getAttribute: () => (fallback ? null : json),
    querySelector: () => (fallback ? {textContent: json} : null),
});

/**
 * The data-dblab attribute of the markup, unescaped.
 *
 * @param {string} html Markup from buildEmbedHtml
 * @returns {Object}
 */
const configOf = (html) => JSON.parse(html.match(/data-dblab="([^"]*)"/)[1]
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'));

test('escapeHtml escapes the four characters and tolerates empty input', () => {
    assert.equal(escapeHtml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(5), '5');
});

test('readEmbedConfig: a new block gets the defaults', () => {
    const cfg = readEmbedConfig(null);
    assert.equal(cfg.schema, 'dblab-v1');
    assert.equal(cfg.engine, 'sqlite');
    assert.equal(cfg.dataset, 'school');
    assert.equal(readEmbedConfig(null, 'sr').dataset, 'skola');
    assert.equal(cfg.mode, 'sandbox');
    assert.equal(cfg.ui.maxRows, 500);
    assert.equal(cfg.ui.allowPlan, true);
});

test('readEmbedConfig: bad JSON and unknown engines fall back to SQLite', () => {
    assert.equal(readEmbedConfig(embed('{not json')).engine, 'sqlite');
    assert.equal(readEmbedConfig(embed('{"engine": "oracle"}')).engine, 'sqlite');
});

test('readEmbedConfig: the pre.dblab-config fallback is used when the attribute is missing', () => {
    const cfg = readEmbedConfig(embed('{"engine": "mysql", "sql": "SELECT 1"}', true));
    assert.equal(cfg.engine, 'mysql');
    assert.equal(cfg.starterSql, 'SELECT 1');
});

test('readEmbedConfig: older key names (sql, setupSql, maxRows) are understood', () => {
    const cfg = readEmbedConfig(embed(
        '{"engine": "mysql", "sql": "SELECT 2", "setupSql": "CREATE TABLE t (a INT);", "maxRows": 40}'));
    assert.equal(cfg.starterSql, 'SELECT 2');
    assert.equal(cfg.customSchemaSql, 'CREATE TABLE t (a INT);');
    assert.equal(cfg.ui.maxRows, 40);
});

test('readEmbedConfig: the NoSQL block (engine nosql + model) opens as the engine of its model', () => {
    for (const model of NOSQL_MODELS) {
        const cfg = readEmbedConfig(embed(JSON.stringify({engine: 'nosql', model, dataset: 'x'})));
        assert.equal(cfg.engine, model);
        assert.equal(cfg.model, model);
    }
    // An unknown model is not an engine of the dialog.
    assert.equal(readEmbedConfig(embed('{"engine": "nosql", "model": "column"}')).engine, 'sqlite');
});

test('readEmbedConfig: partial ui settings keep the other defaults', () => {
    const cfg = readEmbedConfig(embed('{"ui": {"allowPlan": false}}'));
    assert.equal(cfg.ui.allowPlan, false);
    assert.equal(cfg.ui.allowStepper, true);
    assert.equal(cfg.ui.maxRows, 500);
});

test('readFormConfig: SQLite block with a language and ui switches', () => {
    const cfg = readFormConfig(form({
        engine: {value: 'sqlite'}, dataset: {value: 'bolnica'}, customSchemaSql: {value: '  CREATE TABLE a (x INT);  '},
        starterSql: {value: 'SELECT 1'}, mode: {value: 'readonly'}, language: {value: 'ra'},
        showSchemaTree: {checked: true}, allowPlan: {checked: false}, maxRows: {value: '100'},
    }), null);
    assert.equal(cfg.dataset, 'bolnica');
    assert.equal(cfg.customSchemaSql, 'CREATE TABLE a (x INT);');
    assert.equal(cfg.mode, 'readonly');
    assert.equal(cfg.language, 'ra');
    assert.equal(cfg.ui.showSchemaTree, true);
    assert.equal(cfg.ui.allowPlan, false);
    assert.equal(cfg.ui.allowBackup, false);
    assert.equal(cfg.ui.maxRows, 100);
});

test('readFormConfig: empty SQLite fields get the defaults', () => {
    const cfg = readFormConfig(form({engine: {value: 'sqlite'}}), null);
    assert.equal(cfg.dataset, 'school');
    assert.equal(cfg.mode, 'sandbox');
    assert.equal(cfg.language, 'sql');
});

test('readFormConfig: maxRows is kept between 10 and 5000', () => {
    const rows = (v) => readFormConfig(form({engine: {value: 'sqlite'}, maxRows: {value: v}}), null).ui.maxRows;
    assert.equal(rows('5'), 10);
    assert.equal(rows('99999'), 5000);
    assert.equal(rows('abc'), 500);
    assert.equal(rows(''), 500);
    assert.equal(rows('250'), 250);
});

test('readFormConfig: MariaDB block uses sql and setupSql, no dataset', () => {
    const cfg = readFormConfig(form({
        engine: {value: 'mysql'}, starterSql: {value: 'SELECT NOW()'}, customSchemaSql: {value: ' SET @a = 1; '},
        maxRows: {value: '30'},
    }), null);
    assert.deepEqual(cfg, {schema: 'dblab-v1', engine: 'mysql', sql: 'SELECT NOW()', setupSql: 'SET @a = 1;', maxRows: 30});
});

test('readFormConfig: ER block keeps the model of a preset and the mode', () => {
    const model = {entities: [{name: 'A'}]};
    assert.deepEqual(readFormConfig(form({engine: {value: 'er'}, mode: {value: 'readonly'}}), model),
        {schema: 'dblab-v1', engine: 'er', mode: 'readonly', model});
    assert.deepEqual(readFormConfig(form({engine: {value: 'er'}, mode: {value: 'er-only'}}), null),
        {schema: 'dblab-v1', engine: 'er', mode: 'sandbox'});
});

test('readFormConfig: every NoSQL model is written as engine nosql with its model', () => {
    for (const model of NOSQL_MODELS) {
        const cfg = readFormConfig(form({
            engine: {value: model}, dataset: {value: 'd'}, starterSql: {value: 'q'}, customSchemaSql: {value: ''},
            mode: {value: 'readonly'}, maxRows: {value: '20'},
        }), null);
        assert.equal(cfg.engine, 'nosql');
        assert.equal(cfg.model, model);
        assert.equal(cfg.dataset, 'd');
        assert.equal(cfg.mode, 'readonly');
        assert.deepEqual(cfg.ui, {maxRows: 20});
    }
});

test('readFormConfig: an unknown engine value is read as SQLite', () => {
    assert.equal(readFormConfig(form({engine: {value: 'oracle'}}), null).language, 'sql');
});

test('buildEmbedHtml: the configuration survives the round trip through the markup', () => {
    for (const engine of ['sqlite', 'mysql', 'er', ...NOSQL_MODELS]) {
        const cfg = readFormConfig(form({
            engine: {value: engine}, dataset: {value: 'skola'}, starterSql: {value: 'a "quoted" <b>&</b>'},
            customSchemaSql: {value: ''}, maxRows: {value: '60'},
        }), null);
        const html = buildEmbedHtml(cfg, 'Label');
        assert.deepEqual(configOf(html), cfg, engine);
        const back = readEmbedConfig(embed(JSON.stringify(configOf(html))));
        assert.equal(back.engine, engine, engine);
    }
});

test('buildEmbedHtml: text from the form never becomes markup', () => {
    const html = buildEmbedHtml({engine: 'sqlite', starterSql: '</code><script>alert(1)</script>'}, '<i>x</i>');
    assert.equal(html.includes('<script>'), false);
    assert.equal(html.includes('<i>'), false);
    assert.ok(html.startsWith('<div class="dblab-embed" data-dblab="'));
    assert.ok(html.includes('<pre class="dblab-config" style="display:none">'));
});

test('buildEmbedHtml: the visible code is two lines at most, 120 characters', () => {
    const html = buildEmbedHtml({engine: 'sqlite', starterSql: 'line1\nline2\nline3'}, 'L');
    assert.ok(html.includes('<code>line1 line2</code>'));
    const long = buildEmbedHtml({engine: 'sqlite', starterSql: 'x'.repeat(300)}, 'L');
    assert.ok(long.includes('<code>' + 'x'.repeat(120) + '</code>'));
    assert.ok(buildEmbedHtml({engine: 'er'}, 'L').includes('<code>er-v1</code>'));
    assert.ok(buildEmbedHtml({engine: 'nosql', model: 'graph', starterSql: ''}, 'L').includes('<code>graph</code>'));
    assert.ok(buildEmbedHtml({engine: 'sqlite', starterSql: ''}, 'L').includes('<code>SQL</code>'));
});

test('syncEngineVisibility shows each section only for the engines that use it', () => {
    const sections = ['sqlite-only', 'dataset-only', 'sql-only', 'mode-only'].map((section) => ({section, hidden: false}));
    const hidden = (engine) => {
        syncEngineVisibility(form({}, sections), engine);
        return Object.fromEntries(sections.map((s) => [s.section, s.hidden]));
    };
    assert.deepEqual(hidden('sqlite'), {'sqlite-only': false, 'dataset-only': false, 'sql-only': false, 'mode-only': false});
    assert.deepEqual(hidden('mysql'), {'sqlite-only': true, 'dataset-only': true, 'sql-only': false, 'mode-only': true});
    assert.deepEqual(hidden('er'), {'sqlite-only': true, 'dataset-only': true, 'sql-only': true, 'mode-only': false});
    for (const model of NOSQL_MODELS) {
        assert.deepEqual(hidden(model), {'sqlite-only': true, 'dataset-only': false, 'sql-only': false, 'mode-only': false});
    }
});

test('fillDatasets: the datasets of a NoSQL model or the given SQLite options, with one selected', () => {
    globalThis.document = {createElement: () => ({})};
    const fake = () => ({
        options: [],
        replaceChildren(...o) {
            this.options = o;
        },
    });
    const sqlite = [{id: 'skola', label: 'School'}, {id: 'bolnica', label: 'Hospital'}];
    const a = fake();
    fillDatasets(a, 'sqlite', 'bolnica', {}, sqlite);
    assert.deepEqual(a.options.map((o) => [o.value, o.textContent, o.selected]),
        [['skola', 'School', false], ['bolnica', 'Hospital', true]]);
    for (const model of NOSQL_MODELS) {
        const list = listNosqlDatasets(model);
        const names = Object.fromEntries(list.map((d) => [d.nameKey, 'N ' + d.nameKey]));
        const b = fake();
        fillDatasets(b, model, list[0].id, names, sqlite);
        assert.deepEqual(b.options.map((o) => o.value), list.map((d) => d.id), model);
        assert.equal(b.options[0].selected, true);
        assert.equal(b.options[0].textContent, 'N ' + list[0].nameKey);
    }
    // A dataset with no localised name shows its id.
    const c = fake();
    fillDatasets(c, NOSQL_MODELS[0], '', {}, sqlite);
    assert.equal(c.options[0].textContent, c.options[0].value);
    delete globalThis.document;
});

test('buildPresetGroups: every preset appears once, groups without presets are dropped', () => {
    const groups = buildPresetGroups({bp2: 'II', bp3: 'III'}, {});
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    assert.equal(ids.length, PRESETS.length / 2);
    assert.ok(ids.every((id) => id.startsWith('en_')));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(groups.every((g) => g.items.length > 0));
    const titled = buildPresetGroups({}, {[PRESETS[0].id]: 'Title'}, 'sr');
    assert.equal(titled.flatMap((g) => g.items).find((i) => i.id === PRESETS[0].id).label, 'Title');
});

test('ENGINES are the three of the dialog plus the NoSQL models', () => {
    assert.deepEqual(ENGINES, ['sqlite', 'mysql', 'er', ...NOSQL_MODELS]);
});

test('the strings the dialog asks for exist in every shipped language', () => {
    const source = fs.readFileSync(path.join(repoRoot, 'amd/src/ui-lazy.js'), 'utf8');
    const keys = [...source.matchAll(/\{key: '(\w+)', component\}/g)].map((m) => m[1]);
    assert.ok(keys.includes('engine_sqlite') && keys.includes('mode_readonly'));
    for (const lang of ['en', 'sr_lt', 'sr_cr']) {
        const file = fs.readFileSync(path.join(repoRoot, 'lang', lang, 'tiny_dblab.php'), 'utf8');
        for (const key of [...keys, 'modaltitle', 'modaledittitle']) {
            assert.ok(file.includes("$string['" + key + "']"), lang + ': ' + key);
        }
    }
});
