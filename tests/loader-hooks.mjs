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
 * Node resolution for the tests: Moodle-style extension-less relative imports, core/* modules replaced by a stub,
 * and filter_dblab/* read from the filter repository (FILTER_DBLAB_DIR, by default the sibling checkout).
 *
 * @copyright  2026 Boban Blagojević
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const filterSrc = process.env.FILTER_DBLAB_DIR
    ? path.resolve(process.env.FILTER_DBLAB_DIR, 'amd/src')
    : path.resolve(here, '../../moodle-filter_dblab/amd/src');

/**
 * Resolve the specifiers a Moodle AMD module uses.
 *
 * @param {string} specifier
 * @param {object} context
 * @param {Function} nextResolve
 * @returns {object}
 */
export function resolveSync(specifier, context, nextResolve) {
    if (specifier.startsWith('core/')) {
        return {url: pathToFileURL(path.join(here, 'stub_core.mjs')).href, shortCircuit: true};
    }
    if (specifier.startsWith('filter_dblab/')) {
        const file = path.join(filterSrc, specifier.slice('filter_dblab/'.length) + '.js');
        return {url: pathToFileURL(file).href, shortCircuit: true};
    }
    if (specifier.startsWith('.') && !/\.[cm]?js$/.test(specifier)) {
        try {
            return nextResolve(`${specifier}.js`, context);
        } catch {
            // Fall through to the default resolution.
        }
    }
    return nextResolve(specifier, context);
}

/**
 * Async variant for Node versions without module.registerHooks().
 *
 * @param {string} specifier
 * @param {object} context
 * @param {Function} nextResolve
 * @returns {Promise<object>}
 */
export async function resolve(specifier, context, nextResolve) {
    return resolveSync(specifier, context, nextResolve);
}
