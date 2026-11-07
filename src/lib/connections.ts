/**
 * NYT Connections data layer — mirrors the Wordle layer's pattern:
 * KV cache first (binding WORDLE_CACHE), then the NYT public endpoint
 * https://www.nytimes.com/svc/connections/v2/{date}.json (verified live
 * on 2026-11-07: returns id, print_date, editor and 4 categories of
 * 4 cards each).
 */

const NYT_CONNECTIONS_BASE = "https://www.nytimes.com/svc/connections/v2";

export interface ConnectionsCategory {
    title: string;
    cards: string[];
}

export interface ConnectionsData {
    id: number;
    printDate: string;
    editor: string;
    categories: ConnectionsCategory[];
}

async function getKv(): Promise<any | null> {
    try {
        const { env } = await import("cloudflare:workers");
        return (env as { WORDLE_CACHE?: any }).WORDLE_CACHE ?? null;
    } catch {
        return null;
    }
}

export async function getConnections(date: string): Promise<ConnectionsData | null> {
    try {
        const kv = await getKv();
        const key = `connections-${date}`;

        if (kv) {
            const cached = await kv.get(key, "json");
            if (cached) return cached as ConnectionsData;
        }

        const response = await fetch(`${NYT_CONNECTIONS_BASE}/${date}.json`, {
            headers: {
                "User-Agent": "Mozilla/5.0 (compatible; WordleHintToday.online/1.0)",
            },
        });

        if (!response.ok) return null;

        const raw: any = await response.json();
        if (!raw || !Array.isArray(raw.categories) || raw.categories.length !== 4) return null;

        const data: ConnectionsData = {
            id: raw.id,
            printDate: raw.print_date,
            editor: raw.editor ?? "",
            categories: raw.categories.map((c: any) => ({
                title: String(c.title ?? ""),
                cards: (c.cards ?? []).map((card: any) => String(card.content ?? "")),
            })),
        };

        if (kv) await kv.put(key, JSON.stringify(data));
        return data;
    } catch (error) {
        console.error("Connections Fetch/Cache Error:", error);
        return null;
    }
}
