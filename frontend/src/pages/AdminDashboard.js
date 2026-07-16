import React, { useState, useEffect } from 'react';
import '../styles/Login.css';
import { API_BASE_URL } from '../config';

function AdminDashboard() {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalPDFs: 0,
    totalQuizzes: 0,
    avgScore: 0
  });
  const [activeSection, setActiveSection] = useState(null);
  const [users, setUsers] = useState([]);
  const [pdfs, setPdfs] = useState([]);
  const [quizResults, setQuizResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Edit user state
  const [editingUser, setEditingUser] = useState(null);
  const [editFormData, setEditFormData] = useState({ fullName: '', email: '' });
  const [editLoading, setEditLoading] = useState(false);

  useEffect(() => {
    fetchAdminStats();
  }, []);

  const fetchAdminStats = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/admin-stats`);
      if (response.ok) {
        const data = await response.json();
        setStats(data.stats || {
          totalUsers: 0,
          totalPDFs: 0,
          totalQuizzes: 0,
          avgScore: 0
        });
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
      setError('Failed to load statistics');
    }
  };

  const handleManageUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin-users`);
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
        setActiveSection('users');
      } else {
        setError('Failed to load users');
      }
    } catch (error) {
      console.error('Error loading users:', error);
      setError('Error loading users. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleManagePDFs = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin-pdfs`);
      if (response.ok) {
        const data = await response.json();
        setPdfs(data.pdfs || []);
        setActiveSection('pdfs');
      } else {
        setError('Failed to load PDFs');
      }
    } catch (error) {
      console.error('Error loading PDFs:', error);
      setError('Error loading PDFs. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleViewResults = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin-quiz-results`);
      if (response.ok) {
        const data = await response.json();
        setQuizResults(data.quizResults || []);
        setActiveSection('results');
      } else {
        setError('Failed to load results');
      }
    } catch (error) {
      console.error('Error loading results:', error);
      setError('Error loading quiz results. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('adminEmail');
    localStorage.removeItem('isAdmin');
    window.location.href = '/';
  };

  const handleDeleteUser = async (userId, email) => {
    if (window.confirm(`Are you sure you want to remove user ${email}? This will also delete all their PDFs and quiz results.`)) {
      try {
        const response = await fetch(
          `${API_BASE_URL}/delete-user?user_id=${userId}`,
          { method: 'POST' }
        );
        
        if (response.ok) {
          const data = await response.json();
          alert('User deleted successfully');
          // Remove from state
          setUsers(users.filter(u => u.id !== userId));
          // Refresh stats
          fetchAdminStats();
        } else {
          const error = await response.json();
          alert(`Failed to delete user: ${error.message}`);
        }
      } catch (error) {
        console.error('Delete user error:', error);
        alert('Error deleting user. Please try again.');
      }
    }
  };

  const handleDeletePdf = async (pdfId, userEmail) => {
    if (window.confirm('Are you sure you want to delete this PDF?')) {
      try {
        const response = await fetch(
          `${API_BASE_URL}/delete-user-pdf?pdf_id=${pdfId}&email=${userEmail}`,
          { method: 'POST' }
        );
        
        if (response.ok) {
          const data = await response.json();
          alert('PDF deleted successfully');
          // Remove from state
          setPdfs(pdfs.filter(p => p.id !== pdfId));
          // Refresh stats
          fetchAdminStats();
        } else {
          const error = await response.json();
          alert(`Failed to delete PDF: ${error.message}`);
        }
      } catch (error) {
        console.error('Delete PDF error:', error);
        alert('Error deleting PDF. Please try again.');
      }
    }
  };

  const handleEditUser = (user) => {
    setEditingUser(user);
    setEditFormData({ fullName: user.fullName || '', email: user.email });
  };

  const handleSaveUser = async () => {
    if (!editFormData.fullName.trim() || !editFormData.email.trim()) {
      alert('Please fill in all fields');
      return;
    }

    setEditLoading(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/edit-user?user_id=${editingUser.id}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: editFormData.fullName,
            email: editFormData.email
          })
        }
      );

      if (response.ok) {
        const data = await response.json();
        alert('User updated successfully');
        setEditingUser(null);
        setEditFormData({ fullName: '', email: '' });
        // Update local state
        setUsers(users.map(u => 
          u.id === editingUser.id 
            ? { ...u, fullName: editFormData.fullName, email: editFormData.email }
            : u
        ));
        fetchAdminStats();
      } else {
        const error = await response.json();
        alert(`Failed to update user: ${error.message || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Edit user error:', error);
      alert('Error updating user. Please try again.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingUser(null);
    setEditFormData({ fullName: '', email: '' });
  };

  return (
    <div className="admin-container">
      <div className="admin-header">
        <div className="admin-title-section">
          <h1>🔐 Admin Dashboard</h1>
          <p>Welcome, {localStorage.getItem('adminEmail')}</p>
        </div>
        <button className="logout-btn" onClick={handleLogout}>
          Logout
        </button>
      </div>

      {error && (
        <div style={{
          maxWidth: '1200px',
          margin: '20px auto',
          padding: '15px',
          backgroundColor: '#ffebee',
          color: '#c62828',
          borderRadius: '8px',
          textAlign: 'center'
        }}>
          {error}
        </div>
      )}

      {/* Stats Grid */}
      <div className="admin-stats-grid">
        <div className="stat-card">
          <div className="stat-content">
            <span className="stat-label">Total Users</span>
            <span className="stat-number">{stats.totalUsers}</span>
          </div>
          <button className="stat-button" onClick={handleManageUsers} disabled={loading}>
            Manage Users →
          </button>
        </div>

        <div className="stat-card">
          <div className="stat-content">
            <span className="stat-label">Total PDFs</span>
            <span className="stat-number">{stats.totalPDFs}</span>
          </div>
          <button className="stat-button" onClick={handleManagePDFs} disabled={loading}>
            Manage PDFs →
          </button>
        </div>

        <div className="stat-card">
          <div className="stat-content">
            <span className="stat-label">Quiz Results</span>
            <span className="stat-number">{stats.totalQuizzes}</span>
          </div>
          <button className="stat-button" onClick={handleViewResults} disabled={loading}>
            View Results →
          </button>
        </div>

        <div className="stat-card">
          <div className="stat-content">
            <span className="stat-label">Avg. Quiz Score</span>
            <span className="stat-number">{stats.avgScore}%</span>
          </div>
        </div>
      </div>

      {/* Content Sections */}
      {activeSection === 'users' && (
        <div className="admin-section-content">
          <h2>Manage Users</h2>
          <button className="back-btn" onClick={() => setActiveSection(null)}>← Back</button>
          {users.length > 0 ? (
            <div className="data-table">
              <table>
                <thead>
                  <tr>
                    <th>Full Name</th>
                    <th>Email</th>
                    <th>Joined</th>
                    <th>PDFs</th>
                    <th>Quizzes</th>
                    <th>Avg Score</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(user => (
                    <tr key={user.id}>
                      <td>{user.fullName || 'N/A'}</td>
                      <td>{user.email}</td>
                      <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                      <td>{user.pdfCount}</td>
                      <td>{user.quizCount}</td>
                      <td>{user.avgScore}%</td>
                      <td>
                        <button 
                          className="edit-btn"
                          onClick={() => handleEditUser(user)}
                          style={{ marginRight: '8px' }}
                        >
                          ✏️ Edit
                        </button>
                        <button 
                          className="delete-btn"
                          onClick={() => handleDeleteUser(user.id, user.email)}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
              No users found
            </div>
          )}
        </div>
      )}

      {activeSection === 'pdfs' && (
        <div className="admin-section-content">
          <h2>Manage PDFs</h2>
          <button className="back-btn" onClick={() => setActiveSection(null)}>← Back</button>
          {pdfs.length > 0 ? (
            <div className="data-table">
              <table>
                <thead>
                  <tr>
                    <th>Filename</th>
                    <th>Uploaded By</th>
                    <th>Upload Date</th>
                    <th>Has Quiz</th>
                    <th>Keywords</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pdfs.map(pdf => (
                    <tr key={pdf.id}>
                      <td>{pdf.filename}</td>
                      <td>{pdf.userEmail}</td>
                      <td>{new Date(pdf.uploadedAt).toLocaleDateString()}</td>
                      <td>{pdf.hasQuiz ? '✓ Yes' : '✗ No'}</td>
                      <td>{pdf.keywordCount}</td>
                      <td>
                        <button 
                          className="delete-btn"
                          onClick={() => handleDeletePdf(pdf.id, pdf.userEmail)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
              No PDFs found
            </div>
          )}
        </div>
      )}

      {activeSection === 'results' && (
        <div className="admin-section-content">
          <h2>Quiz Results</h2>
          <button className="back-btn" onClick={() => setActiveSection(null)}>← Back</button>
          {quizResults.length > 0 ? (
            <div className="data-table">
              <table>
                <thead>
                  <tr>
                    <th>User Email</th>
                    <th>Score</th>
                    <th>Percentage</th>
                    <th>Difficulty</th>
                    <th>Completed Date</th>
                  </tr>
                </thead>
                <tbody>
                  {quizResults.map(result => (
                    <tr key={result.id}>
                      <td>{result.userEmail}</td>
                      <td>{result.score}/{result.totalQuestions}</td>
                      <td>{result.percentage}%</td>
                      <td>{result.difficulty}</td>
                      <td>{new Date(result.completedAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
              No quiz results found
            </div>
          )}
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '12px',
            padding: '2rem',
            maxWidth: '500px',
            width: '90%',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.2)'
          }}>
            <h3 style={{ marginTop: 0, marginBottom: '1.5rem', color: '#333' }}>
              Edit User - {editingUser.email}
            </h3>
            
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, color: '#555' }}>
                Full Name
              </label>
              <input
                type="text"
                value={editFormData.fullName}
                onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  border: '1px solid #ddd',
                  borderRadius: '6px',
                  fontSize: '14px',
                  boxSizing: 'border-box'
                }}
                placeholder="Enter full name"
              />
            </div>

            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, color: '#555' }}>
                Email
              </label>
              <input
                type="email"
                value={editFormData.email}
                onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  border: '1px solid #ddd',
                  borderRadius: '6px',
                  fontSize: '14px',
                  boxSizing: 'border-box'
                }}
                placeholder="Enter email"
              />
            </div>

            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
              <button
                onClick={handleCancelEdit}
                disabled={editLoading}
                style={{
                  padding: '0.75rem 1.5rem',
                  backgroundColor: '#f0f0f0',
                  color: '#333',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 600,
                  transition: 'all 0.3s ease'
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = '#e0e0e0'}
                onMouseOut={(e) => e.target.style.backgroundColor = '#f0f0f0'}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveUser}
                disabled={editLoading}
                style={{
                  padding: '0.75rem 1.5rem',
                  backgroundColor: '#667eea',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: editLoading ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                  opacity: editLoading ? 0.6 : 1,
                  transition: 'all 0.3s ease'
                }}
                onMouseOver={(e) => !editLoading && (e.target.style.backgroundColor = '#764ba2')}
                onMouseOut={(e) => !editLoading && (e.target.style.backgroundColor = '#667eea')}
              >
                {editLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {!activeSection && (
        <div className="quick-navigation">
          <h2>Quick Actions</h2>
          <div className="nav-buttons">
            <button className="nav-button" onClick={handleManageUsers} disabled={loading}>
              👥 Manage {stats.totalUsers} Users
            </button>
            <button className="nav-button" onClick={handleManagePDFs} disabled={loading}>
              📄 Manage {stats.totalPDFs} PDFs
            </button>
            <button className="nav-button" onClick={handleViewResults} disabled={loading}>
              📊 View {stats.totalQuizzes} Quiz Results
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
