
/**
 * BACKEND PRODUCTION CODE (Firebase Cloud Functions - Node.js 18)
 * Path: functions/src/index.ts
 */

import * as functions from "firebase-functions";
import ytdl from "ytdl-core";
import axios from "axios";
import * as cheerio from "cheerio";
import corsLib from "cors";

const cors = corsLib({ origin: true });

// --- UTILITIES ---

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36';
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1';

const getPlatformConfig = (url: string) => {
  const u = url.toLowerCase();
  
  if (u.includes('tiktok.com') || u.includes('tiktokcdn') || u.includes('tiktokv') || u.includes('muscdn')) {
    return { userAgent: MOBILE_UA, referer: 'https://www.tiktok.com/' };
  }
  if (u.includes('instagram.com') || u.includes('cdninstagram')) {
    return { userAgent: DESKTOP_UA, referer: 'https://www.instagram.com/' };
  }
  if (u.includes('facebook.com') || u.includes('fbcdn.net') || u.includes('fb.watch')) {
     return { userAgent: DESKTOP_UA, referer: 'https://www.facebook.com/' };
  }
  if (u.includes('youtube.com') || u.includes('youtu.be') || u.includes('googlevideo')) {
      return { userAgent: DESKTOP_UA, referer: 'https://www.youtube.com/' };
  }
  return { userAgent: DESKTOP_UA, referer: undefined };
};

const getAxiosConfig = (url: string = '') => {
  const { userAgent, referer } = getPlatformConfig(url);
  const headers: any = {
      'User-Agent': userAgent,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Upgrade-Insecure-Requests': '1'
  };
  if (referer) headers['Referer'] = referer;

  return { headers, timeout: 30000, maxRedirects: 5 };
};

const getProxyConfig = (url: string, range?: string) => {
    const { userAgent, referer } = getPlatformConfig(url);
    const headers: any = {
        'User-Agent': userAgent,
        'Accept': '*/*',
        'Accept-Encoding': 'identity;q=1, *;q=0',
        'Connection': 'keep-alive'
    };
    if (referer) headers['Referer'] = referer;
    if (range) headers['Range'] = range;

    return {
        headers,
        timeout: 60000,
        responseType: 'stream' as const,
        validateStatus: (status: number) => status < 400 || status === 206
    };
};

