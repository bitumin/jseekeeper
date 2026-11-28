import {getGame, onGameChange} from '../lib/gameFolder.js'

const MAX_RESULTS = 400
const ALL = '' // Value of the "All" category
const ICON_SCALE = 2

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

/**
 * Opens the picker and resolves with the chosen resource name, or null when it is cancelled.
 *
 * @param {Object} options
 * @param {'item'|'spell'} options.kind What is being picked: decides what the game is asked for the preview
 * @param {string} options.title
 * @param {{resource: string, name: string, category: string, facts: [string, string][]}[]} options.entries
 * @param {{group?: string, categories: string[]}[]} options.categories Categories to offer, in order
 * @param {string} [options.category] Category to start in; all of them by default
 * @param {string} [options.selected] Resource to start on
 * @returns {Promise<string|null>}
 */
export function pick(options) {
    let picker = document.querySelector('jsee-picker')
    if (!picker) {
        picker = document.createElement('jsee-picker')
        document.body.append(picker)
    }
    return picker.open(options)
}

/**
 * <jsee-picker> is the dialog behind pick(): categories on the left, a searchable list in the middle and
 * a preview of the selection on the right. Names and numbers come with the editor; the icon and the
 * description are read from the user's own game folder, when they have pointed the editor at it.
 */
export class JseePicker extends HTMLElement {
    #options = null
    #resolve = null
    #category = ALL
    #selected = ''
    #visible = []
    #refs = {}
    #previewToken = 0

