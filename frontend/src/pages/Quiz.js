import React, { useState, useEffect } from 'react';
import '../styles/Quiz.css';
import { API_BASE_URL } from '../config';

function Quiz() {
  const [activeTab, setActiveTab] = useState('quiz');
  const [difficulty, setDifficulty] = useState('medium');
  const [questions, setQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [showResults, setShowResults] = useState(false);
  const [score, setScore] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchQuestions(difficulty);
  }, [difficulty]);

  const fetchQuestions = async (level) => {
    setLoading(true);
    setError('');
    setCurrentQuestionIndex(0);
    setSelectedAnswers({});
    setShowResults(false);
    setScore(0);

    try {
      const userEmail = localStorage.getItem('userEmail');
      const selectedPdfId = localStorage.getItem('selectedPdfId');
      
      let url = `${API_BASE_URL}/quiz?email=${userEmail}&level=${level}`;
      if (selectedPdfId) {
        url += `&doc_id=${selectedPdfId}`;
      }
      
      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setQuestions(data.questions || []);
        if (data.questions.length === 0) {
          setError('No questions available. Please upload a PDF first.');
        }
      } else {
        setError(data.message || 'Failed to load questions');
      }
    } catch (err) {
      setError('Error loading questions. Please try again.');
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerSelect = (optionIndex) => {
    setSelectedAnswers({
      ...selectedAnswers,
      [currentQuestionIndex]: optionIndex
    });
  };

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

  const handleSubmitQuiz = () => {
    // Calculate score
    let correctCount = 0;
    questions.forEach((question, index) => {
      if (selectedAnswers[index] === question.correctAnswer) {
        correctCount++;
      }
    });

    setScore(correctCount);
    setShowResults(true);
  };

  const handleRetakeQuiz = () => {
    fetchQuestions(difficulty);
  };

  const handleDifficultyChange = (newDifficulty) => {
    setDifficulty(newDifficulty);
  };

  const handleLogout = () => {
    localStorage.removeItem('userEmail');
    window.location.href = '/';
  };

  if (showResults) {
    const percentage = Math.round((score / questions.length) * 100);
    return (
      <div className="quiz-container">
        <header className="quiz-header">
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

        <nav className="nav-tabs">
          <button className="tab-button" onClick={() => window.location.href = '/'}>
            Upload
          </button>
          <button className="tab-button" onClick={() => window.location.href = '/'}>
            Summary
          </button>
          <button className="tab-button active">
            Quiz
          </button>
          <button className="tab-button" onClick={() => window.location.href = '/?tab=history'}>
            History
          </button>
        </nav>

        <main className="quiz-content">
          <div className="results-container">
            {/* Score Summary Card */}
            <div className="results-card">
              <div className="results-icon">
                {percentage >= 80 ? '🎉' : percentage >= 60 ? '✅' : '📚'}
              </div>
              <h2>Quiz Complete!</h2>
              <div className="score-display">
                <div className="score-number">{score}/{questions.length}</div>
                <div className="score-percentage">{percentage}%</div>
              </div>
              <p className="results-message">
                {percentage >= 80 && 'Excellent work! You have mastered this topic.'}
                {percentage >= 60 && percentage < 80 && 'Good job! Review the concepts to improve further.'}
                {percentage >= 40 && percentage < 60 && 'Fair attempt. Study more to strengthen your understanding.'}
                {percentage < 40 && 'Keep practicing! Review the material and try again.'}
              </p>
            </div>

            {/* Detailed Review Section */}
            <div className="review-container">
              <h3 className="review-title">📋 Answer Review</h3>
              
              {questions.map((question, index) => {
                const userAnswerIndex = selectedAnswers[index];
                const isCorrect = userAnswerIndex === question.correctAnswer;
                
                return (
                  <div key={index} className={`review-card ${isCorrect ? 'correct' : 'incorrect'}`}>
                    <div className="review-header">
                      <div className="question-number">Question {index + 1}</div>
                      <div className={`answer-status ${isCorrect ? 'correct' : 'incorrect'}`}>
                        {isCorrect ? '✓ Correct' : '✗ Incorrect'}
                      </div>
                    </div>

                    <div className="review-question">
                      <h4>{question.question}</h4>
                    </div>

                    <div className="review-options">
                      {question.options.map((option, optIndex) => {
                        const isCorrectAnswer = optIndex === question.correctAnswer;
                        const isUserAnswer = optIndex === userAnswerIndex;
                        
                        let optionClass = '';
                        if (isCorrectAnswer) {
                          optionClass = 'correct-answer';
                        } else if (isUserAnswer && !isCorrect) {
                          optionClass = 'wrong-answer';
                        }

                        return (
                          <div key={optIndex} className={`review-option ${optionClass}`}>
                            <span className="option-letter">
                              {String.fromCharCode(65 + optIndex)}
                            </span>
                            <span className="option-content">
                              <span className="option-text">{option}</span>
                              {isCorrectAnswer && <span className="badge">Correct</span>}
                              {isUserAnswer && !isCorrect && <span className="badge error">Your Answer</span>}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="results-actions">
              <button 
                className="retake-button" 
                onClick={handleRetakeQuiz}
              >
                Retake Quiz
              </button>
              <button 
                className="home-button" 
                onClick={() => window.location.href = '/'}
              >
                Return to Home
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="quiz-container">
        <header className="quiz-header">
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

        <nav className="nav-tabs">
          <button className="tab-button" onClick={() => window.location.href = '/'}>
            Upload
          </button>
          <button className="tab-button" onClick={() => window.location.href = '/'}>
            Summary
          </button>
          <button className="tab-button active">
            Quiz
          </button>
          <button className="tab-button" onClick={() => window.location.href = '/?tab=history'}>
            History
          </button>
        </nav>

        <main className="quiz-content">
          <div className="quiz-loading">
            <div className="loading-spinner"></div>
            <h3>Loading Quiz Questions...</h3>
            <p>Generating AI-powered questions for {difficulty} difficulty</p>
          </div>
        </main>
      </div>
    );
  }

  if (error || questions.length === 0) {
    return (
      <div className="quiz-container">
        <header className="quiz-header">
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

        <nav className="nav-tabs">
          <button className="tab-button" onClick={() => window.location.href = '/'}>
            Upload
          </button>
          <button className="tab-button" onClick={() => window.location.href = '/'}>
            Summary
          </button>
          <button className="tab-button active">
            Quiz
          </button>
          <button className="tab-button" onClick={() => window.location.href = '/?tab=history'}>
            History
          </button>
        </nav>

        <main className="quiz-content">
          <div className="error-card">
            <p>{error || 'No questions available. Please upload a PDF first.'}</p>
            <a href="/" className="upload-link">Go to Upload</a>
          </div>
        </main>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const isAnswered = selectedAnswers.hasOwnProperty(currentQuestionIndex);
  const allAnswered = Object.keys(selectedAnswers).length === questions.length;

  return (
    <div className="quiz-container">
      <header className="quiz-header">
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

      <nav className="nav-tabs">
        <button className="tab-button" onClick={() => window.location.href = '/'}>
          Upload
        </button>
        <button className="tab-button" onClick={() => window.location.href = '/'}>
          Summary
        </button>
        <button className="tab-button active">
          Quiz
        </button>
        <button className="tab-button" onClick={() => window.location.href = '/?tab=history'}>
          History
        </button>
      </nav>

      <main className="quiz-content">
        <div className="quiz-card">
          <div className="difficulty-section">
            <label className="difficulty-label">Select Difficulty Level:</label>
            <div className="difficulty-buttons">
              <button
                className={`difficulty-btn ${difficulty === 'easy' ? 'active' : ''}`}
                onClick={() => handleDifficultyChange('easy')}
              >
                Easy
              </button>
              <button
                className={`difficulty-btn ${difficulty === 'medium' ? 'active' : ''}`}
                onClick={() => handleDifficultyChange('medium')}
              >
                Medium
              </button>
              <button
                className={`difficulty-btn ${difficulty === 'hard' ? 'active' : ''}`}
                onClick={() => handleDifficultyChange('hard')}
              >
                Hard
              </button>
            </div>
          </div>

          <div className="quiz-header-info">
            <div className="quiz-progress">
              Question {currentQuestionIndex + 1} of {questions.length}
            </div>
            <div className="difficulty-badge">{difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}</div>
          </div>

          <div className="question-card">
            <h3 className="question-text">{currentQuestion.question}</h3>

            <div className="options-container">
              {currentQuestion.options.map((option, index) => (
                <button
                  key={index}
                  className={`option-btn ${selectedAnswers[currentQuestionIndex] === index ? 'selected' : ''}`}
                  onClick={() => handleAnswerSelect(index)}
                >
                  <span className="option-letter">{String.fromCharCode(65 + index)}</span>
                  <span className="option-text">{option}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="quiz-navigation">
            <button
              className="nav-btn"
              onClick={handlePrevious}
              disabled={currentQuestionIndex === 0}
            >
              ← Previous
            </button>

            {currentQuestionIndex < questions.length - 1 ? (
              <button
                className="nav-btn next-btn"
                onClick={handleNext}
                disabled={!isAnswered}
              >
                Next →
              </button>
            ) : (
              <button
                className="submit-btn"
                onClick={handleSubmitQuiz}
                disabled={!allAnswered}
              >
                Submit Quiz
              </button>
            )}
          </div>

          <div className="question-indicators">
            {questions.map((_, index) => (
              <span
                key={index}
                className={`indicator ${selectedAnswers.hasOwnProperty(index) ? 'answered' : ''} ${index === currentQuestionIndex ? 'current' : ''}`}
              ></span>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

export default Quiz;