const formatSize = (bytes: number | string | undefined | null) => {
  if (!bytes) return undefined;
  const b = typeof bytes === 'string' ? parseInt(bytes) : bytes;
  if (isNaN(b) || b === 0) return undefined;
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return parseFloat((b / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatDuration = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
};

const parseIsoDuration = (duration: string) => {
    if (!duration) return "0:00";
    const match = duration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
    if (!match) return "0:00";
    const h = parseInt(match[1]) || 0;
    const m = parseInt(match[2]) || 0;
    const s = parseInt(match[3]) || 0;
    return formatDuration(h * 3600 + m * 60 + s);
};

// --- GENERIC SCRAPER (Fallback) ---
const scrapeMetadata = ($: cheerio.CheerioAPI) => {
    // Standard OG tags
    const ogTitle = $('meta[property="og:title"]').attr('content');
    const ogDesc = $('meta[property="og:description"]').attr('content');
    const ogImage = $('meta[property="og:image"]').attr('content');
    
    // Twitter Card tags
    const twTitle = $('meta[name="twitter:title"]').attr('content');
    const twDesc = $('meta[name="twitter:description"]').attr('content');
    const twImage = $('meta[name="twitter:image"]').attr('content');

    // JSON-LD
    let jsonLdTitle, jsonLdThumb, jsonLdDuration;
    $('script[type="application/ld+json"]').each((i, el) => {
        try {
            const json = JSON.parse($(el).html() || '{}');
            if (json['@type'] === 'VideoObject' || json['@type'] === 'SocialMediaPosting') {
                jsonLdTitle = json.name || json.headline;
                jsonLdThumb = json.thumbnailUrl || (Array.isArray(json.thumbnail) ? json.thumbnail[0] : json.thumbnail);
                if (json.duration) jsonLdDuration = parseIsoDuration(json.duration);
            }
        } catch(e) {}
    });

    return {
        title: jsonLdTitle || ogTitle || twTitle || $('title').text() || "Unknown Video",
        description: ogDesc || twDesc || "",
        thumbnail: jsonLdThumb || ogImage || twImage || "",
        duration: jsonLdDuration || "Unknown"
    };
};

// --- EXTRACTORS ---

const extractTikTok = async (url: string) => {
  try {
    const config = getAxiosConfig(url); 
    const { data } = await axios.get(url, config);
    const $ = cheerio.load(data);
    const meta = scrapeMetadata($);
    
    let videoUrl = $('meta[property="og:video"]').attr('content') || $('meta[property="og:video:url"]').attr('content');
    let title = meta.title;
    let description = meta.description;
    let thumbnail = meta.thumbnail;
    let author = $('meta[name="author"]').attr('content') || "";
    let duration = meta.duration;
    let videoSize: number | undefined = undefined;

    // Method 1: SIGI_STATE
    const scriptData = data.match(/<script id="SIGI_STATE" type="application\/json">([^<]+)<\/script>/);
    if (scriptData) {
      try {
        const json = JSON.parse(scriptData[1]);
        const itemModule = json.ItemModule || {};
        const videoId = Object.keys(itemModule)[0];
        const videoData = itemModule[videoId];
        if (videoData) {
          videoUrl = videoData.video?.downloadAddr || videoData.video?.playAddr || videoUrl;
          title = videoData.desc || title;
          thumbnail = videoData.video?.cover || thumbnail;
          author = videoData.author || videoData.nickname || author;
          if (videoData.video?.size) videoSize = parseInt(videoData.video.size);
          if (videoData.video?.duration) duration = formatDuration(parseInt(videoData.video.duration));
        }
      } catch (e) {}
    }

    // Method 2: Universal Data
    if (!videoUrl || videoUrl.length < 10) {
        const universalData = data.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">([^<]+)<\/script>/);
        if (universalData) {
            try {
                const json = JSON.parse(universalData[1]);
                const v = json.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
                if (v) {
                    videoUrl = v.video?.downloadAddr || v.video?.playAddr || videoUrl;
                    title = v.desc || title;
                    thumbnail = v.video?.cover || thumbnail;
                    author = v.author?.nickname || author;
                    if (v.video?.size) videoSize = parseInt(v.video.size);
                    if (v.video?.duration) duration = formatDuration(parseInt(v.video.duration));
                }
            } catch (e) {}
        }
    }

    if (!videoUrl) throw new Error("Could not extract TikTok video link.");

    return {
      title: title.split('#')[0].trim() || "TikTok Video",
      description,
      thumbnail,
      duration,
      platform: "TikTok",
      author,
      downloads: [{ 
        quality: "HD", url: videoUrl, ext: "mp4", requiresProxy: true, size: formatSize(videoSize) 
      }]
    };
  } catch (error) {
    throw error;
  }
};

const extractVimeo = async (url: string) => {
  try {
    const vimeoIdMatch = url.match(/vimeo\.com\/(\d+)/);
    if (!vimeoIdMatch) throw new Error("Invalid Vimeo URL");
    const videoId = vimeoIdMatch[1];
    
    const configAxios = getAxiosConfig(url);
    configAxios.headers['Referer'] = 'https://vimeo.com/';
    const { data } = await axios.get(`https://player.vimeo.com/video/${videoId}/config`, configAxios);
    
    if (!data.request?.files?.progressive) throw new Error("No downloadable video files found.");

    const files = data.request.files.progressive;
    files.sort((a: any, b: any) => (b.width || 0) - (a.width || 0));

    const downloads = files.map((f: any) => ({
      quality: `${f.quality || f.height}p`,
      url: f.url,
      ext: "mp4",
      size: formatSize(f.size),
      requiresProxy: false
    }));

    return {
      title: data.video.title || "Vimeo Video",
      description: data.video.description || "",
      thumbnail: data.video.thumbs['640'] || data.video.thumbs.base || "",
      duration: formatDuration(data.video.duration),
      platform: "Vimeo",
      author: data.video.owner?.name,
      downloads
    };
  } catch (error) {
    throw error;
  }
};

const extractFacebook = async (url: string) => {
  try {
    const { data } = await axios.get(url, getAxiosConfig(url));
    const $ = cheerio.load(data);
    const meta = scrapeMetadata($);
    
    const hd = (data.match(/"browser_native_hd_url":"([^"]+)"/) || data.match(/hd_src:"([^"]+)"/))?.[1]?.replace(/\\/g, '');
    const sd = (data.match(/"browser_native_sd_url":"([^"]+)"/) || data.match(/sd_src:"([^"]+)"/))?.[1]?.replace(/\\/g, '');
    
    let videoUrl = hd || sd || $('meta[property="og:video"]').attr('content') || $('meta[property="og:video:secure_url"]').attr('content');
    if (!videoUrl) throw new Error("Could not find video source.");

    const downloads = [];
    if (hd) downloads.push({ quality: "720p (HD)", url: hd, ext: "mp4", requiresProxy: true });
    if (sd) downloads.push({ quality: "360p (SD)", url: sd, ext: "mp4", requiresProxy: true });
    if (downloads.length === 0) downloads.push({ quality: "Standard", url: videoUrl, ext: "mp4", requiresProxy: true });

    return { 
      title: meta.title || "Facebook Video", 
      description: meta.description,
      thumbnail: meta.thumbnail, 
      duration: meta.duration, 
      platform: "Facebook", 
      downloads 
    };
  } catch (error) {
    throw error;
  }
};

const extractInstagram = async (url: string) => {
  try {
    if (url.includes('/stories/')) throw new Error("Stories not supported.");
    const cleanUrl = url.split('?')[0].replace(/\/$/, '');
    const { data } = await axios.get(cleanUrl, getAxiosConfig(url));
    const $ = cheerio.load(data);
    const meta = scrapeMetadata($);
    
    let videoUrl = $('meta[property="og:video"]').attr('content') || $('meta[property="og:video:secure_url"]').attr('content');
    
    // Script Logic Fallback
    if (!videoUrl) {
        const videoMatches = data.match(/"video_url":"([^"]+)"/g);
        if (videoMatches) {
            for (const match of videoMatches) {
                const decoded = match.split('":"')[1].replace(/"$/, '').replace(/\\u0026/g, '&').replace(/\\/g, '');
                if (decoded.startsWith('http')) { videoUrl = decoded; break; }
            }
        }
    }

    if (!videoUrl) throw new Error("Could not extract Instagram video. Private account?");
    
    let title = meta.title;
    if (title.includes("Instagram")) {
         const match = title.match(/Instagram: "(.+)"/);
         title = match ? match[1] : "Instagram Video";
    }

    return {
      title: title.substring(0, 100),
      description: meta.description,
      thumbnail: meta.thumbnail,
      duration: meta.duration,
      platform: "Instagram",
      downloads: [{ quality: "HD", url: videoUrl, ext: "mp4", requiresProxy: true }]
    };
  } catch (error) {
    throw error;
  }
};

const extractTwitter = async (url: string) => {
  try {
    const tweetId = url.split('/').pop()?.split('?')[0];
    const { data } = await axios.get(`https://api.vxtwitter.com/status/${tweetId}`, getAxiosConfig(url));

    if (!data.video_url) throw new Error("No video found in tweet.");

    return {
      title: data.text ? data.text.substring(0, 50) + "..." : "Twitter Video",
      description: data.text,
      thumbnail: data.thumbnail_url || "",
      duration: "Unknown",
      platform: "Twitter",
      downloads: [{ quality: "HD", url: data.video_url, ext: "mp4", requiresProxy: true }]
    };
  } catch (error) {
    throw error;
  }
};

export const api = functions.https.onRequest(async (req: any, res: any) => {
  return cors(req, res, async () => {
    // In Firebase Functions, req.path will include the full path from the rewrite.
    // e.g., /api/proxyDownload -> req.path = /api/proxyDownload (or just /proxyDownload depending on hosting config)
    // We check for 'proxyDownload' in the path or URL.
    const query = req.query;
    const path = req.path || '';
    const requestUrl = req.url || '';
    
    // --- ROUTER ---
    
    // 1. PROXY HANDLER (Updated to be more robust)
    if (path.includes('/proxyDownload') || requestUrl.includes('/proxyDownload')) {
      const targetUrl = query.url as string; 
      if (!targetUrl) return res.status(400).send("No URL provided");
      
      try {
        const proxyConfig = getProxyConfig(targetUrl, req.headers.range);
        let response;
        try {
            response = await axios({ url: targetUrl, method: 'GET', ...proxyConfig });
        } catch(e: any) {
             // Handle 403/401 by retrying without Referer (common anti-hotlink protection)
             if (e.response?.status === 403 || e.response?.status === 401) {
                 const retryHeaders = { ...proxyConfig.headers };
                 delete retryHeaders['Referer'];
                 response = await axios({ url: targetUrl, method: 'GET', ...proxyConfig, headers: retryHeaders });
             } else throw e;
        }

        // Forward headers
        res.setHeader('Content-Type', response.headers['content-type'] || 'video/mp4');
        const filename = query.filename || 'video.mp4';
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename as string)}"`);
        
        if (response.headers['content-length']) {
            res.setHeader('Content-Length', response.headers['content-length']);
        }
        
        // Pipe the stream
        res.status(response.status);
        response.data.pipe(res);
        return;
      } catch (e: any) {
        console.error("Proxy Download Error:", e.message);
        return res.status(e.response?.status || 500).send("Failed to proxy download: " + e.message);
      }
    }

    // 2. EXTRACTION HANDLER
    // Matches /extract OR /getVideoMetadata OR if 'url' query param is present on root
    const isExtractRoute = path.includes('/extract') || path.includes('/getVideoMetadata') || (query.url && !path.includes('/proxyDownload'));

    if (isExtractRoute) {
        const url = query.url as string;
        if (!url) return res.status(400).json({ success: false, error: "URL missing" });

        try {
            let result;
            if (ytdl.validateURL(url)) {
                const info = await ytdl.getInfo(url);
                const formats = info.formats.filter(f => f.hasVideo && f.container === 'mp4');
                const downloads = formats.map(f => ({
                    quality: f.qualityLabel || 'Unknown',
                    url: f.url,
                    ext: 'mp4',
                    requiresProxy: true,
                    size: formatSize(f.contentLength)
                })).slice(0, 4); 

                result = {
                    title: info.videoDetails.title,
                    thumbnail: info.videoDetails.thumbnails.pop()?.url,
                    duration: formatDuration(parseInt(info.videoDetails.lengthSeconds)),
                    platform: "YouTube",
                    downloads
                };
            }
            else if (url.includes('facebook')) result = await extractFacebook(url);
            else if (url.includes('instagram')) result = await extractInstagram(url);
            else if (url.includes('twitter') || url.includes('x.com')) result = await extractTwitter(url);
            else if (url.includes('tiktok')) result = await extractTikTok(url);
            else if (url.includes('vimeo')) result = await extractVimeo(url);
            else throw new Error("Platform not supported");

            return res.status(200).json({ success: true, ...result });
        } catch (e: any) {
            console.error(`Extraction Error for ${url}:`, e);
            return res.status(500).json({ success: false, error: e.message });
        }
    }

    // 3. 404 FALLBACK
    return res.status(404).json({ success: false, error: "Endpoint not found", path: path });
  });
});

// Existing api export...
export const proxyDownload = functions.https.onRequest(async (req: any, res: any) => {
  return cors(req, res, async () => {
    const targetUrl = req.query.url as string;
    if (!targetUrl) return res.status(400).send("URL missing");

    try {
      const config = getProxyConfig(targetUrl, req.headers.range as string);
      const response = await axios({ url: targetUrl, method: 'GET', ...config });

      res.setHeader('Content-Type', response.headers['content-type'] || 'video/mp4');
      res.setHeader('Content-Disposition', 'attachment; filename="video.mp4"');
      
      response.data.pipe(res);
    } catch (e: any) {
      res.status(500).send("Proxy failed");
    }
  });
});