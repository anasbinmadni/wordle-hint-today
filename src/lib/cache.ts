import { fetchWordle } from "./nyt";

// Per-isolate memo: a single page render (layout + page + archive loops)
// can ask for the same date many times. Answers never change, so a
// process-lifetime memo is safe and keeps NYT/KV traffic minimal.
const memo = new Map<string, any>();

export async function getCachedWordle(
	date:string
){


	if (memo.has(date)) {
		return memo.get(date);
	}

	try {


		let kv:any = null;


		// Cloudflare KV only exists in production
		try {

			const { env } = await import(
				"cloudflare:workers"
			);

			kv = (env as { WORDLE_CACHE?: any }).WORDLE_CACHE;


		}
		catch{

			console.log(
				"Local mode: KV unavailable"
			);

		}



		// Check KV cache

		if(kv){


			const cached =
			await kv.get(
				date,
				"json"
			);



			if(cached){

				console.log(
					"KV Cache HIT"
				);

				memo.set(date, cached);
				return cached;

			}

		}



		// Fetch from NYT

		const data =
		await fetchWordle(date);



		// Save to KV

		if(kv && data){


			await kv.put(

				date,

				JSON.stringify(data)

			);


			console.log(
				"Saved to KV"
			);

		}



		if (data) memo.set(date, data);
		return data;



	}

	catch(error){


		console.error(
			"Wordle Cache Error:",
			error
		);



		return null;


	}



}