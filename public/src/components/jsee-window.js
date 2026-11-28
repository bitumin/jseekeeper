const MIN_WIDTH = 220
const MIN_HEIGHT = 120
const KEEP_VISIBLE = 60 // Pixels of a window that always stay inside the workspace, so it can be grabbed again.

let topZIndex = 1

/**
 * <jsee-window window-title="Game" x="8" y="8" width="600" height="300"> is a window inside a workspace
 * (its positioned parent): it can be moved by its title bar, resized by its right and bottom edges,
 * minimized to the bottom of the workspace, maximized to fill it and restored. With the `closable`
 * attribute it also has a close button, which hides it; show() brings it back.
 * `height` may be left out for a window as tall as its content.
 *
 * The `state` attribute is "normal", "minimized" or "maximized"; `active` marks the window on top and
 * `sized` one that has a set height.
 * Fires bubbling "windowchange" when its state or activation changes.
 */
export class JseeWindow extends HTMLElement {
    static observedAttributes = ['window-title']

    #title = null
    #minimizeButton = null
    #maximizeButton = null

    connectedCallback() {
        if (this.#title) {
            return
        }
        const content = [...this.childNodes]

        const titleBar = document.createElement('div')
        titleBar.className = 'title-bar'
        titleBar.innerHTML = `
            <div class="title-bar-text"><span class="logo"></span> <span></span></div>
            <div class="title-bar-controls">
                <button data-control="minimize"></button>
                <button data-control="maximize"></button>
                ${this.hasAttribute('closable') ? '<button data-control="close" aria-label="Close"></button>' : ''}
            </div>`
        this.#title = titleBar.querySelector('.title-bar-text > span:last-child')
        this.#title.textContent = this.getAttribute('window-title') ?? ''
        this.#minimizeButton = titleBar.querySelector('[data-control="minimize"]')
        this.#maximizeButton = titleBar.querySelector('[data-control="maximize"]')

        const body = document.createElement('div')
        body.className = 'window-body mdi-body'
        body.append(...content)

        const handles = ['e', 's', 'se'].map(edge => {
            const handle = document.createElement('div')
            handle.className = 'resize-handle'
            handle.dataset.edge = edge
            return handle
        })

        this.classList.add('window', 'mdi-window')
        this.append(titleBar, body, ...handles)
        for (const [attribute, property] of [['x', 'left'], ['y', 'top'], ['width', 'width'], ['height', 'height']]) {
            if (this.hasAttribute(attribute)) {
                this.style[property] = `${Number(this.getAttribute(attribute))}px`
            }
            this.toggleAttribute('sized', this.style.height !== '')
        }
        if (!this.hasAttribute('state')) {
            this.setAttribute('state', 'normal')
        }
        this.#updateControls()

        this.addEventListener('pointerdown', () => this.activate(), true)
        titleBar.addEventListener('pointerdown', event => this.#startDrag(event))
        titleBar.addEventListener('dblclick', event => {
            if (!event.target.closest('button')) {
                this.state === 'normal' ? this.maximize() : this.restore()
            }
        })
        titleBar.addEventListener('click', event => {
            const control = event.target.closest('[data-control]')?.dataset.control
            if (control === 'minimize') {
                this.state === 'minimized' ? this.restore() : this.minimize()
            } else if (control === 'maximize') {
                this.state === 'maximized' ? this.restore() : this.maximize()
            } else if (control === 'close') {
                this.close()
            }
        })
        for (const handle of handles) {
            handle.addEventListener('pointerdown', event => this.#startResize(event, handle.dataset.edge))
        }
    }

    attributeChangedCallback(name, _old, value) {
        if (name === 'window-title' && this.#title) {
            this.#title.textContent = value ?? ''
        }
    }

    get windowTitle() {
        return this.getAttribute('window-title') ?? ''
    }

    set windowTitle(title) {
        this.setAttribute('window-title', title)
    }

    /** @returns {'normal'|'minimized'|'maximized'} */
    get state() {
        return this.getAttribute('state') ?? 'normal'
    }

    minimize() {
        this.#setState('minimized')
    }

    maximize() {
        this.#setState('maximized')
        this.activate()
    }

    restore() {
        this.#setState('normal')
        this.activate()
    }

    /** Hides the window; it keeps its place and size for the next show(). */
    close() {
        this.hidden = true
        this.removeAttribute('active')
        this.#changed()
    }

    /** Shows the window (restoring it when minimized) and brings it to the front. */
    show() {
        this.hidden = false
        if (this.state === 'minimized') {
            this.#setState('normal')
        }
        this.activate()
        this.#changed()
    }

    /** Moves and sizes the window; values that are left out stay as they are. */
    place({x, y, width, height}) {
        const set = (property, value) => {
            if (value !== undefined) {
                this.style[property] = `${Math.round(value)}px`
            }
        }
        set('left', x)
        set('top', y)
        set('width', width)
        set('height', height)
        this.toggleAttribute('sized', this.style.height !== '')
    }

    activate() {
        if (this.hasAttribute('active') && Number(this.style.zIndex) === topZIndex) {
            return
        }
        this.style.zIndex = String(++topZIndex)
        for (const sibling of this.parentElement?.children ?? []) {
            sibling.toggleAttribute('active', sibling === this)
        }
        this.#changed()
    }

    #setState(state) {
        if (state === this.state) {
            return
        }
        this.setAttribute('state', state)
        this.#updateControls()
        this.#changed()
    }

    #updateControls() {
        const {state} = this
        this.#minimizeButton.setAttribute('aria-label', state === 'minimized' ? 'Restore' : 'Minimize')
        this.#maximizeButton.setAttribute('aria-label', state === 'maximized' ? 'Restore' : 'Maximize')
    }

