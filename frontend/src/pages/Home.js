import React, { useState } from 'react';
import '../styles/Home.css';
import { API_BASE_URL } from '../config';

function Home() {
  const [activeTab, setActiveTab] = useState('upload');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [message, setMessage] = useState('');
  
  // Summary Tab State
  const [summary, setSummary] = useState('');
  const [keywords, setKeywords] = useState([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  // Quiz Tab State
  const [difficulty, setDifficulty] = useState('medium');
  const [questions, setQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [showResults, setShowResults] = useState(false);
  const [score, setScore] = useState(0);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');

  // History Tab State
  const [pdfHistory, setPdfHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  // Flashcard Tab State
  const [flashcards, setFlashcards] = useState([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [flashcardsLoading, setFlashcardsLoading] = useState(false);
  const [flashcardsError, setFlashcardsError] = useState('');

  const handleLogout = () => {
    localStorage.removeItem('userEmail');
    window.location.href = '/';
  };

  const handleTabClick = (tab) => {
    setActiveTab(tab);
    
    if (tab === 'summary') {
      fetchSummary();
    } else if (tab === 'quiz') {
      fetchQuestions(difficulty);
    } else if (tab === 'history') {
      fetchHistory();
    } else if (tab === 'flashcards') {
      fetchFlashcards();
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    
    if (file) {
      // Validate file is PDF
      if (file.type !== 'application/pdf') {
        setMessage('Please select a valid PDF file');
        return;
      }
      
      setSelectedFile(file);
      setMessage('');
      handleUpload(file);
    }
  };

  const handleUpload = async (file) => {
    setUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('userEmail', localStorage.getItem('userEmail'));

      // Simulate progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + Math.random() * 30;
        });
      }, 500);

      const response = await fetch(`${API_BASE_URL}/upload`, {
        method: 'POST',
        body: formData
      });

      clearInterval(progressInterval);
      setUploadProgress(100);

      const data = await response.json();

      if (response.ok) {
        setMessage('✓ PDF uploaded successfully! Processing with AI...');
        setTimeout(() => {
          setMessage('');
          setSelectedFile(null);
          setUploadProgress(0);
          setUploading(false);
          // Refresh summary and quiz automatically
          fetchSummary();
          fetchQuestions('medium');
        }, 2000);
      } else {
        setMessage(data.message || 'Upload failed. Please try again.');
        setUploading(false);
      }
    } catch (error) {
      setMessage('Error uploading file. Please try again.');
      console.error('Upload error:', error);
      setUploading(false);
    }
  };

  const fetchSummary = async () => {
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const userEmail = localStorage.getItem('userEmail');
      const response = await fetch(`${API_BASE_URL}/summary?email=${userEmail}`);
      const data = await response.json();

      if (response.ok) {
        setSummary(data.summary || '');
        await fetchKeywords();
      } else {
        setSummaryError(data.message || 'Failed to load summary. Upload a PDF first.');
      }
    } catch (err) {
      setSummaryError('Error loading summary. Please try again.');
      console.error('Error:', err);
    } finally {
      setSummaryLoading(false);
    }
  };

  const fetchKeywords = async () => {
    try {
      const userEmail = localStorage.getItem('userEmail');
      const response = await fetch(`${API_BASE_URL}/keywords?email=${userEmail}`);
      const data = await response.json();

      if (response.ok) {
        setKeywords(data.keywords || []);
      }
    } catch (err) {
      console.error('Error fetching keywords:', err);
    }
  };

  const fetchQuestions = async (level) => {
    setQuizLoading(true);
    setQuizError('');
    setCurrentQuestionIndex(0);
    setSelectedAnswers({});
    setShowResults(false);
    setScore(0);

    try {
      const userEmail = localStorage.getItem('userEmail');
      const url = `${API_BASE_URL}/quiz?email=${userEmail}&level=${level}`;
      
      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setQuestions(data.questions || []);
        if (data.questions.length === 0) {
          setQuizError('No questions available. Please upload a PDF first.');
        }
      } else {
        setQuizError(data.message || 'Failed to load questions');
      }
    } catch (err) {
      setQuizError('Error loading questions. Please try again.');
      console.error('Error:', err);
    } finally {
      setQuizLoading(false);
    }
  };

  const fetchHistory = async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const userEmail = localStorage.getItem('userEmail');
      if (!userEmail) {
        setHistoryError('User not logged in');
        setHistoryLoading(false);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/pdf-history?email=${userEmail}`);
      const data = await response.json();

      if (response.ok) {
        setPdfHistory(data.history || []);
        if (data.history.length === 0) {
          setHistoryError('No PDFs uploaded yet. Start by uploading a PDF!');
        }
      } else {
        setHistoryError(data.message || 'Failed to load PDF history');
      }
    } catch (err) {
      setHistoryError('Error loading PDF history. Please try again.');
      console.error('Error:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const fetchFlashcards = async () => {
    setFlashcardsLoading(true);
    setFlashcardsError('');
    try {
      const userEmail = localStorage.getItem('userEmail');
      if (!userEmail) {
        setFlashcardsError('User not logged in');
        setFlashcardsLoading(false);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/flashcards?email=${userEmail}`);
      const data = await response.json();

      if (response.ok) {
        setFlashcards(data.flashcards || []);
        setCurrentCardIndex(0);
        setIsFlipped(false);
      } else {
        // Show more helpful error messages
        if (response.status === 400) {
          setFlashcardsError('❌ Please upload a PDF first before generating flashcards!');
        } else if (response.status === 404) {
          setFlashcardsError('No documents found. Upload a PDF to get started!');
        } else {
          setFlashcardsError(data.message || 'Failed to load flashcards');
        }
        console.error('Flashcards error:', data);
      }
    } catch (err) {
      setFlashcardsError('Error loading flashcards. Please try again.');
      console.error('Error:', err);
    } finally {
      setFlashcardsLoading(false);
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

  // Helper function to format inline markdown (bold, underline, strikethrough)
  function formatInlineMarkdown(text) {
    if (!text) return text;
    
    const parts = [];
    let lastIndex = 0;
    
    // Bold: **text** or __text__
    const boldRegex = /\*\*(.+?)\*\*|__(.+?)__/g;
    const underlineRegex = /__(.+?)__/g;
    const strikeRegex = /~~(.+?)~~/g;
    
    // Create a combined regex for all patterns
    const combinedRegex = /\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~/g;
    let match;
    let lastIndex2 = 0;
    
    while ((match = combinedRegex.exec(text)) !== null) {
      // Add text before match
      if (match.index > lastIndex2) {
        parts.push(text.substring(lastIndex2, match.index));
      }
      
      if (match[1]) {
        // Bold text
        parts.push(
          <strong key={`bold-${parts.length}`} className="summary-bold">
            {match[1]}
          </strong>
        );
      } else if (match[2]) {
        // Underline text
        parts.push(
          <u key={`underline-${parts.length}`} className="summary-underline">
            {match[2]}
          </u>
        );
      } else if (match[3]) {
        // Strikethrough text
        parts.push(
          <s key={`strike-${parts.length}`} className="summary-strike">
            {match[3]}
          </s>
        );
      }
      
      lastIndex2 = combinedRegex.lastIndex;
    }
    
    // Add remaining text
    if (lastIndex2 < text.length) {
      parts.push(text.substring(lastIndex2));
    }
    
    return parts.length > 0 ? parts : text;
  }

  // Helper function to parse markdown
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
              {formatInlineMarkdown(content)}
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
                {formatInlineMarkdown(item)}
              </li>
            ))}
          </ul>
        );
        listItems = [];
      }
    };

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      if (trimmed.startsWith('###')) {
        flushParagraph();
        flushList();
        const title = trimmed.replace(/^###\s+/, '');
        elements.push(
          <h3 key={`h3-${index}`} className="summary-h3">
            {formatInlineMarkdown(title)}
          </h3>
        );
      } else if (trimmed.startsWith('##')) {
        flushParagraph();
        flushList();
        const title = trimmed.replace(/^##\s+/, '');
        elements.push(
          <h2 key={`h2-${index}`} className="summary-h2">
            {formatInlineMarkdown(title)}
          </h2>
        );
      } else if (trimmed.startsWith('#')) {
        flushParagraph();
        flushList();
        const title = trimmed.replace(/^#\s+/, '');
        elements.push(
          <h1 key={`h1-${index}`} className="summary-h1">
            {formatInlineMarkdown(title)}
          </h1>
        );
      } else if (trimmed.startsWith('-') || trimmed.startsWith('*')) {
        const listItem = trimmed.replace(/^[-*]\s+/, '');
        if (!listItem) return;
        if (currentParagraph.length > 0) flushParagraph();
        listItems.push(listItem);
      } else if (!trimmed) {
        flushParagraph();
        flushList();
        elements.push(<div key={`spacer-${index}`} className="summary-spacer"></div>);
      } else {
        if (listItems.length > 0) flushList();
        currentParagraph.push(trimmed);
      }
    });

    flushParagraph();
    flushList();
    return elements;
  }

  // Handle Answer Selection Quiz
  const handleAnswerSelect = (optionIndex) => {
    setSelectedAnswers({
      ...selectedAnswers,
      [currentQuestionIndex]: optionIndex
    });
  };

  // Quiz Navigation
  const handleNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const handleSubmitQuiz = async () => {
    let correctCount = 0;
    questions.forEach((question, index) => {
      if (selectedAnswers[index] === question.correctAnswer) {
        correctCount++;
      }
    });
    setScore(correctCount);
    setShowResults(true);
    
    // Save quiz result to backend
    try {
      await fetch(`${API_BASE_URL}/save-quiz-result`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: localStorage.getItem('userEmail'),
          score: correctCount,
          totalQuestions: questions.length,
          difficulty: difficulty
        })
      });
    } catch (error) {
      console.error('Error saving quiz result:', error);
    }
  };

  const handleRetakeQuiz = () => {
    fetchQuestions(difficulty);
  };

  const handleDifficultyChange = (newDifficulty) => {
    setDifficulty(newDifficulty);
    fetchQuestions(newDifficulty);
  };

  const handleDeletePdf = async (pdfId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/delete-pdf?email=${localStorage.getItem('userEmail')}&doc_id=${pdfId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      
      if (response.ok) {
        fetchHistory();
      }
    } catch (err) {
      console.error('Error deleting PDF:', err);
    }
  };

  return (
    <div className="home-container">
      {/* Header */}
      <header className="home-header">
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

      {/* Success Message Banner */}
      {message && (
        <div className={`message-banner ${message.includes('successfully') ? 'success' : 'error'}`}>
          {message.includes('successfully') ? '✓' : '⚠'} {message}
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="nav-tabs">
        <button
          className={`tab-button ${activeTab === 'upload' ? 'active' : ''}`}
          onClick={() => handleTabClick('upload')}
        >
          Upload
        </button>
        <button
          className={`tab-button ${activeTab === 'summary' ? 'active' : ''}`}
          onClick={() => handleTabClick('summary')}
        >
          Summary
        </button>
        <button
          className={`tab-button ${activeTab === 'quiz' ? 'active' : ''}`}
          onClick={() => handleTabClick('quiz')}
        >
          Quiz
        </button>
        <button
          className={`tab-button ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => handleTabClick('history')}
        >
          History
        </button>
        <button
          className={`tab-button ${activeTab === 'flashcards' ? 'active' : ''}`}
          onClick={() => handleTabClick('flashcards')}
        >
          🎴 Flashcards
        </button>
      </nav>

      {/* Main Content */}
      <main className="home-content">
        {activeTab === 'upload' && (
          <div className="upload-card">
            <div className="upload-icon-circle">📄</div>

            <h2 className="upload-heading">Upload Your Study Material</h2>
            <p className="upload-subtext">
              Upload a PDF file to generate summaries and practice questions
            </p>

            {!selectedFile || uploading ? (
              <>
                <label className="upload-button-label">
                  <span className="upload-button">
                    📤 Choose PDF File
                  </span>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={handleFileSelect}
                    disabled={uploading}
                    style={{ display: 'none' }}
                  />
                </label>

                {uploading && selectedFile && (
                  <div className="uploading-info">
                    <div className="file-info">
                      <span className="file-icon">📄</span>
                      <div className="file-details">
                        <p className="file-name">{selectedFile.name}</p>
                        <p className="file-size">
                          {(selectedFile.size / 1024).toFixed(2)} KB
                        </p>
                      </div>
                    </div>

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${uploadProgress}%` }}
                      ></div>
                    </div>

                    <p className="processing-text">Processing with AI...</p>
                  </div>
                )}
              </>
            ) : (
              <div className="uploaded-info">
                <div className="file-info">
                  <span className="file-icon">📄</span>
                  <div className="file-details">
                    <p className="file-name">{selectedFile.name}</p>
                    <p className="file-size">
                      {(selectedFile.size / 1024).toFixed(2)} KB
                    </p>
                  </div>
                </div>
                <label className="upload-button-label">
                  <span className="upload-button">
                    📤 Choose Another File
                  </span>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
            )}

            {message && (
              <div className={`message ${message.includes('successfully') ? 'success' : 'error'}`}>
                {message}
              </div>
            )}
          </div>
        )}

        {activeTab === 'summary' && (
          <div className="summary-section">
            {summaryLoading ? (
              <div className="loading-placeholder">
                <div className="spinner"></div>
                <p>Loading summary...</p>
              </div>
            ) : summaryError ? (
              <div className="error-card">
                <div className="error-icon">⚠️</div>
                <p className="erro-message">{summaryError}</p>
              </div>
            ) : summary ? (
              <>
                <div className="summary-card">
                  <div className="card-header">
                    <div className="card-icon">📄</div>
                    <h2 className="card-title">Content Summary</h2>
                  </div>
                  <div className="summary-text">
                    <div className="summary-content-formatted">
                      {parseMarkdown(summary)}
                    </div>
                  </div>
                </div>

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
              </>
            ) : (
              <div className="empty-card">
                <div className="empty-icon">📚</div>
                <p className="empty-message">No summary available. Please upload a PDF first.</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'quiz' && (
          <div className="quiz-section">
            {quizLoading ? (
              <div className="loading-placeholder">
                <div className="spinner"></div>
                <p>Loading quiz questions...</p>
              </div>
            ) : quizError ? (
              <div className="error-card">
                <div className="error-icon">⚠️</div>
                <p className="error-message">{quizError}</p>
              </div>
            ) : questions.length > 0 && !showResults ? (
              <div className="quiz-container-inline">
                <div className="difficulty-selector">
                  <label>Select Difficulty:</label>
                  <div className="difficulty-buttons">
                    {['easy', 'medium', 'hard'].map((level) => (
                      <button
                        key={level}
                        className={`difficulty-btn ${difficulty === level ? 'active' : ''}`}
                        onClick={() => handleDifficultyChange(level)}
                      >
                        {level.charAt(0).toUpperCase() + level.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="quiz-card">
                  <div className="question-header">
                    <span className="question-counter">
                      Question {currentQuestionIndex + 1} of {questions.length}
                    </span>
                    <div className="progress-bar-small">
                      <div
                        className="progress-fill"
                        style={{ width: `${((currentQuestionIndex + 1) / questions.length) * 100}%` }}
                      ></div>
                    </div>
                  </div>

                  <div className="question-text">
                    <h3>{questions[currentQuestionIndex].question}</h3>
                  </div>

                  <div className="options-container">
                    {questions[currentQuestionIndex].options.map((option, index) => (
                      <button
                        key={index}
                        className={`option-button ${
                          selectedAnswers[currentQuestionIndex] === index ? 'selected' : ''
                        }`}
                        onClick={() => handleAnswerSelect(index)}
                      >
                        <span className="option-letter">
                          {String.fromCharCode(65 + index)}
                        </span>
                        <span className="option-text">{option}</span>
                      </button>
                    ))}
                  </div>

                  <div className="navigation-buttons">
                    <button
                      className="nav-button prev-button"
                      onClick={handlePrevious}
                      disabled={currentQuestionIndex === 0}
                    >
                      ← Previous
                    </button>

                    {currentQuestionIndex === questions.length - 1 ? (
                      <button
                        className="nav-button submit-button"
                        onClick={handleSubmitQuiz}
                      >
                        Submit Quiz
                      </button>
                    ) : (
                      <button
                        className="nav-button next-button"
                        onClick={handleNext}
                      >
                        Next →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : showResults ? (
              <div className="results-container">
                <div className="results-card">
                  <div className="results-icon">
                    {score >= questions.length * 0.8 ? '🎉' : score >= questions.length * 0.6 ? '✅' : '📚'}
                  </div>
                  <h2>Quiz Complete!</h2>
                  <div className="score-display">
                    <div className="score-number">{score}/{questions.length}</div>
                    <div className="score-percentage">
                      {Math.round((score / questions.length) * 100)}%
                    </div>
                  </div>
                </div>

                <div className="results-actions">
                  <button className="retake-button" onClick={handleRetakeQuiz}>
                    Retake Quiz
                  </button>
                </div>
              </div>
            ) : (
              <div className="empty-card">
                <div className="empty-icon">❓</div>
                <p className="empty-message">No questions available. Please upload a PDF first.</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="history-section">
            {historyLoading ? (
              <div className="loading-placeholder">
                <div className="spinner"></div>
                <p>Loading history...</p>
              </div>
            ) : historyError ? (
              <div className="error-card">
                <div className="error-icon">ℹ️</div>
                <p className="error-message">{historyError}</p>
              </div>
            ) : pdfHistory.length > 0 ? (
              <div className="history-table">
                <table>
                  <thead>
                    <tr>
                      <th>PDF Name</th>
                      <th>Upload Date</th>
                      <th>Size</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pdfHistory.map((pdf, index) => (
                      <tr key={index}>
                        <td>{pdf.filename || 'Unknown'}</td>
                        <td>{new Date(pdf.uploadedAt).toLocaleDateString()}</td>
                        <td>-</td>
                        <td>
                          <button
                            className="view-btn"
                            onClick={() => {
                              setSummary('');
                              setKeywords([]);
                              fetchSummary();
                              setActiveTab('summary');
                            }}
                          >
                            Summary
                          </button>
                          <button
                            className="view-btn"
                            onClick={() => {
                              setShowResults(false);
                              setSelectedAnswers({});
                              fetchQuestions('medium');
                              setActiveTab('quiz');
                            }}
                          >
                            Quiz
                          </button>
                          <button
                            className="delete-btn"
                            onClick={() => handleDeletePdf(pdf.id)}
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
              <div className="empty-card">
                <div className="empty-icon">📂</div>
                <p className="empty-message">No PDFs uploaded yet.</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'flashcards' && (
          <div className="flashcards-section">
            {flashcardsLoading ? (
              <div className="flashcards-loading">
                <div className="spinner"></div>
                <p>Generating flashcards for you...</p>
              </div>
            ) : flashcardsError ? (
              <div className="error-card">
                <div className="error-icon">ℹ️</div>
                <p className="error-message">{flashcardsError}</p>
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
              <div className="empty-card">
                <div className="empty-icon">🎴</div>
                <p className="empty-message">No flashcards available. Please upload a PDF first!</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default Home;
