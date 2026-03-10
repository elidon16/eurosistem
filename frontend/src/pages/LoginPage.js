import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { AlertCircle } from 'lucide-react';
import EuroSistemLogo from '../components/EuroSistemLogo';

const LoginPage = () => {
  const { login } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      await login(username, password);
    } catch (err) {
      setError(t('invalid_credentials'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Pattern */}
      <div className="absolute inset-0 opacity-5">
        <div className="absolute inset-0" style={{
          backgroundImage: `repeating-linear-gradient(45deg, transparent, transparent 35px, #F57B00 35px, #F57B00 70px)`
        }}></div>
      </div>
      
      {/* Hero Image Side */}
      <div className="hidden lg:block absolute left-0 top-0 w-1/2 h-full">
        <div 
          className="absolute inset-0 bg-cover bg-center"
          style={{ 
            backgroundImage: `url('https://images.unsplash.com/photo-1467733238130-bb6846885316?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NjZ8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjBlbGVjdHJpY2FsJTIwd2lyaW5nJTIwc3dpdGNoYm9hcmQlMjBjb25zdHJ1Y3Rpb24lMjBzaXRlfGVufDB8fHx8MTc3MzA5MzM0NXww&ixlib=rb-4.1.0&q=85')` 
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-900/80 to-transparent"></div>
        </div>
      </div>
      
      <div className="relative z-10 w-full max-w-md lg:ml-auto lg:mr-24">
        {/* Language Selector */}
        <div className="absolute top-0 right-0 -mt-16">
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger data-testid="language-selector" className="w-24 bg-slate-800 border-slate-700 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="it">IT</SelectItem>
              <SelectItem value="al">AL</SelectItem>
              <SelectItem value="en">EN</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Card className="bg-slate-800/90 border-slate-700 backdrop-blur-sm shadow-2xl">
          <CardHeader className="text-center pb-2">
            <div className="mx-auto mb-4">
              <EuroSistemLogo size="lg" showText={false} />
            </div>
            <CardTitle className="font-barlow text-3xl font-bold tracking-tight uppercase">
              <span className="text-brand-orange">EURO</span>
              <span className="text-white">SISTEM</span>
            </CardTitle>
            <CardDescription className="font-manrope text-slate-400 mt-2">
              {t('login_subtitle')}
            </CardDescription>
          </CardHeader>
          
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-sm text-red-400">
                  <AlertCircle className="w-4 h-4" />
                  <span className="text-sm font-manrope">{error}</span>
                </div>
              )}
              
              <div className="space-y-2">
                <Label htmlFor="username" className="text-slate-300 font-manrope font-medium">
                  {t('username')}
                </Label>
                <Input
                  id="username"
                  data-testid="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="bg-slate-900 border-slate-600 text-white placeholder:text-slate-500 focus:border-brand-blue"
                  placeholder={t('username')}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="password" className="text-slate-300 font-manrope font-medium">
                  {t('password')}
                </Label>
                <Input
                  id="password"
                  data-testid="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-slate-900 border-slate-600 text-white placeholder:text-slate-500 focus:border-brand-blue"
                  placeholder={t('password')}
                  required
                />
              </div>
              
              <Button
                type="submit"
                data-testid="login-submit"
                disabled={loading}
                className="w-full bg-brand-blue hover:bg-brand-blue/90 text-white font-barlow font-semibold uppercase tracking-wide py-6 text-lg"
              >
                {loading ? t('loading') : t('login')}
              </Button>
            </form>
          </CardContent>
        </Card>
        
        <p className="text-center text-slate-500 text-sm mt-6 font-manrope">
          {t('app_name')} v1.0 - Gestione Cantieri
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
