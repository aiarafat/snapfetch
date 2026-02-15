
import { Platform } from './types';

export const SUPPORTED_PLATFORMS = [
  { name: Platform.YOUTUBE, icon: 'fa-youtube', color: 'text-red-600', domain: 'youtube.com' },
  { name: Platform.FACEBOOK, icon: 'fa-facebook', color: 'text-blue-600', domain: 'facebook.com' },
  { name: Platform.INSTAGRAM, icon: 'fa-instagram', color: 'text-pink-600', domain: 'instagram.com' },
  { name: Platform.TWITTER, icon: 'fa-twitter', color: 'text-sky-500', domain: 'twitter.com' },
  { name: Platform.TIKTOK, icon: 'fa-tiktok', color: 'text-black dark:text-white', domain: 'tiktok.com' },
  { name: Platform.VIMEO, icon: 'fa-vimeo-v', color: 'text-blue-400', domain: 'vimeo.com' },
];

export const UI_COLORS = {
  primary: '#00a651', // SaveFrom green
  primaryHover: '#008c44',
  secondary: '#212121',
};
