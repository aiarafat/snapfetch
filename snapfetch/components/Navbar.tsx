
import React, { useEffect, useState } from 'react';

const Navbar: React.FC = () => {
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    // Check local storage or system preference on mount
    const isDark = localStorage.getItem('theme') === 'dark' || 
      (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches);
    
    setDarkMode(isDark);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleDarkMode = () => {
    const newMode = !darkMode;
    setDarkMode(newMode);
    
    if (newMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  };

  return (
    <nav className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 py-4 px-6 sticky top-0 z-50 transition-colors duration-300">
      <div className="max-w-6xl mx-auto flex justify-between items-center">
        <div className="flex items-center space-x-2">
          <div className="bg-[#00a651] p-1.5 rounded-lg">
            <i className="fas fa-download text-white text-xl"></i>
          </div>
          <span className="text-2xl font-bold text-gray-800 dark:text-white tracking-tight">
            Snap<span className="text-[#00a651]">Fetch</span>
          </span>
        </div>
        
        <div className="hidden md:flex items-center space-x-8 text-gray-600 dark:text-gray-300 font-medium">
          <a href="#" className="hover:text-[#00a651] dark:hover:text-[#00a651] transition-colors">How to Use</a>
          <a href="#" className="hover:text-[#00a651] dark:hover:text-[#00a651] transition-colors">Browser Extension</a>
          <a href="#" className="hover:text-[#00a651] dark:hover:text-[#00a651] transition-colors">Supported Sites</a>
        </div>

        <div className="flex items-center space-x-4">
          <button 
            onClick={toggleDarkMode}
            className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800 transition-colors focus:outline-none"
            aria-label="Toggle Dark Mode"
          >
            {darkMode ? (
              <i className="fas fa-sun text-yellow-400 text-lg"></i>
            ) : (
              <i className="fas fa-moon text-gray-600 text-lg"></i>
            )}
          </button>

          <button className="bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 px-4 py-2 rounded-full font-medium text-sm transition-all hidden sm:block">
            Install App
          </button>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
