import React from 'react';
import { Home, Heart, Tv, Download, Settings } from 'lucide-react';
import { Category } from '../types';

interface BottomNavProps {
  activeCategory: Category;
  onCategoryChange: (category: Category) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeCategory, onCategoryChange }) => {
  const tabs: { label: Category; icon: any }[] = [
    { label: 'Português', icon: Home },
    { label: 'Amazonas', icon: Tv },
    { label: 'Favoritos', icon: Heart },
    { label: 'Gravações', icon: Download },
    // { label: 'Settings', icon: Settings },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 h-12 bg-[#07080B]/90 backdrop-blur-xl border-t border-white/5 flex items-center justify-around px-4 z-50">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeCategory === tab.label;
        
        return (
          <button
            key={tab.label}
            onClick={() => onCategoryChange(tab.label)}
            className={`flex flex-col items-center justify-center gap-1 transition-all ${
              isActive ? 'text-blue-500' : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            <Icon size={16} />
            <span className="text-[8px] font-bold uppercase tracking-widest leading-none">
              {tab.label}
            </span>
            {isActive && <div className="w-1 h-1 bg-blue-500 rounded-full mt-0.5" />}
          </button>
        );
      })}
    </div>
  );
};
