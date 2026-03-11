import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AuthContext = createContext();

// Setup axios interceptors once
let interceptorSetup = false;
const setupAxiosInterceptors = (logoutFn) => {
  if (interceptorSetup) return;
  interceptorSetup = true;
  
  // Request interceptor - always add token from localStorage
  axios.interceptors.request.use(
    (config) => {
      const token = localStorage.getItem('electromanager_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );
  
  // Response interceptor - handle 401 errors
  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) {
        // Token expired or invalid - logout
        console.warn('Auth token invalid or expired');
        // Don't auto-logout on every 401, let the component handle it
      }
      return Promise.reject(error);
    }
  );
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setupAxiosInterceptors(logout);
    
    const savedToken = localStorage.getItem('electromanager_token');
    const savedUser = localStorage.getItem('electromanager_user');
    
    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
      axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
    }
    setLoading(false);
  }, []);

  const login = async (username, password) => {
    const response = await axios.post(`${API}/auth/login`, { username, password });
    const { access_token, user: userData } = response.data;
    
    setToken(access_token);
    setUser(userData);
    localStorage.setItem('electromanager_token', access_token);
    localStorage.setItem('electromanager_user', JSON.stringify(userData));
    axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
    
    return userData;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('electromanager_token');
    localStorage.removeItem('electromanager_user');
    delete axios.defaults.headers.common['Authorization'];
  };

  const isAuthenticated = !!token && !!user;
  const isDirigente = user?.role === 'dirigente';
  const isSupervisor = user?.role === 'supervisor';
  const isFinanze = user?.role === 'finanze';
  const isCapoCantiere = user?.role === 'capo_cantiere';
  const isOperaio = user?.role === 'operaio';
  
  // Permission helpers
  const canViewFinances = isDirigente || isFinanze;
  const canEditFinances = isDirigente || isFinanze;
  const canManageUsers = isDirigente || isSupervisor;
  const canManageCantieri = isDirigente || isSupervisor;
  const canViewAllCantieri = isDirigente || isSupervisor || isFinanze;

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      login,
      logout,
      isAuthenticated,
      isDirigente,
      isSupervisor,
      isFinanze,
      isCapoCantiere,
      isOperaio,
      canViewFinances,
      canEditFinances,
      canManageUsers,
      canManageCantieri,
      canViewAllCantieri
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export default AuthContext;
