import React from 'react';
import { motion } from 'motion/react';
import { Heart, Play, Radio } from 'lucide-react';
import { Channel } from '../types';

interface ChannelCardProps {
  channel: Channel;
  isFavorite: boolean;
  onSelect: (channel: Channel) => void;
  onToggleFavorite: (channel: Channel) => void;
}

export const ChannelCard: React.FC<ChannelCardProps> = ({ 
  channel, 
  isFavorite, 
  onSelect, 
  onToggleFavorite 
}) => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      className="bg-[#0A0B0E] hover:bg-white/[0.03] transition-colors p-3 border-b border-white/5 flex items-center gap-3 cursor-pointer group"
      onClick={() => onSelect(channel)}
    >
      <div className="w-10 h-10 bg-[#1A1D26] rounded flex-shrink-0 flex items-center justify-center overflow-hidden border border-white/5">
        {channel.logo ? (
          <img 
            src={channel.logo} 
            alt={channel.name} 
            className="w-full h-full object-contain p-1"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              target.style.display = 'none';
              target.nextElementSibling?.classList.remove('hidden');
            }}
          />
        ) : null}
        <div className={`${channel.logo ? 'hidden' : ''} text-[#606060] font-bold text-sm uppercase`}>
          {channel.name.charAt(0)}
        </div>
      </div>
      
      <div className="flex-1 min-w-0">
        <h3 className="text-sm font-medium text-gray-300 group-hover:text-white transition-colors truncate leading-tight">
          {channel.name}
        </h3>
        <p className="text-[10px] text-gray-500 truncate uppercase tracking-tighter mt-0.5">
          {channel.group || 'Live Stream'}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button 
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(channel);
          }}
          className={`p-1.5 transition-colors ${isFavorite ? 'text-blue-500' : 'text-gray-600 hover:text-gray-400'}`}
        >
          <Heart size={14} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
        <span className="text-[9px] text-gray-600 font-mono">CH {Math.floor(Math.random() * 100)}</span>
      </div>
    </motion.div>
  );
};
