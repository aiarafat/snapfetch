
import React, { useState } from 'react';
import { VideoMetadata, DownloadFormat } from '../types';

interface VideoResultProps {
  data: VideoMetadata;
  onError?: (msg: string) => void;
}

interface DownloadStatus {
  url: string;
  progress: number;
  isPreparing: boolean;
  speed?: string;
  total?: string;
  filename?: string;
}

const VideoResult: React.FC<VideoResultProps> = ({ data, onError }) => {
  const [downloadStatus, setDownloadStatus] = useState<DownloadStatus | null>(null);
  const [imageError, setImageError] = useState(false);

  const triggerDirectDownload = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.target = "_blank"; 
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownload = async (format: DownloadFormat) => {
    if (downloadStatus) return;

    const safeTitle = data.title.replace(/[^a-z0-9]/gi, '_').substring(0, 50);
    const filename = `${safeTitle}.${format.ext}`;
    
    let finalUrl = format.url;
    const isProxyRequired = format.requiresProxy;

    if (isProxyRequired) {
      const params = new URLSearchParams({ url: format.url, filename: filename });
      finalUrl = `/api/proxyDownload?${params.toString()}`;
    }

    try {
      setDownloadStatus({ url: format.url, progress: 0, isPreparing: true, filename });

      if (!isProxyRequired) {
        triggerDirectDownload(finalUrl, filename);
        setDownloadStatus(null);
        return;
      }

      // Start Proxy Download Stream
      const response = await fetch(finalUrl);
      if (!response.ok) throw new Error("Server Download Failed");

      const contentLength = response.headers.get('content-length');
      const total = contentLength ? parseInt(contentLength, 10) : 0;
      let loaded = 0;

      const reader = response.body?.getReader();
      if (!reader) { triggerDirectDownload(finalUrl, filename); setDownloadStatus(null); return; }

      const chunks: Uint8Array[] = [];
      setDownloadStatus(prev => prev ? { ...prev, isPreparing: false, total: total ? `${(total/1024/1024).toFixed(1)} MB` : 'Unknown' } : null);

      while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          loaded += value.length;
          if (total > 0) {
            setDownloadStatus(prev => prev ? { ...prev, progress: Math.round((loaded / total) * 100) } : null);
          }
      }

      const blob = new Blob(chunks, { type: 'video/mp4' });
      const blobUrl = URL.createObjectURL(blob);
      triggerDirectDownload(blobUrl, filename);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

    } catch (error: any) {
      console.error(error);
      if (onError) onError("Download failed. Try 'Right Click > Save Link As'");
      // Fallback to direct link on error
      triggerDirectDownload(format.url, filename);
    } finally {
      setDownloadStatus(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-12 px-6 animate-in fade-in slide-in-from-bottom-6 duration-700">
      
      {/* Progress Bar */}
      {downloadStatus && (
        <div className="mb-6 bg-[#00a651]/5 border border-[#00a651]/20 rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center">
                 <div className="w-8 h-8 bg-[#00a651] rounded-full flex items-center justify-center text-white mr-3 animate-pulse">
                    <i className="fas fa-arrow-down"></i>
                 </div>
                 <span className="font-bold text-[#00a651]">{downloadStatus.isPreparing ? 'Preparing...' : `Downloading ${downloadStatus.progress}%`}</span>
            </div>
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-[2.5rem] shadow-2xl overflow-hidden border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row">
        
        {/* Thumbnail Section */}
        <div className="md:w-1/3 relative bg-gray-900">
             {data.thumbnail && !imageError ? (
                <img 
                  src={data.thumbnail} 
                  alt={data.title} 
                  className="w-full h-full object-cover min-h-[200px]"
                  onError={() => setImageError(true)}
                />
             ) : (
                <div className="w-full h-full min-h-[200px] flex items-center justify-center bg-gradient-to-br from-gray-800 to-gray-900 text-gray-600">
                    <i className="fas fa-video text-6xl opacity-30"></i>
                </div>
             )}
             
             <div className="absolute top-4 left-4 bg-[#00a651] text-white px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest shadow-lg">
                {data.platform}
             </div>
             <div className="absolute bottom-4 right-4 bg-black/80 text-white px-2 py-1 rounded text-xs font-mono">
                {data.duration}
             </div>
        </div>

        {/* Info & Download Section */}
        <div className="p-8 md:p-10 flex-grow flex flex-col justify-center">
             <h2 className="text-2xl md:text-3xl font-black text-gray-900 dark:text-white mb-4 leading-tight line-clamp-2">
                {data.title}
             </h2>
             
             {data.description && (
                <p className="text-gray-500 dark:text-gray-400 text-sm mb-8 line-clamp-2">
                    {data.description}
                </p>
             )}

             <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.downloads.map((format, idx) => (
                    <button
                        key={idx}
                        onClick={() => handleDownload(format)}
                        disabled={!!downloadStatus}
                        className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/50 hover:bg-[#00a651] hover:text-white dark:hover:bg-[#00a651] rounded-xl transition-all group border border-gray-200 dark:border-gray-700 hover:border-[#00a651]"
                    >
                        <span className="font-bold text-lg">{format.quality}</span>
                        <div className="flex items-center text-sm opacity-70 group-hover:opacity-100">
                             <span className="mr-2 uppercase">{format.ext}</span>
                             <i className="fas fa-download"></i>
                        </div>
                    </button>
                ))}
             </div>
        </div>
      </div>
    </div>
  );
};

export default VideoResult;
