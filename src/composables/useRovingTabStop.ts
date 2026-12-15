import { onBeforeUnmount, onMounted, onUpdated, type Ref } from 'vue';

const CONTROLS = 'button, select';
const KEYS = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];

/**
 * Makes a toolbar one tab stop. Tab reaches one control of `container`; the right and
 * left arrows, Home and End move between its controls, around the ends, past a control
 * that is disabled. A control inside `skip` (an open menu) keeps its own keys.
 */
export function useRovingTabStop(container: Readonly<Ref<HTMLElement | null>>, skip: string) {
    let current: HTMLElement | null = null;

    function controls(): HTMLElement[] {
        const root = container.value;
        if (!root) return [];
        return [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter(
            (control) => !control.closest(skip),
        );
    }

    const enabled = (control: HTMLElement): boolean => !(control as HTMLButtonElement).disabled;

    /** Gives the tab stop to `current`, or to the first enabled control when it is gone. */
    function sync(): void {
        const all = controls();
        const live = all.filter(enabled);
        if (!current || !live.includes(current)) current = live[0] ?? null;
        for (const control of all) {
            const value = control === current ? '0' : '-1';
            if (control.getAttribute('tabindex') !== value) control.setAttribute('tabindex', value);
        }
    }

    function focusin(event: FocusEvent): void {
        const target = event.target as HTMLElement;
        if (target === current || !controls().includes(target)) return;
        current = target;
        sync();
    }

    function keydown(event: KeyboardEvent): void {
        if (!KEYS.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
        const live = controls().filter(enabled);
        const index = live.indexOf(event.target as HTMLElement);
        if (index < 0) return;
        const last = live.length - 1;
        const next =
            event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? last
                  : event.key === 'ArrowRight'
                    ? (index + 1) % live.length
                    : (index + last) % live.length;
        const target = live[next];
        if (!target) return;
        event.preventDefault();
        current = target;
        sync();
        target.focus();
    }

    onMounted(() => {
        container.value?.addEventListener('focusin', focusin);
        container.value?.addEventListener('keydown', keydown);
        sync();
    });
    onUpdated(sync);
    onBeforeUnmount(() => {
        container.value?.removeEventListener('focusin', focusin);
        container.value?.removeEventListener('keydown', keydown);
    });
}
