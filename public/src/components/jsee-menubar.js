const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

/**
 * <jsee-menubar> is a classic menu bar with drop-down menus:
 *
 *     element.menus = [
 *         {label: 'File', items: [{label: 'Open...', action: 'open'}, 'separator', {label: 'Save', action: 'save', disabled: true}]},
 *         {label: 'Edit'},     // A menu without items is shown disabled
 *     ]
 *
 * An item may be `checked`. Choosing one fires a bubbling "menuaction" event with {detail: {action}}.
 */
export class JseeMenubar extends HTMLElement {
    #menus = []
    #open = -1
    #wired = false

    connectedCallback() {
        if (this.#wired) {
            return
        }
        this.#wired = true
        this.setAttribute('role', 'menubar')
        this.addEventListener('click', event => this.#onClick(event))
        this.addEventListener('pointerover', event => {
            // With a menu open, moving over another one switches to it.
            const menu = event.target.closest('.menu')
            if (this.#open !== -1 && menu && !menu.querySelector('.menu-button').disabled) {
                this.#show(Number(menu.dataset.index))
            }
        })
        this.addEventListener('keydown', event => {
            if (event.key === 'Escape' && this.#open !== -1) {
                const button = this.querySelector(`.menu[data-index="${this.#open}"] .menu-button`)
                this.#show(-1)
                button?.focus()
            }
        })
        document.addEventListener('pointerdown', event => {
            if (this.#open !== -1 && !this.contains(event.target)) {
                this.#show(-1)
            }
        })
        this.#render()
    }

    set menus(menus) {
        this.#menus = menus
        if (this.#wired) {
            this.#render()
        }
    }

    get menus() {
        return this.#menus
    }

    #render() {
        this.innerHTML = this.#menus.map((menu, index) => {
            const items = (menu.items ?? []).map(item => item === 'separator'
                ? '<li class="menu-separator" role="separator"></li>'
                : `<li role="none"><button role="menuitem" data-action="${escapeHtml(item.action)}"
                       ${item.checked ? 'class="checked"' : ''}${item.disabled ? ' disabled' : ''}>${escapeHtml(item.label)}</button></li>`)
            return `<div class="menu" data-index="${index}">
                        <button class="menu-button" aria-haspopup="true" aria-expanded="false"${items.length ? '' : ' disabled'}>${escapeHtml(menu.label)}</button>
                        ${items.length ? `<ul class="menu-popup" role="menu" hidden>${items.join('')}</ul>` : ''}
                    </div>`
        }).join('')
        const open = this.#open
        this.#open = -1
        this.#show(open)
    }

    #show(index) {
        this.#open = index
        for (const menu of this.querySelectorAll('.menu')) {
            const isOpen = Number(menu.dataset.index) === index
            menu.querySelector('.menu-button').setAttribute('aria-expanded', String(isOpen))
            menu.querySelector('.menu-popup')?.toggleAttribute('hidden', !isOpen)
        }
    }

    #onClick(event) {
        const item = event.target.closest('[data-action]')
        if (item) {
            this.#show(-1)
            this.dispatchEvent(new CustomEvent('menuaction', {bubbles: true, detail: {action: item.dataset.action}}))
            return
        }
        const menu = event.target.closest('.menu')
        if (menu && event.target.closest('.menu-button')) {
            const index = Number(menu.dataset.index)
            this.#show(this.#open === index ? -1 : index)
        }
    }
}

customElements.define('jsee-menubar', JseeMenubar)
