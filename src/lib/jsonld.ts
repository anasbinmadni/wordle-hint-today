/**
 * Serialize data for an inline <script type="application/ld+json"> (or
 * application/json) block. JSON.stringify does not escape "<", so text from
 * an outside source (e.g. NYT Connections category titles in FAQ answers)
 * containing "</script>" could close the tag early. "<", ">" and "&" are
 * written as JSON unicode escapes instead: the JSON value is unchanged for
 * parsers and inert to the HTML parser. U+2028/U+2029 are escaped too.
 */
const LS = new RegExp(String.fromCharCode(0x2028), "g");
const PS = new RegExp(String.fromCharCode(0x2029), "g");
const esc = (hex: string) => "\\u" + hex;

export function jsonLd(data: unknown): string {
    return JSON.stringify(data)
        .replace(/</g, esc("003c"))
        .replace(/>/g, esc("003e"))
        .replace(/&/g, esc("0026"))
        .replace(LS, esc("2028"))
        .replace(PS, esc("2029"));
}
