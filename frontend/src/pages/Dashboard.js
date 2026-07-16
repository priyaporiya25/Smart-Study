import React from 'react';

function Dashboard() {
  const userEmail = localStorage.getItem('userEmail');

  const handleLogout = () => {
    localStorage.removeItem('userEmail');
    window.location.href = '/';
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>Welcome to Smart Study Assistant</h1>
        <p>Dashboard</p>
      </div>

      <div className="dashboard-content">
        <div className="dashboard-card">
          <h2>Hello, {userEmail}!</h2>
          <p>You are successfully logged in.</p>
          <p>This is your dashboard. More features coming soon.</p>
        </div>

        <button className="logout-button" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </div>
  );
}

export default Dashboard;
