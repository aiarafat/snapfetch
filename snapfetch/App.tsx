
import React, { useState } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import VideoResult from './components/VideoResult';
import { extractMetadata } from './services/geminiService';
import { VideoMetadata } from './types';

const App: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [videoData, setVideoData] = useState<VideoMetadata | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (url: string) => {
    setLoading(true);
    setError(null);
    setVideoData(null);

    try {
      const data = await extractMetadata(url);
      setVideoData(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Something went wrong while fetching the video details.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadError = (msg: string) => {
     setError(msg);
     window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearError = () => setError(null);

  // Dynamic troubleshooting tips based on error context
  const getTroubleshootingTips = (errorMsg: string) => {
    const lowerMsg = errorMsg.toLowerCase();
    const isNetworkError = lowerMsg.includes('network') || lowerMsg.includes('fetch') || lowerMsg.includes('blocked');
    
    if (isNetworkError) {
      return [
        { 
          icon: 'fa-ban', 
          title: 'Disable AdBlock', 
          desc: 'Ad blockers often mistakenly block our API requests. Try pausing your ad blocker and retrying.' 
        },
        { 
          icon: 'fa-wifi', 
          title: 'Check Connection', 
          desc: 'Ensure you have a stable internet connection. Some APIs may be unreachable from restricted networks.' 
        },
        { 
          icon: 'fa-globe', 
          title: 'Try VPN', 
          desc: 'Your region might be restricted by the source platform (e.g. TikTok/Facebook). A VPN might help.' 
        }
      ];
    }
    
    // Default / Extraction Errors
    return [
      { 
        icon: 'fa-lock', 
        title: 'Check Privacy', 
        desc: 'The video must be Public. We cannot access Private, Friends-Only, or Age-Restricted content.' 
      },
      { 
        icon: 'fa-link', 
        title: 'Verify URL', 
        desc: 'Ensure the link is complete and from a supported platform (YouTube, Facebook, Instagram, etc.).' 
      },
      { 
        icon: 'fa-server', 
        title: 'Server Busy', 
        desc: 'The download servers might be overloaded. Please wait a moment and try again.' 
      }
    ];
  };

  const activeTips = error ? getTroubleshootingTips(error) : [];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-gray-950 transition-colors duration-300">
      <Navbar />
      
      <main className="flex-grow">
        <Hero onSearch={handleSearch} isLoading={loading} />

        {error && (
          <div className="max-w-4xl mx-auto mt-8 px-6 animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="bg-white dark:bg-gray-800 border border-red-100 dark:border-red-900/30 rounded-3xl shadow-xl overflow-hidden">
              <div className="bg-red-50 dark:bg-red-900/20 px-6 py-4 flex items-center justify-between border-b border-red-100 dark:border-red-900/30">
                <div className="flex items-center text-red-700 dark:text-red-400">
                  <div className="bg-white dark:bg-red-900/40 p-2 rounded-full shadow-sm mr-3 border border-red-100 dark:border-transparent">
                    <i className="fas fa-exclamation text-lg w-5 h-5 flex items-center justify-center"></i>
                  </div>
                  <h3 className="font-bold text-lg">Unable to Process</h3>
                </div>
                <button 
                  onClick={clearError}
                  className="text-red-400 hover:text-red-600 dark:hover:text-red-300 transition-colors p-2"
                  aria-label="Close error message"
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              
              <div className="p-6 md:p-8">
                <div className="mb-8">
                  <p className="text-gray-800 dark:text-gray-200 font-semibold text-lg mb-2">Error Details:</p>
                  <p className="text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 p-4 rounded-xl font-mono text-sm break-words">
                    {error}
                  </p>
                </div>
                
                <div>
                  <h4 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4 flex items-center">
                    <i className="fas fa-tools mr-2"></i> Troubleshooting Guide
                  </h4>
                  <div className="grid md:grid-cols-3 gap-4">
                    {activeTips.map((tip, idx) => (
                      <div key={idx} className="bg-gray-50 dark:bg-gray-700/30 p-4 rounded-xl border border-gray-100 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition-colors">
                        <div className="text-[#00a651] mb-2 text-xl">
                          <i className={`fas ${tip.icon}`}></i>
                        </div>
                        <h5 className="font-bold text-gray-800 dark:text-gray-200 text-sm mb-1">{tip.title}</h5>
                        <p className="text-gray-500 dark:text-gray-400 text-xs leading-relaxed">{tip.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
                
                <div className="mt-8 flex justify-center">
                  <button 
                    onClick={() => {
                      const heroInput = document.querySelector('input');
                      if (heroInput) {
                        heroInput.focus();
                        heroInput.select();
                      }
                      clearError();
                    }}
                    className="group px-8 py-3 bg-gray-900 dark:bg-white hover:bg-black dark:hover:bg-gray-100 text-white dark:text-gray-900 font-bold rounded-full transition-all shadow-lg hover:shadow-xl active:scale-95 flex items-center"
                  >
                    <i className="fas fa-redo mr-2 text-sm group-hover:rotate-180 transition-transform duration-500"></i>
                    Try Another Link
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {videoData && <VideoResult data={videoData} onError={handleDownloadError} />}

        {/* Informational Section */}
        {!videoData && !loading && !error && (
          <div className="max-w-4xl mx-auto py-16 px-6 grid md:grid-cols-3 gap-12 text-center">
            <div>
              <div className="w-16 h-16 bg-[#00a651]/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <i className="fas fa-bolt text-[#00a651] text-2xl"></i>
              </div>
              <h3 className="text-xl font-bold mb-3 dark:text-white">Ultra Fast</h3>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">Processing starts as soon as you paste the link. No waiting around.</p>
            </div>
            <div>
              <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <i className="fas fa-shield-halved text-blue-500 text-2xl"></i>
              </div>
              <h3 className="text-xl font-bold mb-3 dark:text-white">Safe & Secure</h3>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">We don't store your personal data. All connections are SSL encrypted.</p>
            </div>
            <div>
              <div className="w-16 h-16 bg-purple-50 dark:bg-purple-900/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <i className="fas fa-infinity text-purple-500 text-2xl"></i>
              </div>
              <h3 className="text-xl font-bold mb-3 dark:text-white">Unlimited</h3>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">Download as many videos as you want without any restrictions or caps.</p>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 py-12 px-6 transition-colors duration-300">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center mb-10">
            <div className="flex items-center space-x-2 mb-6 md:mb-0">
              <div className="bg-[#00a651] p-1.5 rounded-lg">
                <i className="fas fa-download text-white text-lg"></i>
              </div>
              <span className="text-xl font-bold text-gray-800 dark:text-white">
                Snap<span className="text-[#00a651]">Fetch</span>
              </span>
            </div>
            <div className="flex space-x-8 text-gray-500 dark:text-gray-400 font-medium text-sm">
              <a href="#" className="hover:text-[#00a651] dark:hover:text-[#00a651]">Terms of Service</a>
              <a href="#" className="hover:text-[#00a651] dark:hover:text-[#00a651]">Privacy Policy</a>
              <a href="#" className="hover:text-[#00a651] dark:hover:text-[#00a651]">DMCA</a>
              <a href="#" className="hover:text-[#00a651] dark:hover:text-[#00a651]">Contact Us</a>
            </div>
          </div>
          <div className="text-center text-gray-400 dark:text-gray-600 text-xs border-t border-gray-100 dark:border-gray-800 pt-8">
            <p className="mb-2">© 2024 SnapFetch Video Downloader. Educational purposes only.</p>
            <p>Disclaimer: SnapFetch does not host any pirated content. Users are responsible for ensuring they have the right to download the content.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
