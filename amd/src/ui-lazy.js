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
 * Modal dialog controller for inserting and editing DBLab embeds inside TinyMCE.
 *
 * @module     tiny_dblab/ui-lazy
 * @copyright  2026 Boban Blagojević
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import ModalSaveCancel from 'core/modal_save_cancel';
import ModalEvents from 'core/modal_events';
import Templates from 'core/templates';
import {getStrings} from 'core/str';
import {DATASETS, DEFAULT_DATASETS, datasetLang, listDatasets} from 'filter_dblab/datasets-lazy';
import {PRESETS, PRESET_GROUPS, getPreset, presetTitleKey, presetsOfLang} from 'filter_dblab/presets-lazy';
import {NOSQL_DATASETS, NOSQL_MODELS, listNosqlDatasets} from 'filter_dblab/nosql_datasets-lazy';
import {NOSQL_PRESETS, getNosqlPreset, nosqlPresetsOf, nosqlPresetTitleKey} from 'filter_dblab/nosql_presets-lazy';
import {component, pluginName} from './common';

const DEFAULT_STARTERS = {en: 'SELECT * FROM students LIMIT 10;', sr: 'SELECT * FROM ucenici LIMIT 10;'};
export const ENGINES = ['sqlite', 'mysql', 'er', ...NOSQL_MODELS];

let modalSeq = 0;

/**
 * Find the enclosing .dblab-embed element at the current TinyMCE selection, if any.
 *
 * @param {Object} editor TinyMCE editor instance
 * @returns {HTMLElement|null}
 */
export const findSelectedEmbed = (editor) => {
    const node = editor.selection?.getNode();
    if (!node || typeof node.closest !== 'function') {
        return null;
    }
    return node.closest('.dblab-embed, [data-dblab]');
};

/**
 * Parse a dblab-v1 configuration object from an existing embed element.
 *
 * @param {HTMLElement|null} el Existing embed node
 * @param {string} [datalang] Language of the sample data of the site, "en" or "sr"
 * @returns {Object} Normalised config
 */
export const readEmbedConfig = (el, datalang = 'en') => {
    const defaults = {
        schema: 'dblab-v1',
        engine: 'sqlite',
        dataset: DEFAULT_DATASETS[datalang],
        customSchemaSql: '',
        starterSql: DEFAULT_STARTERS[datalang],
        mode: 'sandbox',
        language: 'sql',
        model: null,
        ui: {
            showSchemaTree: true, showErDiagram: true, allowStepper: true,
            allowPlan: true, allowSessions: true, allowBackup: true,
            allowAlgebra: true, allowNormalization: true, maxRows: 500,
        },
    };
    if (!el) {
        return defaults;
    }
    const raw = el.getAttribute('data-dblab') || el.querySelector('.dblab-config')?.textContent || '{}';
    try {
        const parsed = JSON.parse(raw);
        let engine = ENGINES.includes(parsed.engine) ? parsed.engine : 'sqlite';
        if (parsed.engine === 'nosql' && NOSQL_MODELS.includes(parsed.model)) {
            engine = parsed.model;
        }
        const starterSql = parsed.starterSql ?? parsed.sql ?? defaults.starterSql;
        const customSchemaSql = parsed.customSchemaSql ?? parsed.setupSql ?? '';
        const maxRows = parsed.ui?.maxRows ?? parsed.maxRows ?? defaults.ui.maxRows;
        return {
            ...defaults,
            ...parsed,
            engine,
            starterSql,
            customSchemaSql,
            ui: {...defaults.ui, ...(parsed.ui || {}), maxRows},
        };
    } catch (e) {
        return defaults;
    }
};

/**
 * Escape HTML special characters for safe embedding inside TinyMCE content.
 *
 * @param {string} str Raw string
 * @returns {string}
 */
export const escapeHtml = (str) => String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Build the HTML markup inserted into TinyMCE (includes both data-dblab and .dblab-config fallback).
 *
 * @param {Object} cfg dblab-v1 configuration object
 * @param {string} summaryLabel Human-readable summary label
 * @returns {string}
 */
