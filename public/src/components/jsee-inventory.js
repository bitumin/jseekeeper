import {loadItemsAndSpells, loadStats} from '../lib/gameData.js'
import {describeItem, isCursed} from '../lib/describe.js'
import {itemIcon} from '../data/icons.js'
import {ITEM_CATEGORIES, SLOT_CATEGORIES, itemCategoryOf} from '../data/categories.js'
import {pick} from './jsee-picker.js'

const SLOT_NAMES = [
    'Helmet', 'Armor', 'Shield', 'Gloves', 'Left Ring', 'Right Ring', 'Amulet', 'Belt', 'Boots',
    'Weapon 1', 'Weapon 2', 'Weapon 3', 'Weapon 4',
    'Quiver 1', 'Quiver 2', 'Quiver 3', 'Quiver 4',
    'Cloak',
    'Quick Item 1', 'Quick Item 2', 'Quick Item 3',
    ...Array.from({length: 16}, (_, i) => `Inventory ${i + 1}`),
    'Magic Weapon',
]
const FLAG_IDENTIFIED = 1

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

/**
 * <jsee-inventory> edits the items a character wears and carries: `element.source = {editor, character}`.
 * The button of a slot opens the item picker; a resource name can also be typed. Emptying the box removes the item. Fires bubbling "fieldchange" after every change.
 */
export class JseeInventory extends HTMLElement {
    #editor = null
    #character = 0
    #items = {}
    #entries = [] // What the picker lists
    #stats = {} // What items do: says which ones are cursed, and feeds the picker's preview
    #wired = false

