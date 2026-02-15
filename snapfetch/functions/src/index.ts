import * as functions from "firebase-functions";
import axios from "axios";
import corsLib from "cors";
import * as cheerio from "cheerio";
import { GoogleGenerativeAI } from "@google/generative-ai"; // Corrected package import

const cors = corsLib({ origin: true });

// --- CONFIGURATION ---

const COBALT_INSTANCES = [
  'https://cobalt.slavk.net/api/json',
  'https://api.cobalt.best/api/json',
  'https://co.wuk.sh/api/json',
  'https://cobalt.xy24.eu.org/api/json',
  'https://api.cobalt.tools/api/json'
];

// Initialize Gemini (Ensure you set API_KEY in Firebase environment)
const aiKey = process.env.API_KEY;
const genAI = aiKey ? new GoogleGenerativeAI(aiKey) : null;

const REQUEST_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.5'
};

// --- HELPERS ---

const scrapeLocalMetadata = async (url: string) => {
    try {
        const { data } = await axios.get(url, { 
            headers: REQUEST_HEADERS, 
            timeout: 4000 
        });
        const $ = cheerio.load(data);
        
        const title = $('meta[property="og:title"]').attr('content') || $('title').text();
        const thumbnail = $('meta[property="og:image"]').attr('content');
        const description = $('meta[property="og:description"]').attr('content');
        const siteName = $('meta[property="og:site_name"]').attr('content');
        
        return { title, thumbnail, description, siteName };
    } catch (e) {
        return null;
    }
};

const enrichWithGemini = async (rawTitle: string, url: string, provider: string) => {
    if (!genAI) return null;
    
    try {
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        const prompt = `The video at "${url}" has the raw title: "${rawTitle}" (Source: ${provider}). 
            Clean this up to be a presentable human-readable video title and guess the author/channel name if possible. 
            Return JSON only: { "title": "...", "author": "..." }`;
        
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text().replace(/```json|```/g, "").trim();
        return JSON.parse(text);
    } catch (e) {
        console.warn("Gemini enrichment failed:", e);
        return null;
    }
};

const fetchFromCobalt = async (url: string) => {
    const instances = [...COBALT_INSTANCES].sort(() => Math.random() - 0.5);
    
    for (const instance of instances) {
        try {
            const response = await axios.post(instance, {
                url: url,
                filenamePattern: "basic"
            }, {
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                    'User-Agent': 'SnapFetch-Backend/1.0'
                },
                timeout: 15000 
            });

            const data = response.data;
            if (data && (data.url || data.picker)) {
                return data;
            }
        } catch (e) {
            continue;
        }
    }
    throw new Error("All download servers are busy or unreachable.");
};

// --- SINGLE API ENTRY POINT (Matches firebase.json function name) ---
export const api = functions.https.onRequest(async (req: any, res: any) => {
    return cors(req, res, async () => {
        const path = req.path || '';
        const query = req.query;
        const url = query.url as string;

        // 1. PROXY DOWNLOAD HANDLER
        if (path.includes('proxyDownload')) {
            const targetUrl = url;
            const filename = (query.filename as string) || 'video.mp4';

            if (!targetUrl) return res.status(400).send("Missing URL parameter");

            try {
                const response = await axios({
                    url: targetUrl,
                    method: 'GET',
                    responseType: 'stream',
                    headers: {
                        ...REQUEST_HEADERS,
                        ...(req.headers.range ? { Range: req.headers.range } : {})
                    }
                });

                res.setHeader('Content-Type', response.headers['content-type'] || 'video/mp4');
                res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
                if (response.headers['content-length']) res.setHeader('Content-Length', response.headers['content-length']);
                if (response.headers['content-range']) {
                    res.setHeader('Content-Range', response.headers['content-range']);
                    res.status(206);
                }

                response.data.pipe(res);
            } catch (e: any) {
                console.error("Proxy error:", e.message);
                res.status(500).send("Failed to stream video");
            }
            return;
        }

        // 2. EXTRACTION HANDLER
        if (url) {
            try {
                const [cobaltData, localMeta] = await Promise.allSettled([
                    fetchFromCobalt(url),
                    scrapeLocalMetadata(url)
                ]);

                if (cobaltData.status === 'rejected') {
                    throw new Error(cobaltData.reason?.message || "Failed to process video");
                }

                const data = cobaltData.value;
                const meta = localMeta.status === 'fulfilled' ? localMeta.value : null;

                const downloads: any[] = [];
                if (data.picker) {
                    data.picker.forEach((item: any) => {
                        if (item.type === 'video') {
                            downloads.push({
                                quality: "HD", 
                                url: item.url,
                                ext: "mp4",
                                requiresProxy: true 
                            });
                        }
                    });
                } else if (data.url) {
                    downloads.push({
                        quality: "HD",
                        url: data.url,
                        ext: "mp4",
                        requiresProxy: true
                    });
                }

                if (downloads.length === 0) throw new Error("No video streams found.");

                let title = data.filename || meta?.title || "Social Video";
                let author = meta?.siteName || "Unknown";
                
                // Gemini Enrichment
                if (genAI && (title.includes('social_video') || title.length < 5 || !meta?.title)) {
                   const enriched = await enrichWithGemini(title, url, meta?.siteName || "Unknown");
                   if (enriched) {
                       title = enriched.title || title;
                       author = enriched.author || author;
                   }
                }

                res.json({
                    success: true,
                    title: title,
                    description: meta?.description || "",
                    thumbnail: meta?.thumbnail || data.thumbnail || "",
                    author: author,
                    duration: "Unknown",
                    platform: "Social",
                    downloads: downloads
                });

            } catch (e: any) {
                res.status(500).json({ success: false, error: e.message });
            }
            return;
        }

        res.status(404).json({ success: false, error: "Endpoint not found" });
    });
});