export const buildEmbedHtml = (cfg, summaryLabel) => {
    const json = JSON.stringify(cfg);
    const codeText = cfg.engine === 'er'
        ? 'er-v1'
        : ((cfg.starterSql || cfg.sql || '').split('\n').slice(0, 2).join(' ').slice(0, 120) || cfg.model || 'SQL');
    return `<div class="dblab-embed" data-dblab="${escapeHtml(json)}">`
        + `<p><strong>DBLab</strong> (${escapeHtml(summaryLabel)}): `
        + `<code>${escapeHtml(codeText)}</code></p>`
        + `<pre class="dblab-config" style="display:none">${escapeHtml(json)}</pre>`
        + `</div>`;
};

/**
 * Read the edited dblab-v1 configuration back from the modal form.
 *
 * @param {HTMLElement} root Modal body element
 * @param {Object|null} erModel Optional ER model selected via preset or existing embed
 * @returns {Object}
 */
export const readFormConfig = (root, erModel) => {
    const val = (f) => root.querySelector(`[data-field="${f}"]`)?.value || '';
    const chk = (f) => Boolean(root.querySelector(`[data-field="${f}"]`)?.checked);
    const engine = ENGINES.includes(val('engine')) ? val('engine') : 'sqlite';
    const rows = Math.max(10, Math.min(5000, parseInt(val('maxRows'), 10) || 500));

    if (engine === 'er') {
        const cfg = {
            schema: 'dblab-v1',
            engine: 'er',
            mode: val('mode') === 'readonly' ? 'readonly' : 'sandbox',
        };
        if (erModel) {
            cfg.model = erModel;
        }
        return cfg;
    }

    if (NOSQL_MODELS.includes(engine)) {
        return {
            schema: 'dblab-v1',
            engine: 'nosql',
            model: engine,
            dataset: val('dataset'),
            customSchemaSql: val('customSchemaSql').trim(),
            starterSql: val('starterSql'),
            mode: val('mode') === 'readonly' ? 'readonly' : 'sandbox',
            ui: {maxRows: rows},
        };
    }

    if (engine === 'mysql') {
        return {
            schema: 'dblab-v1',
            engine: 'mysql',
            sql: val('starterSql'),
            setupSql: val('customSchemaSql').trim(),
            maxRows: rows,
        };
    }

    return {
        schema: 'dblab-v1',
        dataset: val('dataset') || DEFAULT_DATASETS.en,
        customSchemaSql: val('customSchemaSql').trim(),
        starterSql: val('starterSql'),
        mode: val('mode') || 'sandbox',
        language: val('language') || 'sql',
        ui: {
            showSchemaTree: chk('showSchemaTree'),
            showErDiagram: chk('showErDiagram'),
            allowStepper: chk('allowStepper'),
            allowPlan: chk('allowPlan'),
            allowSessions: chk('allowSessions'),
            allowBackup: chk('allowBackup'),
            allowAlgebra: chk('allowAlgebra'),
            allowNormalization: chk('allowNormalization'),
            maxRows: rows,
        },
    };
};

/**
 * Toggle visibility of engine-specific sections inside the modal form.
 *
 * @param {HTMLElement} root Modal body element
 * @param {string} engine Selected engine id
 */
export const syncEngineVisibility = (root, engine) => {
    root.querySelectorAll('[data-section="sqlite-only"]').forEach((el) => {
        el.hidden = engine !== 'sqlite';
    });
    root.querySelectorAll('[data-section="dataset-only"]').forEach((el) => {
        el.hidden = engine === 'er' || engine === 'mysql';
    });
    root.querySelectorAll('[data-section="sql-only"]').forEach((el) => {
        el.hidden = engine === 'er';
    });
    root.querySelectorAll('[data-section="mode-only"]').forEach((el) => {
        el.hidden = engine === 'mysql';
    });
};

/**
 * Name of a dataset in the list; one of the other language than the site's says which language its data is in.
 *
 * @param {Object} dataset A dataset
 * @param {Object<string, string>} names Localised strings by key
 * @param {string} datalang Language of the sample data of the site
 * @returns {string}
 */
const datasetLabel = (dataset, names, datalang) => {
    const name = names[dataset.nameKey] || dataset.id;
    const lang = datasetLang(dataset);
    return lang === datalang ? name : `${name} (${names[`datalang_${lang}`] || lang})`;
};

/**
 * Fill the dataset select with the datasets of the engine: SQLite ones, or the ones of a non-relational model.
 *
 * @param {HTMLSelectElement} select The dataset select
 * @param {string} engine Engine id (sqlite, document, kv, graph)
 * @param {string} selected Dataset to select
 * @param {Object<string, string>} names Localised dataset names by name key
 * @param {Array<{id: string, label: string}>} sqliteOptions The options of SQLite
 * @param {string} [datalang] Language of the sample data listed first
 */