    connectedCallback() {
        if (this.#wired) {
            return
        }
        this.#wired = true
        this.addEventListener('change', event => this.#onChange(event))
        this.addEventListener('click', event => {
            const role = event.target.closest('[data-role]')?.dataset.role
            const row = event.target.closest('tr[data-slot]')
            if (row && role === 'clear') {
                this.#editor.clearItem(this.#character, Number(row.dataset.slot))
                this.#changed(row.dataset.slot, 'resource')
            } else if (row && role === 'pick') {
                this.#pick(Number(row.dataset.slot))
            }
        })
        loadItemsAndSpells().then(({items}) => {
            this.#items = items
            const stats = () => this.#stats
            this.#entries = Object.entries(items)
                .map(([resource, item]) => ({
                    resource,
                    name: item[0],
                    category: itemCategoryOf(item[1]),
                    // Read when shown: the stats (material, effects) that shape the icon may arrive later.
                    get icon() {
                        return itemIcon(resource, item, stats()[resource], 16)
                    },
                    get warning() {
                        return isCursed(stats()[resource]) ? 'Cursed' : ''
                    },
                    describe: () => describeItem(item, stats()[resource]),
                }))
                .sort((a, b) => a.name.localeCompare(b.name))
            this.refresh()
        })
        loadStats().then(({itemStats}) => {
            this.#stats = itemStats
            this.refresh()
        })
    }

    /** @param {{editor: Object, character: number}} source */
    set source({editor, character}) {
        this.#editor = editor
        this.#character = character
        this.refresh()
    }

    refresh() {
        if (!this.#editor) {
            this.replaceChildren()
            return
        }
        const inventory = this.#editor.inventory(this.#character)
        if (!inventory.length) {
            this.innerHTML = '<p class="records-note">This character has no inventory slots in the save.</p>'
            return
        }
        const scrollTop = this.querySelector('.records-panel')?.scrollTop ?? 0
        const rows = inventory.map(({slot, item}) => {
            const resource = item?.resource ?? ''
            const known = item && this.#items[resource.toUpperCase()]
            const cursed = isCursed(this.#stats[resource.toUpperCase()]) ? ' <span class="item-warning">Cursed</span>' : ''
            const name = known ? `${itemIcon(resource.toUpperCase(), known, this.#stats[resource.toUpperCase()], 16)} ${escapeHtml(known[0])}${cursed}` : ''
            const number = field => `<td><input data-column="${field}" type="text" inputmode="numeric" autocomplete="off"
                                                aria-label="${field} of ${SLOT_NAMES[slot]}" value="${item ? item[field] : ''}"${item ? '' : ' disabled'}></td>`
            return `<tr data-slot="${slot}"${item ? '' : ' class="empty-slot"'}>
                        <th scope="row">${SLOT_NAMES[slot]}</th>
                        <td class="record-pick">
                            <input data-column="resource" type="text" maxlength="8" spellcheck="false" autocomplete="off"
                                   aria-label="Item in ${SLOT_NAMES[slot]}" placeholder="empty" value="${escapeHtml(resource)}">
                            <button data-role="pick" aria-label="Choose an item for ${SLOT_NAMES[slot]}" title="Choose an item">&hellip;</button>
                        </td>
                        <td class="record-description">${name}</td>
                        ${number('charges1')}${number('charges2')}${number('charges3')}
                        <td class="record-check"><input type="checkbox" id="identified-${slot}" data-column="identified"
                                   ${item && item.flags & FLAG_IDENTIFIED ? 'checked' : ''}${item ? '' : ' disabled'}><label for="identified-${slot}"><span class="visually-hidden">Identified</span></label></td>
                        <td>${item ? '<button class="record-remove" data-role="clear" aria-label="Remove item" title="Remove item">&times;</button>' : ''}</td>
                    </tr>`
        })
        this.innerHTML = `
            <div class="sunken-panel records-panel">
                <table>
                    <thead><tr>
                        <th>Slot</th><th>Item</th><th>Name</th>
                        <th title="Quantity for stackable items, charges of the first ability otherwise">Qty / Charges</th>
                        <th title="Charges of the second ability">Charges 2</th>
                        <th title="Charges of the third ability">Charges 3</th>
                        <th>Identified</th><th></th>
                    </tr></thead>
                    <tbody>${rows.join('')}</tbody>
                </table>
            </div>
            <p class="records-note">Use the &hellip; button of a slot to choose an item, or type its resource name (for instance SW1H01).</p>`
        this.querySelector('.records-panel').scrollTop = scrollTop
    }

    #onChange(event) {
        const control = event.target
        const column = control.dataset.column
        const row = control.closest('tr[data-slot]')
        if (!column || !row) {
            return
        }
        const slot = Number(row.dataset.slot)
        const current = this.#editor.inventory(this.#character)[slot].item

        if (column === 'resource') {
            this.#put(slot, control.value.trim().toUpperCase())
        } else if (current && column === 'identified') {
            const flags = control.checked ? current.flags | FLAG_IDENTIFIED : current.flags & ~FLAG_IDENTIFIED
            this.#editor.setItem(this.#character, slot, {flags: flags >>> 0})
        } else if (current) {
            this.#editor.setItem(this.#character, slot, {[column]: control.value})
        }
        this.#changed(slot, column)
    }

    /** Puts an item in a slot (or empties it), unless that item is already there. */
    #put(slot, resource) {
        const current = this.#editor.inventory(this.#character)[slot].item
        if (resource === '') {
            this.#editor.clearItem(this.#character, slot)
        } else if (!current || current.resource.toUpperCase() !== resource) {
            // A new item starts with the charges a fresh copy has; stackable items start as a single one.
            const [, , stack = 0, , , ...charges] = this.#items[resource] ?? []
            const [charges1 = 0, charges2 = 0, charges3 = 0] = stack > 1 ? [1] : charges
            this.#editor.setItem(this.#character, slot, {resource, charges1, charges2, charges3})
        }
    }

    async #pick(slot) {
        const current = this.#editor.inventory(this.#character)[slot].item
        const resource = await pick({
            title: `Choose an item for ${SLOT_NAMES[slot]}`,
            entries: this.#entries,
            categories: ITEM_CATEGORIES.map(({group, categories}) => ({group, categories: categories.map(category => category.label)})),
            category: SLOT_CATEGORIES[slot],
            selected: current?.resource,
        })
        if (resource) {
            this.#put(slot, resource)
            this.#changed(slot, 'resource')
        }
    }

    #changed(slot, column) {
        this.refresh()
        this.querySelector(`tr[data-slot="${slot}"] [data-column="${column}"]`)?.focus()
        this.dispatchEvent(new CustomEvent('fieldchange', {bubbles: true, detail: {field: 'items', character: this.#character}}))
    }
}

customElements.define('jsee-inventory', JseeInventory)