    #changed() {
        this.dispatchEvent(new CustomEvent('windowchange', {bubbles: true}))
    }

    /** Follows the pointer until it is released, calling `move` with how far it travelled. */
    #track(event, move) {
        if (event.button !== 0) {
            return
        }
        event.preventDefault()
        const target = event.currentTarget
        const {clientX, clientY, pointerId} = event
        const onMove = moveEvent => move(moveEvent.clientX - clientX, moveEvent.clientY - clientY)
        const stop = () => {
            target.removeEventListener('pointermove', onMove)
            target.removeEventListener('pointerup', stop)
            target.removeEventListener('pointercancel', stop)
        }
        target.setPointerCapture(pointerId)
        target.addEventListener('pointermove', onMove)
        target.addEventListener('pointerup', stop)
        target.addEventListener('pointercancel', stop)
    }

    #startDrag(event) {
        if (this.state !== 'normal' || event.target.closest('button')) {
            return
        }
        const left = this.offsetLeft
        const top = this.offsetTop
        const workspace = this.parentElement
        this.#track(event, (dx, dy) => {
            const maxLeft = Math.max(workspace.clientWidth, workspace.scrollWidth) - KEEP_VISIBLE
            const maxTop = Math.max(workspace.clientHeight, workspace.scrollHeight) - 24
            this.style.left = `${Math.min(maxLeft, Math.max(KEEP_VISIBLE - this.offsetWidth, left + dx))}px`
            this.style.top = `${Math.min(maxTop, Math.max(0, top + dy))}px`
        })
    }

    #startResize(event, edge) {
        if (this.state !== 'normal') {
            return
        }
        const width = this.offsetWidth
        const height = this.offsetHeight
        this.#track(event, (dx, dy) => {
            if (edge.includes('e')) {
                this.style.width = `${Math.max(MIN_WIDTH, width + dx)}px`
            }
            if (edge.includes('s')) {
                this.style.height = `${Math.max(MIN_HEIGHT, height + dy)}px`
                this.setAttribute('sized', '')
            }
        })
    }
}

customElements.define('jsee-window', JseeWindow)
