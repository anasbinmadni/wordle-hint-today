import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import cloudflare from '@astrojs/cloudflare';

export default defineConfig({

site:"https://wordlehinttoday.online",

output:"server",

// Keep source whitespace: the compressor deleted the newline between text
// and an inline tag ("page</a>has"), gluing words together site-wide.
compressHTML:false,

// One URL per page: /blog/ 301s to /blog (canonical tags match).
trailingSlash:"never",

// Prerendered pages are written as about.html (not about/index.html), so
// the asset layer serves /about and redirects /about/ -> /about, matching
// trailingSlash:"never" and the canonical tags.
build:{ format:"file" },

redirects:{
// Status pinned explicitly (permanent) so it cannot drift with Astro defaults.
"/today-wordle-hint":{ status:301, destination:"/" },
// Duplicate-intent aliases of the homepage: one canonical ("/"), the rest
// 301 to it so the today/hint intent never splits across indexed copies.
// /today-wordle-clue, /today-wordle-answer and /today-wordle-difficulty are
// distinct intents and keep their own self-canonicals (query-free).
"/today":{ status:301, destination:"/" },
"/today-wordle":{ status:301, destination:"/" },
"/wordle-hint-today":{ status:301, destination:"/" },
"/connections":{ status:301, destination:"/connections-hint" },
"/SolverTool":{ status:301, destination:"/wordle-solver" }
},

adapter:cloudflare({

platformProxy:{
enabled:false
},

imageService:"passthrough"

}),

vite:{
plugins:[
tailwindcss()
]
}

});