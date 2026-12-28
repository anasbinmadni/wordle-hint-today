import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import cloudflare from '@astrojs/cloudflare';

export default defineConfig({

site:"https://wordlehinttoday.online",

output:"server",

// One URL per page: /blog/ 301s to /blog (canonical tags match).
trailingSlash:"never",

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