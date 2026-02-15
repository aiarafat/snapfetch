
export enum Platform {
  YOUTUBE = 'YouTube',
  FACEBOOK = 'Facebook',
  INSTAGRAM = 'Instagram',
  TWITTER = 'Twitter',
  TIKTOK = 'TikTok',
  VIMEO = 'Vimeo',
  UNKNOWN = 'Unknown'
}

export interface DownloadFormat {
  quality: string;
  url: string;
  ext: string;
  size?: string; // Approximate file size (e.g., "15 MB")
  requiresProxy: boolean;
}

export interface VideoMetadata {
  success: boolean;
  title: string;
  description?: string;
  thumbnail: string;
  duration: string;
  platform: Platform;
  downloads: DownloadFormat[];
  author?: string; // Added for TikTok/Socials
}

export interface ExtractionResponse {
  success: boolean;
  data?: VideoMetadata;
  error?: string;
}
