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
 * @module     tiny_dblab/ui
 * @copyright  2026 Boban Blagojević
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import ModalSaveCancel from 'core/modal_save_cancel';
import ModalEvents from 'core/modal_events';
import Templates from 'core/templates';
import {getStrings} from 'core/str';
import {listDatasets} from 'filter_dblab/datasets';
import {PRESETS, getPreset} from 'filter_dblab/presets';
import {component} from './common';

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
 * @returns {Object} Normalised config
 */
const readEmbedConfig = (el) => {
    const defaults = {
        schema: 'dblab-v1',
        dataset: 'skola',
        customSchemaSql: '',
        starterSql: 'SELECT * FROM ucenici LIMIT 10;',
        mode: 'sandbox',
        language: 'sql',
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
        return {
            ...defaults,
            ...parsed,
            ui: {...defaults.ui, ...(parsed.ui || {})},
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
const escapeHtml = (str) => String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Build the HTML markup inserted into TinyMCE (includes both data-dblab and .dblab-config fallback).
 *
 * @param {Object} cfg dblab-v1 configuration object
 * @param {string} datasetLabel Human-readable dataset label
 * @param {string} modeLabel Human-readable mode label
 * @returns {string}
 */
const buildEmbedHtml = (cfg, datasetLabel, modeLabel) => {
    const json = JSON.stringify(cfg);
    const preview = (cfg.starterSql || '').split('\n').slice(0, 2).join(' ').slice(0, 120);
    return `<div class="dblab-embed" data-dblab="${escapeHtml(json)}">`
        + `<p><strong>DBLab</strong> (${escapeHtml(datasetLabel)} · ${escapeHtml(modeLabel)}): `
        + `<code>${escapeHtml(preview || 'SQLite')}</code></p>`
        + `<pre class="dblab-config" style="display:none">${escapeHtml(json)}</pre>`
        + `</div>`;
};

/**
 * Read the edited dblab-v1 configuration back from the modal form.
 *
 * @param {HTMLElement} root Modal body element
 * @returns {Object}
 */
const readFormConfig = (root) => {
    const val = (f) => root.querySelector(`[data-field="${f}"]`)?.value || '';
    const chk = (f) => Boolean(root.querySelector(`[data-field="${f}"]`)?.checked);
    const rows = Math.max(10, Math.min(5000, parseInt(val('maxRows'), 10) || 500));
    return {
        schema: 'dblab-v1',
        dataset: val('dataset') || 'skola',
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
 * Open the DBLab configuration modal for inserting a new block or editing the selected one.
 *
 * @param {Object} editor TinyMCE editor instance
 * @param {HTMLElement|null} [targetEl=null] Optional existing .dblab-embed element to edit
 */
export const openModal = async(editor, targetEl = null) => {
    const existing = targetEl || findSelectedEmbed(editor);
    const cfg = readEmbedConfig(existing);

    const dsList = listDatasets();
    const stringRequests = [
        {key: existing ? 'modaledittitle' : 'modaltitle', component},
        {key: 'save', component: 'core'},
        {key: 'mode_sandbox', component},
        {key: 'mode_readonly', component},
        {key: 'mode_eronly', component},
        {key: 'lang_ra', component: 'filter_dblab'},
        {key: 'lang_fd', component: 'filter_dblab'},
        ...dsList.map((d) => ({key: d.nameKey, component: 'filter_dblab'})),
    ];
    const resolved = await getStrings(stringRequests);
    const [title, saveLabel, modeSandbox, modeReadonly, modeErOnly, langRa, langFd, ...dsLabels] = resolved;

    const datasets = dsList.map((d, i) => ({
        id: d.id,
        label: dsLabels[i] || d.id,
        selected: d.id === cfg.dataset,
    }));
    const modes = [
        {id: 'sandbox', label: modeSandbox, selected: cfg.mode === 'sandbox'},
        {id: 'readonly', label: modeReadonly, selected: cfg.mode === 'readonly'},
        {id: 'er-only', label: modeErOnly, selected: cfg.mode === 'er-only'},
    ];
    const languages = [['sql', 'SQL'], ['ra', langRa], ['fd', langFd]]
        .map(([id, label]) => ({id, label, selected: id === cfg.language}));
    const presets = PRESETS.map((p) => ({id: p.id, label: p.title}));

    const {html} = await Templates.renderForPromise('tiny_dblab/modal', {
        uniqid: `dblab-modal-${++modalSeq}`,
        datasets,
        presets,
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
    const presetSel = bodyEl.querySelector('[data-field="preset"]');
    const datasetSel = bodyEl.querySelector('[data-field="dataset"]');
    const starterInput = bodyEl.querySelector('[data-field="starterSql"]');

    const languageSel = bodyEl.querySelector('[data-field="language"]');
    languageSel?.addEventListener('change', () => {
        // The default query means nothing to the other editors.
        if (languageSel.value !== 'sql' && starterInput?.value === readEmbedConfig(null).starterSql) {
            starterInput.value = '';
        }
    });

    presetSel?.addEventListener('change', () => {
        const preset = getPreset(presetSel.value);
        if (!preset) {
            return;
        }
        if (datasetSel) {
            datasetSel.value = preset.dataset;
        }
        if (starterInput) {
            starterInput.value = preset.sql;
        }
        if (languageSel) {
            languageSel.value = preset.language || 'sql';
        }
    });

    modal.getRoot().on(ModalEvents.save, () => {
        const nextCfg = readFormConfig(bodyEl);
        const dsObj = datasets.find((d) => d.id === nextCfg.dataset);
        const modeObj = modes.find((m) => m.id === nextCfg.mode);
        const markup = buildEmbedHtml(nextCfg, dsObj?.label || nextCfg.dataset, modeObj?.label || nextCfg.mode);
        if (existing) {
            editor.dom.setOuterHTML(existing, markup);
        } else {
            editor.insertContent(markup);
        }
    });

    modal.show();
};
