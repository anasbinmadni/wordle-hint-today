/**
 * Inline icons, one family: Lucide (ISC license, lucide.dev), drawn at
 * stroke-width 1.5 in currentColor so they pick up the text color.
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
    bookOpen: svg(`<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>`),
    shapes: svg(`<circle cx="7" cy="7" r="3.5"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M17.5 3.5 21 10.5h-7z"/>`),
    firstLetter: svg(`<path d="M3 5v14"/><path d="m9 6 6 6-6 6"/>`),
    lastLetter: svg(`<path d="m9 6 6 6-6 6"/><path d="M21 5v14"/>`),
    layoutGrid: svg(`<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>`),
    x: svg(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`),
    check: svg(`<path d="M20 6 9 17l-5-5"/>`),
    share: svg(`<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>`),
};
