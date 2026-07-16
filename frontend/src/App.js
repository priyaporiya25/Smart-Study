import React, { useState, useEffect } from 'react';
import './App.css';
import Login from './pages/Login';
import Registration from './pages/Registration';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';

function App() {
  const [currentPage, setCurrentPage] = useState('login');

  useEffect(() => {
    // Check if user is already logged in
    const userEmail = localStorage.getItem('userEmail');
    if (userEmail) {
      setCurrentPage('home');
    }
  }, []);

  const handleSwitchTab = (page) => {
    setCurrentPage(page);
  };

  return (
    <div className="app">
      {currentPage === 'login' && <Login onSwitchTab={handleSwitchTab} />}
      {currentPage === 'register' && <Registration onSwitchTab={handleSwitchTab} />}
      {currentPage === 'admin-login' && <AdminLogin onSwitchTab={handleSwitchTab} />}
      {currentPage === 'home' && <Home />}
      {currentPage === 'dashboard' && <Dashboard />}
      {currentPage === 'admin' && <AdminDashboard />}
    </div>
  );
}

export default App;
