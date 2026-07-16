import React, { useState, useEffect } from 'react';
import '../styles/History.css';
import { API_BASE_URL } from '../config';

function History() {
  const [pdfHistory, setPdfHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPdf, setSelectedPdf] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchPdfHistory();
  }, []);

  const fetchPdfHistory = async () => {
    try {
      const userEmail = localStorage.getItem('userEmail');
      if (!userEmail) {
        setError('User not logged in');
        setLoading(false);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/pdf-history?email=${userEmail}`);
      const data = await response.json();

      if (response.ok) {
        setPdfHistory(data.history || []);
        if (data.history.length === 0) {
          setError('No PDFs uploaded yet. Start by uploading a PDF!');
        }
      } else {
        setError(data.message || 'Failed to load PDF history');
      }
    } catch (err) {
      setError('Error loading PDF history. Please try again.');
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('userEmail');
    window.location.href = '/';
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Unknown date';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return dateString;
    }
  };

  const handlePdfClick = (pdf) => {
    setSelectedPdf(pdf);
    setShowDetails(true);
  };

  const handleCloseDetails = () => {
    setShowDetails(false);
    setSelectedPdf(null);
  };

  const handleViewSummary = (pdf) => {
    // Store current pdf id in localStorage and redirect to summary tab
    localStorage.setItem('selectedPdfId', pdf.id);
    window.location.href = '/?tab=summary';
  };

  const handleViewQuiz = (pdf) => {
    // Store current pdf id and redirect to quiz tab
    localStorage.setItem('selectedPdfId', pdf.id);
    window.location.href = '/?tab=quiz';
  };

  const handleDeleteClick = (pdf) => {
    setSelectedPdf(pdf);
    setDeletingId(pdf.id);
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    try {
      const userEmail = localStorage.getItem('userEmail');
      const response = await fetch(
        `${API_BASE_URL}/delete-pdf?email=${userEmail}&doc_id=${deletingId}`,
        {
          method: 'POST'
        }
      );

      if (response.ok) {
        // Remove from list
        setPdfHistory(pdfHistory.filter(pdf => pdf.id !== deletingId));
        setShowDeleteConfirm(false);
        setShowDetails(false);
        setSelectedPdf(null);
        setDeletingId(null);
      } else {
        alert('Failed to delete PDF. Please try again.');
      }
    } catch (err) {
      alert('Error deleting PDF. Please try again.');
      console.error('Error:', err);
    }
  };

  const handleCancelDelete = () => {
    setShowDeleteConfirm(false);
    setDeletingId(null);
  };

  return (
    <div className="history-container">
      {/* Header */}
      <header className="history-header">
        <div className="header-content">
          <div className="header-left">
            <div className="brain-icon-square">🧠</div>
            <div className="header-text">
              <h1 className="header-title">Smart Study Assistant</h1>
              <p className="header-subtitle">AI-Powered PDF Summary & MCQ Generator</p>
            </div>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="nav-tabs">
        <button className="tab-button" onClick={() => window.location.href = '/'}>
          Upload
        </button>
        <button className="tab-button" onClick={() => window.location.href = '/'}>
          Summary
        </button>
        <button className="tab-button" onClick={() => window.location.href = '/'}>
          Quiz
        </button>
        <button className="tab-button active">
          History
        </button>
      </nav>

      {/* Main Content */}
      <main className="history-content">
        {loading ? (
          <div className="history-loading">
            <div className="loading-spinner"></div>
            <h3>Loading your PDF history...</h3>
          </div>
        ) : error && pdfHistory.length === 0 ? (
          <div className="history-empty">
            <div className="empty-icon">📁</div>
            <h3>No PDF History</h3>
            <p>{error}</p>
            <a href="/" className="upload-link-history">
              📤 Upload Your First PDF
            </a>
          </div>
        ) : (
          <div className="history-section">
            {/* Header Stats */}
            <div className="history-stats">
              <div className="stat-card">
                <div className="stat-icon">📄</div>
                <div className="stat-info">
                  <div className="stat-label">Total PDFs</div>
                  <div className="stat-value">{pdfHistory.length}</div>
                </div>
              </div>
            </div>

            {/* PDF List */}
            <div className="pdf-list">
              <h2 className="list-title">📚 Your Uploaded PDFs</h2>
              
              {pdfHistory.map((pdf) => (
                <div 
                  key={pdf.id} 
                  className="pdf-item"
                  onClick={() => handlePdfClick(pdf)}
                >
                  <div className="pdf-item-icon">📄</div>
                  
                  <div className="pdf-item-info">
                    <h3 className="pdf-name">{pdf.filename}</h3>
                    <p className="pdf-date">📅 {formatDate(pdf.uploadedAt)}</p>
                    <div className="pdf-features">
                      <span className={`feature-badge ${pdf.hasSummary ? 'active' : ''}`}>
                        {pdf.hasSummary ? '✓' : '○'} Summary
                      </span>
                      <span className={`feature-badge ${pdf.hasQuiz ? 'active' : ''}`}>
                        {pdf.hasQuiz ? '✓' : '○'} Quiz
                      </span>
                      {pdf.keywordCount > 0 && (
                        <span className="feature-badge active">
                          ✓ {pdf.keywordCount} Keywords
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pdf-item-actions">
                    {pdf.hasSummary && (
                      <button 
                        className="action-btn summary-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewSummary(pdf);
                        }}
                        title="View Summary"
                      >
                        📝
                      </button>
                    )}
                    {pdf.hasQuiz && (
                      <button 
                        className="action-btn quiz-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewQuiz(pdf);
                        }}
                        title="Take Quiz"
                      >
                        ❓
                      </button>
                    )}
                    <button 
                      className="action-btn delete-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClick(pdf);
                      }}
                      title="Delete PDF"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PDF Details Modal */}
        {showDetails && selectedPdf && (
          <div className="modal-overlay" onClick={handleCloseDetails}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>{selectedPdf.filename}</h2>
                <button className="modal-close" onClick={handleCloseDetails}>✕</button>
              </div>

              <div className="modal-body">
                <div className="details-group">
                  <label>Uploaded:</label>
                  <p>{formatDate(selectedPdf.uploadedAt)}</p>
                </div>

                <div className="details-group">
                  <label>Features:</label>
                  <div className="features-list">
                    <div className={`feature-item ${selectedPdf.hasSummary ? 'available' : 'unavailable'}`}>
                      <span className="feature-icon">{selectedPdf.hasSummary ? '✓' : '○'}</span>
                      <span>Summary</span>
                    </div>
                    <div className={`feature-item ${selectedPdf.hasQuiz ? 'available' : 'unavailable'}`}>
                      <span className="feature-icon">{selectedPdf.hasQuiz ? '✓' : '○'}</span>
                      <span>Quiz (Easy, Medium, Hard)</span>
                    </div>
                    <div className={`feature-item ${selectedPdf.keywordCount > 0 ? 'available' : 'unavailable'}`}>
                      <span className="feature-icon">{selectedPdf.keywordCount > 0 ? '✓' : '○'}</span>
                      <span>{selectedPdf.keywordCount} Keywords Extracted</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                {selectedPdf.hasSummary && (
                  <button 
                    className="modal-btn primary"
                    onClick={() => {
                      handleViewSummary(selectedPdf);
                      handleCloseDetails();
                    }}
                  >
                    📝 View Summary
                  </button>
                )}
                {selectedPdf.hasQuiz && (
                  <button 
                    className="modal-btn primary"
                    onClick={() => {
                      handleViewQuiz(selectedPdf);
                      handleCloseDetails();
                    }}
                  >
                    ❓ Take Quiz
                  </button>
                )}
                <button 
                  className="modal-btn danger"
                  onClick={() => {
                    handleDeleteClick(selectedPdf);
                    handleCloseDetails();
                  }}
                >
                  🗑️ Delete PDF
                </button>
                <button 
                  className="modal-btn secondary"
                  onClick={handleCloseDetails}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {showDeleteConfirm && (
          <div className="modal-overlay" onClick={handleCancelDelete}>
            <div className="modal-content delete-confirm-modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>Delete PDF?</h2>
                <button className="modal-close" onClick={handleCancelDelete}>✕</button>
              </div>

              <div className="modal-body">
                <p className="delete-warning">
                  ⚠️ Are you sure you want to delete <strong>{selectedPdf?.filename}</strong>?
                </p>
                <p className="delete-info">
                  This action cannot be undone. All associated summaries and quiz results will be deleted.
                </p>
              </div>

              <div className="modal-footer">
                <button 
                  className="modal-btn danger"
                  onClick={handleConfirmDelete}
                >
                  🗑️ Delete Permanently
                </button>
                <button 
                  className="modal-btn secondary"
                  onClick={handleCancelDelete}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default History;
