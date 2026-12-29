/**
 * Inline icons, one family: Lucide (ISC licence, lucide.dev), drawn at
 * stroke-width 1.5 in currentColor so they pick up the text colour.
 * Size them in CSS (width/height on the svg).
 */
const svg = (body: string) =>
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const icons = {
    eye: svg(`<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>`),
    chevronDown: svg(`<path d="m6 9 6 6 6-6"/>`),
    chevronLeft: svg(`<path d="m15 18-6-6 6-6"/>`),
    chevronRight: svg(`<path d="m9 18 6-6-6-6"/>`),
    arrowRight: svg(`<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>`),
    menu: svg(`<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>`),
    lock: svg(`<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`),
    x: svg(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`),
};
