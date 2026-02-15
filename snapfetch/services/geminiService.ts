import { GoogleGenAI } from "@google/genai";
import { VideoMetadata, Platform } from "../types";

// Detect platform purely for UI labeling
const detectPlatform = (url: string): Platform => {
  const u = url.toLowerCase();
  if (/youtube\.com|youtu\.be/.test(u)) return Platform.YOUTUBE;
  if (/facebook\.com|fb\.watch/.test(u)) return Platform.FACEBOOK;
  if (/instagram\.com/.test(u)) return Platform.INSTAGRAM;
  if (/twitter\.com|x\.com/.test(u)) return Platform.TWITTER;
  if (/tiktok\.com/.test(u)) return Platform.TIKTOK;
  if (/vimeo\.com/.test(u)) return Platform.VIMEO;
  return Platform.UNKNOWN;
};

// Helper to clean JSON string from Gemini (removes Markdown code blocks)
const cleanGeminiJson = (text: string): string => {
    if (!text) return "{}";
    // Remove ```json ... ``` wrappers
    let cleaned = text.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
    // Locate the JSON object if there's extra text
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1) {
        cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }
    return cleaned;
};

// Use Gemini to clean up or fetch metadata if the backend returns poor results
const enrichMetadataWithGemini = async (currentMeta: VideoMetadata, originalUrl: string): Promise<VideoMetadata> => {
    if (!process.env.API_KEY) return currentMeta;

    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        // We provide the current title and original URL to Gemini to get a better title/author
        // This is useful for "Instagram Video" or generic filenames
        const prompt = `
          I have a video from this URL: ${originalUrl}.
          The current title is "${currentMeta.title}".
          
          Please generate a clean, human-readable Title and Author name for this video.
          If you cannot determine them, return null for those fields.
          
          Return JSON: { "title": string | null, "author": string | null }
        `;

        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
                responseMimeType: "application/json"
            }
        });
        
        const text = response.text;
        if (!text) return currentMeta;

        // Robust parsing: strip markdown and unexpected chars
        const cleanedText = cleanGeminiJson(text);
        let enhanced;
        try {
            enhanced = JSON.parse(cleanedText);
        } catch (e) {
            console.warn("Gemini JSON parse error:", e);
            return currentMeta;
        }
        
        return {
            ...currentMeta,
            title: enhanced.title || currentMeta.title,
            author: enhanced.author || currentMeta.author
        };

    } catch (e) {
        console.warn("Gemini enrichment failed, using original metadata", e);
        return currentMeta;
    }
};

export const extractMetadata = async (url: string): Promise<VideoMetadata> => {
    if (!url || !url.startsWith('http')) {
        throw new Error("Please enter a valid URL.");
    }

    // Call our Firebase Backend
    // Using /extract endpoint directly mapped in firebase.json
    const apiUrl = `/extract?url=${encodeURIComponent(url)}`;

    try {
        const response = await fetch(apiUrl);
        const text = await response.text();
        
        // Check for common HTTP errors before parsing
        if (response.status === 404) {
             throw new Error("API Endpoint not found (404). Ensure Firebase Hosting Emulator is running on port 5000.");
        }
        if (response.status === 500) {
             // Try to parse JSON error from backend if possible, otherwise throw generic
             try {
                const jsonError = JSON.parse(text);
                throw new Error(jsonError.error || "Internal Server Error");
             } catch {
                throw new Error("Internal Server Error (500). Check backend logs.");
             }
        }

        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            if (text.includes('<!DOCTYPE html>') || text.includes('File not found')) {
                throw new Error("Backend API not reachable. Check firebase.json rewrites.");
            }
            throw new Error(`Invalid JSON response: ${text.substring(0, 50)}...`);
        }

        if (!data.success) {
             const errorMsg = data.error || "Server Busy";
             if (errorMsg.includes('Busy') || errorMsg.includes('unreachable')) {
                 throw new Error("Download servers are currently busy. Please try again in a few seconds.");
             }
             throw new Error(errorMsg);
        }

        // Base metadata from backend
        let metadata: VideoMetadata = {
            success: true,
            title: data.title,
            description: data.description,
            thumbnail: data.thumbnail,
            duration: data.duration || "Unknown",
            author: data.author,
            platform: detectPlatform(url),
            downloads: data.downloads
        };

        // If title is generic or missing, try to enrich with Gemini
        const isGenericTitle = !metadata.title || 
                               metadata.title.includes('basic') || 
                               metadata.title.toLowerCase().includes('video') ||
                               metadata.title === 'Social Video';

        if (isGenericTitle && process.env.API_KEY) {
            metadata = await enrichMetadataWithGemini(metadata, url);
        }

        return metadata;

    } catch (error: any) {
        console.error("Extraction Service Error:", error);
        
        if (error.message.includes('Failed to fetch')) {
             throw new Error("Network error. Unable to connect to backend (Is the Emulator running?).");
        }
        
        throw error;
    }
};