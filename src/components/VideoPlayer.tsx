import React, { useEffect, useRef } from 'react';
import videojs from 'video.js';
import 'video.js/dist/video-js.css';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  title?: string;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({ src, poster, title }) => {
  const videoRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);

  useEffect(() => {
    if (!videoRef.current) return;

    // Clear existing content to prevent duplicates or stale elements
    videoRef.current.innerHTML = '';

    const videoElement = document.createElement("video-js");
    videoElement.classList.add('vjs-matrix', 'vjs-16-9', 'vjs-big-play-centered');
    videoRef.current.appendChild(videoElement);

    const player = playerRef.current = videojs(videoElement, {
      autoplay: true,
      controls: true,
      responsive: true,
      fill: true,
      playbackRates: [0.5, 1, 1.5, 2],
      controlBar: {
        children: [
          'playToggle',
          'volumePanel',
          'currentTimeDisplay',
          'timeDivider',
          'durationDisplay',
          'progressControl',
          'liveDisplay',
          'remainingTimeDisplay',
          'playbackRateMenuButton',
          'chaptersButton',
          'descriptionsButton',
          'subsCapsButton',
          'audioTrackButton',
          'fullscreenToggle',
        ],
      },
      sources: [{
        src,
        type: 'application/x-mpegURL'
      }],
      poster
    });

    player.on('error', () => {
      const error = player.error();
      console.error('Video.js Error:', error);
      
      // Customize error display
      if (error && error.code === 4) {
        // Media source not supported or failed
        const vjsErrorDisplay = videoElement.querySelector('.vjs-error-display');
        if (vjsErrorDisplay) {
          vjsErrorDisplay.innerHTML = `
            <div class="flex flex-col items-center justify-center p-8 bg-black/90 text-center space-y-4">
              <div class="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center border border-red-500/40">
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-red-500"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
              </div>
              <h3 class="text-white font-bold text-lg uppercase tracking-widest">Erro de Transmissão</h3>
              <p class="text-gray-400 text-xs max-w-xs uppercase leading-relaxed">Não foi possível carregar este canal. O link pode estar offline ou o formato não é compatível com seu navegador.</p>
              <button onclick="window.location.reload()" class="bg-brand-accent text-white px-6 py-2 rounded text-[10px] font-bold uppercase tracking-widest">Tentar Novamente</button>
            </div>
          `;
        }
      }
    });

    return () => {
      if (player && !player.isDisposed()) {
        player.dispose();
        playerRef.current = null;
      }
    };
  }, [src]);

  return (
    <div className="w-full h-full bg-black group relative">
      <div data-vjs-player ref={videoRef} className="w-full h-full" />
      {title && (
        <div className="absolute top-4 left-4 z-20 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
          <div className="bg-black/60 backdrop-blur-md px-3 py-1 rounded-sm border border-white/10">
            <span className="text-[10px] font-bold text-white uppercase tracking-widest">{title}</span>
          </div>
        </div>
      )}
    </div>
  );
};
