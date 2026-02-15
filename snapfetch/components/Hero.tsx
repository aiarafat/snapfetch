
import React, { useState } from 'react';
import { SUPPORTED_PLATFORMS } from '../constants';

interface HeroProps {
  onSearch: (url: string) => void;
  isLoading: boolean;
}

const Hero: React.FC<HeroProps> = ({ onSearch, isLoading }) => {
  const [url, setUrl] = useState('');
  const [pasteError, setPasteError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim()) {
      onSearch(url.trim());
    }
  };

  const handlePaste = async () => {
    setPasteError(false);
    setErrorMessage('');
    
    // Check if Clipboard API exists
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      showError('Clipboard API unavailable. Use Ctrl+V');
      return;
    }

    try {
      // Ensure the window has focus, as some browsers require this for clipboard access
      if (document.hasFocus && !document.hasFocus()) {
        window.focus();
      }

      // Direct attempt to read from clipboard
      const text = await navigator.clipboard.readText();
      
      if (text) {
        setUrl(text.trim());
      } else {
        showError('Clipboard is empty');
      }
    } catch (err: any) {
      console.error('Clipboard read failed:', err);
      
      // Identify specific permission or sandbox restrictions
      const isPermissionError = 
        err.name === 'NotAllowedError' || 
        err.message?.toLowerCase().includes('not allowed') ||
        err.message?.toLowerCase().includes('denied');

      if (isPermissionError) {
        showError('Paste blocked by browser. Use Ctrl+V');
      } else {
        showError('Could not read clipboard. Use Ctrl+V');
      }
    }
  };

  const showError = (msg: string) => {
    setPasteError(true);
    setErrorMessage(msg);
    setTimeout(() => {
      setPasteError(false);
      setErrorMessage('');
    }, 4000);
  };

  return (
    <div className="bg-white dark:bg-gray-900 py-12 md:py-20 px-6 border-b border-gray-100 dark:border-gray-800 transition-colors duration-300">
      <div className="max-w-4xl mx-auto text-center">
        <h1 className="text-3xl md:text-5xl font-extrabold text-gray-900 dark:text-white mb-6">
          The Fastest Online <span className="text-[#00a651]">Video Downloader</span>
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg md:text-xl mb-10 max-w-2xl mx-auto">
          Download videos from YouTube, Instagram, Facebook, TikTok, and more for free in high quality.
        </p>

        <form onSubmit={handleSubmit} className="relative group max-w-3xl mx-auto mb-8">
          <div className="flex flex-col md:flex-row shadow-2xl rounded-2xl overflow-hidden border-4 border-transparent focus-within:border-[#00a651]/20 transition-all duration-300 bg-white dark:bg-gray-800">
            <div className="relative flex-1 flex items-center px-4 bg-gray-50 dark:bg-gray-700 border-b md:border-b-0 md:border-r border-gray-200 dark:border-gray-600">
              <i className="fas fa-link text-gray-400 dark:text-gray-500 mr-3"></i>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste your video link here..."
                className="w-full py-4 md:py-5 bg-transparent outline-none text-gray-700 dark:text-gray-100 font-medium placeholder:text-gray-400 dark:placeholder:text-gray-500"
                required
              />
              {url && (
                <button 
                  type="button"
                  onClick={() => setUrl('')}
                  className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 px-2"
                >
                  <i className="fas fa-times"></i>
                </button>
              )}
            </div>
            
            <button
              type="submit"
              disabled={isLoading}
              className={`px-10 py-4 md:py-5 bg-[#00a651] hover:bg-[#008c44] text-white font-bold text-lg transition-all flex items-center justify-center min-w-[180px] ${isLoading ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              {isLoading ? (
                <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : (
                <>
                  Download
                  <i className="fas fa-arrow-right ml-2"></i>
                </>
              )}
            </button>
          </div>
          
          <div className="flex flex-col items-center">
            <button 
              type="button"
              onClick={handlePaste}
              className={`mt-4 font-semibold text-sm transition-all duration-300 flex items-center justify-center mx-auto px-4 py-2 rounded-full ${pasteError ? 'text-red-500 bg-red-50 dark:bg-red-900/20 scale-105' : 'text-[#00a651] hover:bg-[#00a651]/5 dark:hover:bg-[#00a651]/10'}`}
            >
              <i className={`fas ${pasteError ? 'fa-exclamation-triangle' : 'fa-paste'} mr-2`}></i> 
              {pasteError ? errorMessage : 'Paste from Clipboard'}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap justify-center gap-6 md:gap-10 mt-12 opacity-80">
          {SUPPORTED_PLATFORMS.map((platform) => (
            <div key={platform.name} className="flex items-center space-x-2 grayscale hover:grayscale-0 transition-all cursor-default group">
              <i className={`fab ${platform.icon} ${platform.color} text-2xl`}></i>
              <span className="text-gray-600 dark:text-gray-400 font-medium group-hover:text-gray-900 dark:group-hover:text-gray-200">{platform.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Hero;
