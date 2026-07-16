import React, { useState, useEffect } from 'react';
import '../styles/Summary.css';
import { API_BASE_URL } from '../config';

// Function to convert markdown text to formatted JSX
function parseMarkdown(text) {
  const lines = text.split('\n');
  const elements = [];
  let listItems = [];
  let currentParagraph = [];

  const flushParagraph = () => {
    if (currentParagraph.length > 0) {
      const content = currentParagraph.join(' ').trim();
      if (content) {
        elements.push(
          <p key={`para-${elements.length}`} className="summary-paragraph">
            {renderInlineMarkdown(content)}
          </p>
        );
      }
      currentParagraph = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`list-${elements.length}`} className="summary-list">
          {listItems.map((item, idx) => (
            <li key={idx} className="summary-list-item">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    // Handle headings
    if (trimmed.startsWith('###')) {
      flushParagraph();
      flushList();
      elements.push(
        <h3 key={`h3-${index}`} className="summary-h3">
          {renderInlineMarkdown(trimmed.replace(/^###\s+/, ''))}
        </h3>
      );
    } else if (trimmed.startsWith('##')) {
      flushParagraph();
      flushList();
      elements.push(
        <h2 key={`h2-${index}`} className="summary-h2">
          {renderInlineMarkdown(trimmed.replace(/^##\s+/, ''))}
        </h2>
      );
    } else if (trimmed.startsWith('#')) {
      flushParagraph();
      flushList();
      elements.push(
        <h1 key={`h1-${index}`} className="summary-h1">
          {renderInlineMarkdown(trimmed.replace(/^#\s+/, ''))}
        </h1>
      );
    }
    // Handle bullet points
    else if (trimmed.startsWith('-') || trimmed.startsWith('*')) {
      const listItem = trimmed.replace(/^[-*]\s+/, '');
      if (!listItem) return;

      if (currentParagraph.length > 0) {
        flushParagraph();
      }
      listItems.push(listItem);
    }
    // Handle empty lines
    else if (!trimmed) {
      flushParagraph();
      flushList();
      elements.push(<div key={`spacer-${index}`} className="summary-spacer"></div>);
    }
    // Handle regular text
    else {
      if (listItems.length > 0) {
        flushList();
      }
      currentParagraph.push(trimmed);
    }
  });

  flushParagraph();
  flushList();

  return elements;
}

// Function to handle inline markdown (bold, italic, etc.)
function renderInlineMarkdown(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/__(.*?)__/g, '<strong>$1</strong>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .split(/(<strong>.*?<\/strong>|<em>.*?<\/em>)/)
    .map((part, idx) => {
      if (part.startsWith('<strong>')) {
        return <strong key={idx}>{part.replace(/<strong>|<\/strong>/g, '')}</strong>;
      }
      if (part.startsWith('<em>')) {
        return <em key={idx}>{part.replace(/<em>|<\/em>/g, '')}</em>;
      }
      return part;
    });
}

function Summary() {
  const [activeTab, setActiveTab] = useState('summary');
  const [summary, setSummary] = useState('');
  const [keywords, setKeywords] = useState([]);
  const [flashcards, setFlashcards] = useState([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [flashcardsLoading, setFlashcardsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchSummary();
    fetchKeywords();
  }, []);

  const fetchSummary = async () => {
    try {
      const userEmail = localStorage.getItem('userEmail');
      const selectedPdfId = localStorage.getItem('selectedPdfId');
      
      let url = `${API_BASE_URL}/summary?email=${userEmail}`;
      if (selectedPdfId) {
        url += `&doc_id=${selectedPdfId}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setSummary(data.summary);
      } else {
        setError(data.message || 'Failed to load summary');
      }
    } catch (err) {
      setError('Error loading summary. Please try again.');
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchKeywords = async () => {
    try {
      const userEmail = localStorage.getItem('userEmail');
      const selectedPdfId = localStorage.getItem('selectedPdfId');
      
      let url = `${API_BASE_URL}/keywords?email=${userEmail}`;
      if (selectedPdfId) {
        url += `&doc_id=${selectedPdfId}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setKeywords(data.keywords || []);
      }
    } catch (err) {
      console.error('Error fetching keywords:', err);
    }
  };

  const fetchFlashcards = async () => {
    setFlashcardsLoading(true);
    try {
      const userEmail = localStorage.getItem('userEmail');
      const selectedPdfId = localStorage.getItem('selectedPdfId');
      
      let url = `${API_BASE_URL}/flashcards?email=${userEmail}`;
      if (selectedPdfId) {
        url += `&doc_id=${selectedPdfId}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setFlashcards(data.flashcards || []);
        setCurrentCardIndex(0);
        setIsFlipped(false);
      } else {
        alert(data.message || 'Failed to load flashcards');
      }
    } catch (err) {
      console.error('Error fetching flashcards:', err);
      alert('Error loading flashcards. Please try again.');
    } finally {
      setFlashcardsLoading(false);
    }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === 'flashcards' && flashcards.length === 0) {
      fetchFlashcards();
    }
  };

  const handleNextCard = () => {
    setIsFlipped(false);
    setCurrentCardIndex((prev) => (prev + 1) % flashcards.length);
  };

  const handlePrevCard = () => {
    setIsFlipped(false);
    setCurrentCardIndex((prev) => (prev - 1 + flashcards.length) % flashcards.length);
  };

  const handleLogout = () => {
    localStorage.removeItem('userEmail');
    window.location.href = '/';
  };

  return (
    <div className="summary-container">
      {/* Header */}
      <header className="summary-header">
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
        <button
          className={`tab-button ${activeTab === 'upload' ? 'active' : ''}`}
          onClick={() => window.location.href = '/'}
        >
          Upload
        </button>
        <button
          className={`tab-button ${activeTab === 'summary' ? 'active' : ''}`}
          onClick={() => setActiveTab('summary')}
        >
          Summary
        </button>
        <button
          className={`tab-button ${activeTab === 'quiz' ? 'active' : ''}`}
          onClick={() => setActiveTab('quiz')}
        >
          Quiz
        </button>
        <button
          className={`tab-button ${activeTab === 'flashcards' ? 'active' : ''}`}
          onClick={() => handleTabChange('flashcards')}
        >
          🎴 Flashcards
        </button>
        <button
          className="tab-button"
          onClick={() => window.location.href = '/?tab=history'}
        >
          History
        </button>
      </nav>

      {/* Main Content */}
      <main className="summary-content">
        {activeTab === 'summary' && (
          <div className="summary-section">
            {/* Summary Card */}
            <div className="summary-card">
              <div className="card-header">
                <div className="card-icon">📄</div>
                <h2 className="card-title">Content Summary</h2>
              </div>

              {loading ? (
                <div className="loading">Loading summary...</div>
              ) : error ? (
                <div className="error-message">{error}</div>
              ) : (
                <div className="summary-text">
                  {summary ? (
                    <div className="summary-content-formatted">
                      {parseMarkdown(summary)}
                    </div>
                  ) : (
                    <p className="no-data">No summary available. Please upload a PDF first.</p>
                  )}
                </div>
              )}
            </div>

            {/* Key Concepts Card */}
            <div className="concepts-card">
              <h3 className="concepts-title">Key Concepts</h3>
              
              {keywords.length > 0 ? (
                <div className="keywords-container">
                  {keywords.map((keyword, index) => (
                    <span key={index} className="keyword-pill">
                      {keyword}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="no-keywords">No keywords extracted yet.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'upload' && (
          <div className="placeholder-card">
            <h2>📤 Upload</h2>
            <p>Redirecting to upload page...</p>
          </div>
        )}

        {activeTab === 'quiz' && (
          <div className="placeholder-card">
            <h2>❓ Quiz</h2>
            <p>Quiz feature coming soon...</p>
          </div>
        )}

        {activeTab === 'flashcards' && (
          <div className="flashcards-section">
            {flashcardsLoading ? (
              <div className="flashcards-loading">
                <div className="spinner"></div>
                <p>Generating flashcards for you...</p>
              </div>
            ) : flashcards.length > 0 ? (
              <>
                {/* Progress Bar */}
                <div className="flashcards-header">
                  <h2 className="flashcards-title">📚 Study Flashcards</h2>
                  <div className="progress-info">
                    Card {currentCardIndex + 1} of {flashcards.length}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="progress-bar">
                  <div 
                    className="progress-fill" 
                    style={{ width: `${((currentCardIndex + 1) / flashcards.length) * 100}%` }}
                  ></div>
                </div>

                {/* Flashcard */}
                <div className="flashcard-container">
                  <div 
                    className={`flashcard ${isFlipped ? 'flipped' : ''}`}
                    onClick={() => setIsFlipped(!isFlipped)}
                  >
                    <div className="flashcard-inner">
                      <div className="flashcard-front">
                        <div className="flashcard-label">Question</div>
                        <div className="flashcard-content">
                          {flashcards[currentCardIndex]?.question}
                        </div>
                        <div className="flashcard-hint">Click to reveal answer</div>
                      </div>
                      <div className="flashcard-back">
                        <div className="flashcard-label">Answer</div>
                        <div className="flashcard-content">
                          {flashcards[currentCardIndex]?.answer}
                        </div>
                        <div className="flashcard-hint">Click to see question</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Navigation Controls */}
                <div className="flashcard-controls">
                  <button 
                    className="control-btn prev-btn"
                    onClick={handlePrevCard}
                    disabled={flashcards.length <= 1}
                  >
                    ← Previous
                  </button>
                  
                  <div className="card-counters">
                    {flashcards.map((_, idx) => (
                      <button
                        key={idx}
                        className={`dot ${idx === currentCardIndex ? 'active' : ''}`}
                        onClick={() => {
                          setCurrentCardIndex(idx);
                          setIsFlipped(false);
                        }}
                      >
                      </button>
                    ))}
                  </div>

                  <button 
                    className="control-btn next-btn"
                    onClick={handleNextCard}
                    disabled={flashcards.length <= 1}
                  >
                    Next →
                  </button>
                </div>

                {/* Study Stats */}
                <div className="study-tips">
                  <p>💡 <strong>Study Tip:</strong> Click on the card to reveal the answer. Go through all cards multiple times for better retention!</p>
                </div>
              </>
            ) : (
              <div className="placeholder-card">
                <h2>🎴 Flashcards</h2>
                <p>Flashcards have been generated and are ready for you to study!</p>
                <button 
                  className="generate-btn"
                  onClick={() => handleTabChange('flashcards')}
                >
                  Load Flashcards
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default Summary;