export const fillDatasets = (select, engine, selected, names, sqliteOptions, datalang = 'en') => {
    const options = NOSQL_MODELS.includes(engine) ?
        listNosqlDatasets(engine, datalang).map((d) => ({id: d.id, label: datasetLabel(d, names, datalang)})) : sqliteOptions;
    select.replaceChildren(...options.map((o) => {
        const option = document.createElement('option');
        option.value = o.id;
        option.textContent = o.label;
        option.selected = o.id === selected;
        return option;
    }));
};

/**
 * Add the presets of the non-relational models to the preset select, one group per model.
 *
 * @param {HTMLSelectElement} select The preset select
 * @param {Object<string, string>} strings Localised strings (engine names and preset titles)
 * @param {string} datalang Language of the sample data
 */
const addNosqlPresets = (select, strings, datalang) => {
    for (const model of NOSQL_MODELS) {
        const group = document.createElement('optgroup');
        group.label = strings[`nosql_engine_${model}`];
        for (const p of nosqlPresetsOf(model, datalang)) {
            const option = document.createElement('option');
            option.value = `nosql:${p.id}`;
            option.textContent = strings[nosqlPresetTitleKey(p.id)];
            group.append(option);
        }
        select.append(group);
    }
};

/**
 * Build grouped preset options for the modal template.
 *
 * @param {Object<string, string>} groupLabels Map of group id to localised label
 * @param {Object<string, string>} titles Map of preset id to localised title
 * @param {string} [datalang] Language of the sample data of the presets
 * @returns {Array<{label: string, items: Array<{id: string, label: string}>}>}
 */
export const buildPresetGroups = (groupLabels, titles, datalang = 'en') => PRESET_GROUPS.map((group) => ({
    label: groupLabels[group] || group,
    items: presetsOfLang(datalang).filter((p) => (p.group || 'bp3') === group)
        .map((p) => ({id: p.id, label: titles[p.id] || p.id})),
})).filter((g) => g.items.length > 0);

/**
 * Show the presets whose sample data is in the given language.
 *
 * @param {HTMLSelectElement} select The preset select; its first option (no preset) stays
 * @param {Array<{label: string, items: Array<{id: string, label: string}>}>} groups SQLite preset groups
 * @param {Object<string, string>} strings Localised strings of the non-relational models
 * @param {string} datalang Language of the sample data
 */
const fillPresets = (select, groups, strings, datalang) => {
    const groupElements = groups.map((g) => {
        const group = document.createElement('optgroup');
        group.label = g.label;
        for (const item of g.items) {
            const option = document.createElement('option');
            option.value = item.id;
            option.textContent = item.label;
            group.append(option);
        }
        return group;
    });
    select.replaceChildren(select.options[0], ...groupElements);
    addNosqlPresets(select, strings, datalang);
};

/**
 * Open the DBLab configuration modal for inserting a new block or editing the selected one.
 *
 * @param {Object} editor TinyMCE editor instance
 * @param {HTMLElement|null} [targetEl=null] Optional existing .dblab-embed element to edit
 */
