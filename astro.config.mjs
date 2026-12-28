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