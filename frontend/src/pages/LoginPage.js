import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Eye, EyeOff, Zap, Sun, Moon } from 'lucide-react';

const LoginPage = () => {
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      await login(username, password);
    } catch (err) {
      setError('Emri i përdoruesit ose fjalëkalimi i gabuar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 transition-colors duration-300">
      {/* Background Image with Overlay */}
      <div 
        className="absolute inset-0 bg-cover bg-center"
        style={{ 
          backgroundImage: `url('https://images.unsplash.com/photo-1467733238130-bb6846885316?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NjZ8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjBlbGVjdHJpY2FsJTIwd2lyaW5nJTIwc3dpdGNoYm9hcmQlMjBjb25zdHJ1Y3Rpb24lMjBzaXRlfGVufDB8fHx8MTc3MzA5MzM0NXww&ixlib=rb-4.1.0&q=85')` 
        }}
      />
      <div className="absolute inset-0 bg-black/60" />
      
      {/* Theme Toggle */}
      <button
        onClick={toggleTheme}
        className="absolute top-4 right-4 z-20 p-3 rounded-full bg-white/10 backdrop-blur-sm hover:bg-white/20 transition-all duration-300"
        aria-label="Ndrysho temën"
      >
        {isDark ? (
          <Sun className="w-5 h-5 text-white" />
        ) : (
          <Moon className="w-5 h-5 text-white" />
        )}
      </button>
      
      {/* Login Card */}
      <div className={`relative z-10 w-full max-w-sm mx-auto rounded-ios-xl shadow-2xl overflow-hidden transition-colors duration-300 ${
        isDark ? 'bg-ios-dark-card' : 'bg-white'
      }`}>
        <div className="p-8">
          {/* Logo Section */}
          <div className="text-center mb-8">
            {/* Lightning Bolt Icon */}
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-brand-orange/10 mb-4">
              <Zap className="w-12 h-12 text-brand-orange fill-brand-orange" />
            </div>
            
            {/* Brand Name */}
            <h1 className="text-3xl font-bold tracking-tight font-sf-pro">
              <span className="text-brand-orange">EURO</span>
              <span className={isDark ? 'text-white' : 'text-black'}>SISTEM</span>
            </h1>
            
            {/* Subtitle */}
            <p className={`mt-2 text-sm leading-relaxed ${
              isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'
            }`}>
              Menaxhimi i kantiereve të instalimeve elektrike
            </p>
          </div>
          
          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Error Message */}
            {error && (
              <div className="p-3 rounded-ios bg-ios-red/10 border border-ios-red/20">
                <p className="text-sm text-ios-red text-center">{error}</p>
              </div>
            )}
            
            {/* Username Field */}
            <div className="space-y-2">
              <label 
                htmlFor="username" 
                className={`block text-sm font-medium ${
                  isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'
                }`}
              >
                Emri i përdoruesit
              </label>
              <input
                id="username"
                data-testid="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={`w-full px-4 py-3 rounded-ios text-base transition-colors duration-300 outline-none ${
                  isDark 
                    ? 'bg-ios-dark-input text-white placeholder:text-ios-dark-text-secondary border border-ios-dark-separator focus:border-brand-orange' 
                    : 'bg-ios-bg text-black placeholder:text-ios-text-secondary border border-ios-separator focus:border-brand-orange'
                }`}
                placeholder="Shkruaj emrin..."
                required
                autoComplete="username"
              />
            </div>
            
            {/* Password Field */}
            <div className="space-y-2">
              <label 
                htmlFor="password" 
                className={`block text-sm font-medium ${
                  isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'
                }`}
              >
                Fjalëkalimi
              </label>
              <div className="relative">
                <input
                  id="password"
                  data-testid="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`w-full px-4 py-3 pr-12 rounded-ios text-base transition-colors duration-300 outline-none ${
                    isDark 
                      ? 'bg-ios-dark-input text-white placeholder:text-ios-dark-text-secondary border border-ios-dark-separator focus:border-brand-orange' 
                      : 'bg-ios-bg text-black placeholder:text-ios-text-secondary border border-ios-separator focus:border-brand-orange'
                  }`}
                  placeholder="Shkruaj fjalëkalimin..."
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 ${
                    isDark ? 'text-ios-dark-text-secondary hover:text-white' : 'text-ios-text-secondary hover:text-black'
                  }`}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>
            
            {/* Submit Button */}
            <button
              type="submit"
              data-testid="login-submit"
              disabled={loading}
              className="w-full py-4 rounded-ios bg-brand-orange text-white font-semibold text-lg uppercase tracking-wide hover:bg-brand-orange/90 active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Duke hyrë...
                </span>
              ) : 'HYR'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
