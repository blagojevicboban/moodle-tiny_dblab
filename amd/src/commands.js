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
 * TinyMCE button, menu item and double-click edit commands for tiny_dblab.
 *
 * @module     tiny_dblab/commands
 * @copyright  2026 Boban Blagojević
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {getButtonImage} from 'editor_tiny/utils';
import {getString} from 'core/str';
import Notification from 'core/notification';
import {buttonName, component, icon, menuItemName} from './common';

/**
 * Register the DBLab button, menu item and double-click handler on a TinyMCE editor instance.
 *
 * @returns {Promise<Function>} Setup callback for TinyMCE
 */
export const getSetup = async() => {
    const [buttonTitle, buttonImage] = await Promise.all([
        getString('buttontitle', component),
        getButtonImage('icon', component),
    ]);
    return (editor) => {
        editor.ui.registry.addIcon(icon, buttonImage.html);
        const handleAction = () => {
            import('tiny_dblab/ui-lazy')
                .then(({openModal}) => openModal(editor))
                .catch(Notification.exception);
        };
        editor.ui.registry.addButton(buttonName, {
            icon,
            tooltip: buttonTitle,
            onAction: handleAction,
        });
        editor.ui.registry.addMenuItem(menuItemName, {
            icon,
            text: buttonTitle,
            onAction: handleAction,
        });
        editor.on('DblClick', (ev) => {
            const direct = ev.target?.closest?.('.dblab-embed, [data-dblab]');
            import('tiny_dblab/ui-lazy')
                .then(({findSelectedEmbed, openModal}) => {
                    const target = direct || findSelectedEmbed(editor);
                    return target ? openModal(editor, target) : null;
                })
                .catch(Notification.exception);
        });
    };
};
