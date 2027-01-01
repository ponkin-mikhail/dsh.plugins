/**
 * Composer keyboard remapping for DSH:
 * - Enter: insert a line break
 * - Ctrl+Enter: submit with Steer while the agent is busy
 * - Shift+Enter: submit with Queue while the agent is busy
 *
 * The listener runs in the window capture phase, before the composer's
 * Lexical keymap, and re-dispatches an equivalent native-gesture event
 * (synthetic Shift+Enter for a line break, or the plain/accelerated Enter
 * gesture DSH needs for the requested delivery mode).
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-enter-shift-queue',
  factory() {
    const REMAPPED = new WeakSet()

    return {
      inject: [],
      apply(ctx) {
        // Live "busy Enter" preference of the built-in conversation plugin.
        // DSH defaults to queue; the plugin adapts its synthetic gesture so the
        // requested mapping holds whichever value the user has configured.
        let preference = 'queue'

        ctx.inject(['configForms'], (scope) => {
          let form
          try {
            form = scope.configForms.get('ui-conversation')
          } catch (error) {
            console.warn('[enter-shift-queue] busy-Enter preference unavailable:', error)
            return
          }
          const adopt = () => {
            try {
              const value = form.getSnapshot().value
              preference = value && value.busyEnter === 'steer' ? 'steer' : 'queue'
            } catch {
              preference = 'queue'
            }
          }
          adopt()
          scope.effect(() => form.subscribe(adopt), 'enter-shift-queue: busy-Enter preference')
        })

        function dismissSuggestions(sessionId) {
          if (!sessionId) return
          try {
            const sessions = ctx.get('sessions')
            const triggers = ctx.get('inputTriggers')
            if (sessions === undefined || triggers === undefined) return
            const binding = sessions.binding(sessionId)
            if (binding === undefined) return
            const controller = triggers.sessionOf(binding.ctx)
            if (controller.menu.getSnapshot().open) controller.dismiss()
          } catch (error) {
            console.warn('[enter-shift-queue] could not dismiss the suggestion menu:', error)
          }
        }

        function isEmptyDraft(sessionId) {
          if (!sessionId) return false
          try {
            const conversation = ctx.get('conversation')
            const input = conversation && conversation.input
            if (!input || typeof input.shell !== 'function') return false
            const state = input.shell(sessionId).snapshot
            if (state === undefined || state === null) return false
            return String(state.draft ?? '').trim() === ''
              && (state.attachmentIds?.length ?? 0) === 0
          } catch (error) {
            console.warn('[enter-shift-queue] could not read the draft state:', error)
            return false
          }
        }

        function dispatchEnter(host, options) {
          const event = new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
            composed: true,
            shiftKey: options.shift === true,
            // Accelerated Enter: DSH recognizes Ctrl or Cmd as the primary modifier.
            ctrlKey: options.accelerated === true,
            metaKey: false,
            altKey: false,
            repeat: options.repeat === true,
          })
          if (event.keyCode !== 13) Object.defineProperty(event, 'keyCode', { value: 13 })
          if (event.which !== 13) Object.defineProperty(event, 'which', { value: 13 })
          REMAPPED.add(event)
          host.dispatchEvent(event)
        }

        function onKeyDown(event) {
          if (event.key !== 'Enter') return
          if (REMAPPED.has(event)) return
          if (event.defaultPrevented) return
          if (event.isComposing || event.keyCode === 229) return
          if (event.altKey || (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph'))) return
          if (event.metaKey && event.ctrlKey) return
          if (event.shiftKey && (event.ctrlKey || event.metaKey)) return

          const target = event.target
          if (!(target instanceof Element)) return
          const host = target.closest('[contenteditable="true"]')
          if (host === null || host === undefined) return
          const card = host.closest('[data-composer-card]')
          if (card === null || card === undefined) return
          if (host.closest('[data-composer-composing]') !== null) return

          const primary = event.ctrlKey || event.metaKey
          const isSteer = primary && !event.shiftKey
          const isNewline = !primary && !event.shiftKey

          event.preventDefault()
          event.stopImmediatePropagation()

          const sessionId = card.getAttribute('data-composer-session') || undefined
          dismissSuggestions(sessionId)

          if (isNewline) {
            dispatchEnter(host, { shift: true, repeat: event.repeat })
            return
          }
          const desired = isSteer ? 'steer' : 'queue'
          // DSH's keymap resolves the plain gesture to the configured preference
          // and the accelerated gesture to its complement (on a non-empty draft).
          // On an empty draft accelerated Enter instead steers the queued
          // messages when available, and every other empty submit is a no-op.
          // Choose the empty-draft gesture directly so Ctrl+Enter always steers
          // the queue and Shift+Enter never does, whichever preference is set.
          const accelerated = isEmptyDraft(sessionId) ? isSteer : desired !== preference
          dispatchEnter(host, { accelerated, repeat: event.repeat })
        }

        ctx.effect(() => {
          window.addEventListener('keydown', onKeyDown, true)
          return () => { window.removeEventListener('keydown', onKeyDown, true) }
        }, 'enter-shift-queue: composer key listener')
      },
    }
  },
})