export const openModal = async(editor, targetEl = null) => {
    const existing = targetEl || findSelectedEmbed(editor);
    const datalang = editor.options?.get(`${pluginName}:datalang`) === 'sr' ? 'sr' : 'en';
    const cfg = readEmbedConfig(existing, datalang);
    // The language of the examples follows the dataset of the block.
    const langOfDataset = (id) => datasetLang(DATASETS[id] || NOSQL_DATASETS[id] || {lang: datalang});

    const dsList = listDatasets(datalang);
    const nosqlKeys = [
        ...NOSQL_MODELS.map((m) => `nosql_engine_${m}`),
        ...NOSQL_MODELS.flatMap((m) => listNosqlDatasets(m).map((d) => d.nameKey)),
        ...NOSQL_PRESETS.map((p) => nosqlPresetTitleKey(p.id)),
    ];
    const stringRequests = [
        {key: existing ? 'modaledittitle' : 'modaltitle', component},
        {key: 'save', component: 'core'},
        {key: 'engine_sqlite', component},
        {key: 'engine_mysql', component},
        {key: 'engine_er', component},
        {key: 'mode_sandbox', component},
        {key: 'mode_readonly', component},
        {key: 'mode_eronly', component},
        {key: 'lang_ra', component: 'filter_dblab'},
        {key: 'lang_fd', component: 'filter_dblab'},
        {key: 'datalang_en', component: 'filter_dblab'},
        {key: 'datalang_sr', component: 'filter_dblab'},
        {key: 'presetgroup_bp2', component: 'filter_dblab'},
        {key: 'presetgroup_bp3', component: 'filter_dblab'},
        ...dsList.map((d) => ({key: d.nameKey, component: 'filter_dblab'})),
        ...PRESETS.map((p) => ({key: presetTitleKey(p.id), component: 'filter_dblab'})),
        ...nosqlKeys.map((key) => ({key, component: 'filter_dblab'})),
    ];
    const resolved = await getStrings(stringRequests);
    const [
        title, saveLabel, engSqlite, engMysql, engEr,
        modeSandbox, modeReadonly, modeErOnly,
        langRa, langFd, dataEn, dataSr, grpBp2, grpBp3, ...rest
    ] = resolved;
    const dsLabels = rest.slice(0, dsList.length);
    const presetTitles = Object.fromEntries(PRESETS.map((p, i) => [p.id, rest[dsList.length + i]]));
    const nosqlStrings = Object.fromEntries(nosqlKeys.map((k, i) => [k, rest[dsList.length + PRESETS.length + i]]));

    const langNames = Object.fromEntries([['datalang_en', dataEn], ['datalang_sr', dataSr]]);
    const names = {...langNames};
    dsList.forEach((d, i) => {
        names[d.nameKey] = dsLabels[i] || names[d.nameKey];
    });
    Object.assign(nosqlStrings, langNames);

    const engines = [
        {id: 'sqlite', label: engSqlite, selected: cfg.engine === 'sqlite'},
        {id: 'mysql', label: engMysql, selected: cfg.engine === 'mysql'},
        {id: 'er', label: engEr, selected: cfg.engine === 'er'},
        ...NOSQL_MODELS.map((m) => ({id: m, label: nosqlStrings[`nosql_engine_${m}`], selected: cfg.engine === m})),
    ];
    const datasets = dsList.map((d, i) => ({
        id: d.id,
        label: datasetLabel(d, {...names, [d.nameKey]: dsLabels[i]}, datalang),
        selected: d.id === cfg.dataset,
    }));
    const sqliteDatasets = datasets.map((d) => ({id: d.id, label: d.label}));
    const modes = [
        {id: 'sandbox', label: modeSandbox, selected: cfg.mode === 'sandbox'},
        {id: 'readonly', label: modeReadonly, selected: cfg.mode === 'readonly'},
        {id: 'er-only', label: modeErOnly, selected: cfg.mode === 'er-only'},
    ];
    const languages = [['sql', 'SQL'], ['ra', langRa], ['fd', langFd]]
        .map(([id, label]) => ({id, label, selected: id === cfg.language}));
    const presetGroupsOf = (lang) => buildPresetGroups({bp2: grpBp2, bp3: grpBp3}, presetTitles, lang);
    let sampleLang = langOfDataset(cfg.dataset);
    const presetgroups = presetGroupsOf(sampleLang);

    const {html} = await Templates.renderForPromise('tiny_dblab/modal', {
        uniqid: `dblab-modal-${++modalSeq}`,
        engines,
        datasets,
        presetgroups,
        modes,
        languages,
        customSchemaSql: cfg.customSchemaSql,
        starterSql: cfg.starterSql,
        showSchemaTree: cfg.ui.showSchemaTree,
        showErDiagram: cfg.ui.showErDiagram,
        allowStepper: cfg.ui.allowStepper,
        allowPlan: cfg.ui.allowPlan,
        allowSessions: cfg.ui.allowSessions,
        allowBackup: cfg.ui.allowBackup,
        allowAlgebra: cfg.ui.allowAlgebra,
        allowNormalization: cfg.ui.allowNormalization,
        maxRows: cfg.ui.maxRows,
    });

    const modal = await ModalSaveCancel.create({
        title,
        body: html,
        large: true,
        removeOnClose: true,
    });
    modal.setSaveButtonText(saveLabel);

    const bodyEl = modal.getBody()[0];
    const engineSel = bodyEl.querySelector('[data-field="engine"]');
    const presetSel = bodyEl.querySelector('[data-field="preset"]');
    const datasetSel = bodyEl.querySelector('[data-field="dataset"]');
    const starterInput = bodyEl.querySelector('[data-field="starterSql"]');
    const languageSel = bodyEl.querySelector('[data-field="language"]');
    let selectedErModel = cfg.model || null;

    if (presetSel) {
        addNosqlPresets(presetSel, nosqlStrings, sampleLang);
    }
    if (datasetSel && NOSQL_MODELS.includes(cfg.engine)) {
        fillDatasets(datasetSel, cfg.engine, cfg.dataset, nosqlStrings, sqliteDatasets, datalang);
    }
    syncEngineVisibility(bodyEl, cfg.engine);

    // The presets and the untouched first query follow the language of the chosen dataset.
    const followDataset = () => {
        const lang = langOfDataset(datasetSel.value);
        if (lang === sampleLang) {
            return;
        }
        if (starterInput && starterInput.value === DEFAULT_STARTERS[sampleLang]) {
            starterInput.value = DEFAULT_STARTERS[lang];
        }
        sampleLang = lang;
        if (presetSel) {
            fillPresets(presetSel, presetGroupsOf(lang), nosqlStrings, lang);
        }
    };
    datasetSel?.addEventListener('change', followDataset);

    engineSel?.addEventListener('change', () => {
        if (engineSel.value !== 'er') {
            selectedErModel = null;
        }
        if (datasetSel) {
            fillDatasets(datasetSel, engineSel.value, '', nosqlStrings, sqliteDatasets, datalang);
            followDataset();
        }
        syncEngineVisibility(bodyEl, engineSel.value);
    });

    languageSel?.addEventListener('change', () => {
        if (languageSel.value !== 'sql' && Object.values(DEFAULT_STARTERS).includes(starterInput?.value)) {
            starterInput.value = '';
        }
    });

    presetSel?.addEventListener('change', () => {
        if (presetSel.value.startsWith('nosql:')) {
            const nosql = getNosqlPreset(presetSel.value.slice(6));
            selectedErModel = null;
            engineSel.value = nosql.model;
            fillDatasets(datasetSel, nosql.model, nosql.dataset, nosqlStrings, sqliteDatasets, datalang);
            syncEngineVisibility(bodyEl, nosql.model);
            starterInput.value = nosql.text;
            return;
        }
        const preset = getPreset(presetSel.value);
        if (!preset) {
            return;
        }
        if (preset.language === 'er') {
            selectedErModel = preset.model || null;
            if (engineSel) {
                engineSel.value = 'er';
            }
            syncEngineVisibility(bodyEl, 'er');
            return;
        }
        selectedErModel = null;
        if (engineSel && engineSel.value === 'er') {
            engineSel.value = 'sqlite';
            syncEngineVisibility(bodyEl, 'sqlite');
        }
        if (datasetSel && preset.dataset) {
            datasetSel.value = preset.dataset;
        }
        if (starterInput) {
            starterInput.value = preset.sql || '';
        }
        if (languageSel) {
            languageSel.value = preset.language || 'sql';
        }
    });

    modal.getRoot().on(ModalEvents.save, () => {
        const nextCfg = readFormConfig(bodyEl, selectedErModel);
        let summaryLabel;
        if (nextCfg.engine === 'er') {
            const modeObj = modes.find((m) => m.id === nextCfg.mode);
            summaryLabel = `${engEr} · ${modeObj?.label || nextCfg.mode}`;
        } else if (nextCfg.engine === 'mysql') {
            summaryLabel = engMysql;
        } else if (nextCfg.engine === 'nosql') {
            const dsName = nosqlStrings[listNosqlDatasets(nextCfg.model).find((d) => d.id === nextCfg.dataset)?.nameKey];
            summaryLabel = `${nosqlStrings[`nosql_engine_${nextCfg.model}`]} · ${dsName || nextCfg.dataset}`;
        } else {
            const dsObj = datasets.find((d) => d.id === nextCfg.dataset);
            const modeObj = modes.find((m) => m.id === nextCfg.mode);
            summaryLabel = `${dsObj?.label || nextCfg.dataset} · ${modeObj?.label || nextCfg.mode}`;
        }
        const markup = buildEmbedHtml(nextCfg, summaryLabel);
        if (existing) {
            editor.dom.setOuterHTML(existing, markup);
        } else {
            editor.insertContent(markup);
        }
    });

    modal.show();
};
