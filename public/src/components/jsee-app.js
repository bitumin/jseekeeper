import './jsee-character.js'
import {GamV20Editor} from '../lib/GamV20Editor.js'
import {clearSave, loadSave, prefs, storeSave} from '../lib/storage.js'

const PERSIST_DELAY_MS = 400

const windowControls = `
    <div class="title-bar-controls">
        <button aria-label="Minimize" tabindex="-1"></button>
        <button aria-label="Maximize" tabindex="-1"></button>
        <button aria-label="Close" tabindex="-1"></button>
    </div>`

/**
 * <jsee-app version="1.2.3"> is the application shell: window chrome, open/save toolbar and status bar.
 */
export class JseeApp extends HTMLElement {
    #editor = null
    #filename = ''
    #persistTimer = 0
    #refs = {}

    connectedCallback() {
        if (this.#refs.status) {
            return
        }
        this.innerHTML = `
            <div class="window outer-window">
                <div class="title-bar">
                    <div class="title-bar-text"><span class="logo"></span> JSEE Keeper - Version <span data-ref="version"></span></div>
                    ${windowControls}
                </div>
                <div class="toolbar">
                    ${['File', 'Edit', 'View', 'Tools', 'Settings', 'Window', 'Help'].map(menu => `<button disabled>${menu}</button>`).join('')}
                </div>
                <div class="toolbar-separator"></div>
                <div class="toolbar icons-toolbar">
                    <input data-ref="fileInput" type="file" accept=".gam" hidden>
                    <button data-ref="open" class="open-button" aria-label="Open saved game" title="Open BALDUR.gam"></button>
                    <button data-ref="save" class="save-button" aria-label="Save" title="Download the edited file" disabled></button>
                </div>
                <div class="window-body">
                    <div class="workspace sunken">
                        <div data-ref="document" class="window inner-window" hidden>
                            <div class="title-bar">
                                <div class="title-bar-text"><span class="logo"></span> <span data-ref="filename"></span></div>
                                ${windowControls}
                            </div>
                            <div class="window-body">
                                <div class="document-body sunken"><jsee-character></jsee-character></div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="status-bar">
                    <div data-ref="status" class="status" role="status"></div>
                </div>
            </div>`
        for (const element of this.querySelectorAll('[data-ref]')) {
            this.#refs[element.dataset.ref] = element
        }
        this.#refs.character = this.querySelector('jsee-character')
        this.#refs.version.textContent = this.getAttribute('version') ?? ''

        this.#refs.open.addEventListener('click', () => this.#refs.fileInput.click())
        this.#refs.fileInput.addEventListener('change', event => {
            const [file] = event.target.files
            if (file) {
                this.loadFile(file)
            }
            event.target.value = '' // Allow re-opening the same file.
        })
        this.#refs.save.addEventListener('click', () => this.save())
        this.addEventListener('fieldchange', () => this.#persistSoon())
        this.addEventListener('tabchange', event => prefs.set('activeTab', event.detail.index))
        this.addEventListener('characterchange', event => prefs.set('current_character', event.detail.index))

        this.#restore()
    }

    /**
     * Opens a saved game.
     * @param {File} file A BALDUR.gam file
     * @returns {Promise<boolean>} Whether the file could be opened
     */
    async loadFile(file) {
        this.#setStatus('Loading...')
        let bytes
        try {
            bytes = new Uint8Array(await file.arrayBuffer())
        } catch {
            this.#setStatus(`Could not read ${file.name}`)
            return false
        }
        if (!this.#show(bytes, file.name, {character: 0, tab: this.#refs.character.activeTab})) {
            this.#setStatus(`${file.name} is not a BG2 / Enhanced Edition saved game (BALDUR.gam, GAME V2.0)`)
            return false
        }
        prefs.set('current_character', 0)
        await storeSave(this.#filename, bytes)
        return true
    }

    /** Downloads the edited file. */
    save() {
        if (!this.#editor) {
            return
        }
        const url = URL.createObjectURL(new Blob([this.#editor.toUint8Array()], {type: 'application/octet-stream'}))
        const link = document.createElement('a')
        link.href = url
        link.download = this.#filename
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 0)
        this.#persistNow()
    }

    async #restore() {
        prefs.remove('file', 'filename') // Left behind by versions that kept the whole file in localStorage.
        this.#setStatus('Loading...')
        const saved = await loadSave()
        if (this.#editor) {
            return // A file was opened while we were waiting.
        }
        const restored = saved && this.#show(saved.bytes, saved.name, {
            character: prefs.getInt('current_character'),
            tab: prefs.getInt('activeTab'),
        })
        if (!restored) {
            this.#setStatus('')
            if (saved) {
                clearSave()
            }
        }
    }

    /** @returns {boolean} False when the bytes are not a valid saved game; what is on screen is then left alone. */
    #show(bytes, filename, {character, tab}) {
        const editor = new GamV20Editor(bytes)
        if (!editor.isValid) {
            return false
        }
        this.#editor = editor
        this.#filename = filename
        this.#refs.filename.textContent = filename
        this.#refs.character.editor = editor
        this.#refs.character.index = character
        this.#refs.character.activeTab = tab
        this.#refs.document.hidden = false
        this.#refs.save.disabled = false
        this.#setStatus('Ready')
        return true
    }

    #setStatus(text) {
        this.#refs.status.textContent = text || ' '
    }

    #persistSoon() {
        clearTimeout(this.#persistTimer)
        this.#persistTimer = setTimeout(() => this.#persistNow(), PERSIST_DELAY_MS)
    }

    #persistNow() {
        clearTimeout(this.#persistTimer)
        if (this.#editor) {
            storeSave(this.#filename, this.#editor.toUint8Array())
        }
    }
}

customElements.define('jsee-app', JseeApp)