    connectedCallback() {
        if (this.#refs.dialog) {
            return
        }
        this.innerHTML = `
            <dialog class="window picker-dialog">
                <div class="title-bar">
                    <div class="title-bar-text" data-ref="title"></div>
                    <div class="title-bar-controls"><button aria-label="Close" data-role="cancel"></button></div>
                </div>
                <div class="window-body picker-body">
                    <div class="picker-categories">
                        <label for="picker-category">Category</label>
                        <select id="picker-category" data-ref="categories" size="12"></select>
                    </div>
                    <div class="picker-results">
                        <label for="picker-search">Search</label>
                        <input id="picker-search" data-ref="search" type="search" placeholder="Name or resource" autocomplete="off" spellcheck="false">
                        <ul class="sunken-panel picker-list" data-ref="list" role="listbox" aria-label="Results"></ul>
                        <div class="picker-count" data-ref="count"></div>
                    </div>
                    <div class="picker-preview" data-ref="preview" aria-live="polite"></div>
                    <div class="picker-buttons">
                        <label for="picker-other">Other resource</label>
                        <input id="picker-other" data-ref="other" type="text" maxlength="8" placeholder="e.g. a mod's" autocomplete="off" spellcheck="false">
                        <span class="picker-spacer"></span>
                        <button data-role="ok" class="default">OK</button>
                        <button data-role="cancel">Cancel</button>
                    </div>
                </div>
            </dialog>`
        for (const element of this.querySelectorAll('[data-ref]')) {
            this.#refs[element.dataset.ref] = element
        }
        this.#refs.dialog = this.querySelector('dialog')
        const {dialog, categories, search, list, other} = this.#refs

        categories.addEventListener('change', () => {
            this.#category = categories.value
            this.#renderList()
        })
        search.addEventListener('input', () => this.#renderList())
        search.addEventListener('keydown', event => {
            const step = {ArrowDown: 1, ArrowUp: -1}[event.key]
            if (step) {
                event.preventDefault()
                const index = this.#visible.findIndex(entry => entry.resource === this.#selected)
                const next = this.#visible[Math.min(this.#visible.length - 1, Math.max(0, index + step))]
                if (next) {
                    this.#select(next.resource, true)
                }
            } else if (event.key === 'Enter') {
                event.preventDefault()
                this.#finish(this.#selected || null)
            }
        })
        other.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault()
                this.#finish(this.#result())
            }
        })
        list.addEventListener('click', event => {
            const option = event.target.closest('[data-resource]')
            if (option) {
                other.value = ''
                this.#select(option.dataset.resource)
            }
        })
        list.addEventListener('dblclick', event => {
            if (event.target.closest('[data-resource]')) {
                this.#finish(this.#selected)
            }
        })
        dialog.addEventListener('click', event => {
            const role = event.target.closest('[data-role]')?.dataset.role
            if (role === 'ok') {
                this.#finish(this.#result())
            } else if (role === 'cancel' || event.target === dialog) {
                this.#finish(null)
            } else if (role === 'game-folder') {
                document.dispatchEvent(new CustomEvent('choosegamefolder'))
            }
        })
        dialog.addEventListener('close', () => this.#finish(null)) // Escape
        onGameChange(() => this.#renderPreview())
    }

    /** @returns {Promise<string|null>} See pick() */
    open(options) {
        this.#finish(null)
        this.#options = options
        this.#selected = options.selected?.toUpperCase() ?? ''
        const {title, categories, search, other, dialog} = this.#refs
        title.textContent = options.title
        search.value = ''
        other.value = ''

        const known = new Set(options.categories.flatMap(group => group.categories))
        const current = options.entries.find(entry => entry.resource === this.#selected)
        this.#category = current && known.has(current.category) ? current.category
            : known.has(options.category) ? options.category : ALL
        const option = label => `<option value="${escapeHtml(label)}">${escapeHtml(label)}</option>`
        categories.innerHTML = `<option value="${ALL}">All</option>` + options.categories.map(({group, categories: labels}) =>
            group ? `<optgroup label="${escapeHtml(group)}">${labels.map(option).join('')}</optgroup>` : labels.map(option).join('')).join('')
        categories.value = this.#category

        this.#renderList()
        this.#renderPreview()
        dialog.showModal()
        search.focus()
        this.#refs.list.querySelector('.selected')?.scrollIntoView({block: 'center'})
        return new Promise(resolve => {
            this.#resolve = resolve
        })
    }

    #result() {
        return this.#refs.other.value.trim().toUpperCase() || this.#selected || null
    }

    #finish(resource) {
        const resolve = this.#resolve
        this.#resolve = null
        if (this.#refs.dialog?.open) {
            this.#refs.dialog.close()
        }
        resolve?.(resource)
    }

    #renderList() {
        const words = this.#refs.search.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
        const matches = this.#options.entries.filter(entry =>
            (this.#category === ALL || entry.category === this.#category)
            && words.every(word => entry.name.toLowerCase().includes(word) || entry.resource.toLowerCase().includes(word)))
        this.#visible = matches.slice(0, MAX_RESULTS)
        this.#refs.list.innerHTML = this.#visible.map(entry => `
            <li role="option" data-resource="${escapeHtml(entry.resource)}" aria-selected="${entry.resource === this.#selected}"
                class="${entry.resource === this.#selected ? 'selected' : ''}">
                <span>${escapeHtml(entry.name)}</span><span class="picker-resource">${escapeHtml(entry.resource)}</span>
            </li>`).join('')
        this.#refs.count.textContent = matches.length > MAX_RESULTS
            ? `Showing ${MAX_RESULTS} of ${matches.length}: search to narrow them down`
            : `${matches.length} found`
    }

    #select(resource, scroll = false) {
        this.#selected = resource
        for (const option of this.#refs.list.children) {
            const isSelected = option.dataset.resource === resource
            option.classList.toggle('selected', isSelected)
            option.setAttribute('aria-selected', String(isSelected))
            if (isSelected && scroll) {
                option.scrollIntoView({block: 'nearest'})
            }
        }
        this.#renderPreview()
    }

    async #renderPreview() {
        const {preview} = this.#refs
        if (!this.#options) {
            return
        }
        const entry = this.#options.entries.find(candidate => candidate.resource === this.#selected)
        if (!entry) {
            preview.innerHTML = '<p class="picker-hint">Select an entry to see its details.</p>'
            return
        }
        const game = getGame()
        const facts = entry.facts.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join('')
        preview.innerHTML = `
            <div class="picker-heading">
                <canvas class="picker-icon" width="32" height="32" hidden></canvas>
                <div>
                    <div class="picker-name">${escapeHtml(entry.name)}</div>
                    <div class="picker-resource">${escapeHtml(entry.resource)}</div>
                </div>
            </div>
            <dl class="picker-facts">${facts}</dl>
            <div class="picker-description sunken-panel">${game
                ? '<p class="picker-hint">Loading…</p>'
                : `<p class="picker-hint">Icons and descriptions are read from your own copy of the game.</p>
                   <p><button data-role="game-folder">Choose Game Folder…</button></p>`}</div>`
        if (!game) {
            return
        }

        // Selections can change faster than the game files are read: only the latest one is shown.
        const token = ++this.#previewToken
        const details = await (this.#options.kind === 'spell' ? game.spell(entry.resource) : game.item(entry.resource))
        if (token !== this.#previewToken) {
            return
        }
        const description = preview.querySelector('.picker-description')
        if (!details) {
            description.innerHTML = '<p class="picker-hint">The connected game does not have this one.</p>'
            return
        }
        description.textContent = details.description || 'No description.'
        if (details.icon) {
            const canvas = preview.querySelector('.picker-icon')
            const {width, height, data} = details.icon
            canvas.width = width
            canvas.height = height
            canvas.style.width = `${width * ICON_SCALE}px`
            canvas.style.height = `${height * ICON_SCALE}px`
            canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0)
            canvas.hidden = false
        }
    }
}

customElements.define('jsee-picker', JseePicker)
