from flask import Flask, jsonify, request
from flask_cors import CORS
from pymongo import MongoClient
from bson import ObjectId
from werkzeug.security import generate_password_hash, check_password_hash
from PyPDF2 import PdfReader
import re
import os
from datetime import datetime
from dotenv import load_dotenv
import google.generativeai as genai

# Load environment variables from .env file
load_dotenv()

app = Flask(__name__)
CORS(app)

# Configure Gemini API with Key Rotation
# API keys must be provided through environment variables only.
GEMINI_API_KEYS = []
for key_name in ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3']:
    key = os.getenv(key_name)
    if key:
        GEMINI_API_KEYS.append(key)

# Remove duplicate keys and filter empty ones
GEMINI_API_KEYS = [k for k in GEMINI_API_KEYS if k.strip()]
GEMINI_API_KEYS = list(dict.fromkeys(GEMINI_API_KEYS))  # Remove duplicates

CURRENT_KEY_INDEX = 0
GEMINI_ENABLED = False

def get_next_api_key():
    """Get the next API key in rotation"""
    global CURRENT_KEY_INDEX
    if not GEMINI_API_KEYS:
        return None
    CURRENT_KEY_INDEX = (CURRENT_KEY_INDEX + 1) % len(GEMINI_API_KEYS)
    return GEMINI_API_KEYS[CURRENT_KEY_INDEX]

def get_current_api_key():
    """Get current API key without advancing rotation"""
    global CURRENT_KEY_INDEX
    if not GEMINI_API_KEYS:
        return None
    return GEMINI_API_KEYS[CURRENT_KEY_INDEX]

def configure_gemini_with_key(api_key=None):
    """Configure Gemini API with a specific key or current key"""
    global GEMINI_ENABLED
    try:
        if api_key is None:
            api_key = get_current_api_key()
        
        if api_key:
            genai.configure(api_key=api_key)
            GEMINI_ENABLED = True
            return True
        return False
    except Exception as e:
        print(f"Error configuring Gemini: {e}")
        return False

# Initialize Gemini API
if GEMINI_API_KEYS:
    if configure_gemini_with_key():
        print(f"✓ Google Gemini API configured with {len(GEMINI_API_KEYS)} API key(s)")
        print(f"  Currently using key {CURRENT_KEY_INDEX + 1}/{len(GEMINI_API_KEYS)}")
    else:
        GEMINI_ENABLED = False
        print("⚠ Error configuring Gemini API keys")
else:
    GEMINI_ENABLED = False
    print("⚠ No Gemini API keys configured. Using fallback summarization.")

# MongoDB connection
try:
    client = MongoClient('mongodb://localhost:27017/')
    db = client['smart_study']
    print("Connected to MongoDB successfully")
except Exception as e:
    print(f"MongoDB connection error: {e}")
    db = None

def is_valid_email(email):
    """Validate email format"""
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return re.match(pattern, email) is not None

def clean_text(text):
    """Clean and normalize extracted PDF text for Gemini processing"""
    if not text:
        return ""
    
    lines = text.split('\n')
    cleaned_lines = []
    previous_was_short = False
    
    for line in lines:
        line = line.strip()
        
        # Skip empty lines
        if not line:
            previous_was_short = False
            continue
        
        # Remove page numbers (various formats)
        if re.match(r'^p?a?g?e?\s*\d+\s*$', line.lower()):
            continue
        if re.match(r'^\d+\s*-\s*\d+$', line):  # Page ranges
            continue
        if re.match(r'^[\-\d]+$', line):  # Just numbers/dashes
            continue
        
        # Remove faculty, college, copyright, institution info
        if any(pattern in line.lower() for pattern in [
            'faculty', 'department', 'college', 'university', 'institute',
            '©', '®', 'copyright', 'printed', 'phone:', 'email:', 'website',
            'prepared by', 'submitted by', 'instructor:', 'professor:',
            'academic year', 'semester', 'course code'
        ]):
            continue
        
        # Skip single characters, very short fragments
        if len(line) < 4:
            previous_was_short = True
            continue
        
        # Skip lines that are only symbols or mostly numbers
        if re.match(r'^[\d\s\-_|\.,:;]+$', line):
            continue
        
        # Skip repeated headings/section markers (lines in all caps and very short)
        if line.isupper() and len(line) < 80 and len(line.split()) <= 3:
            # But keep if it's meaningful
            if any(word in line for word in ['UNIT', 'CHAPTER', 'SECTION', 'MODULE', 'TOPIC']):
                cleaned_lines.append(line)
            continue
        
        cleaned_lines.append(line)
        previous_was_short = False
    
    # Join lines
    text = '\n'.join(cleaned_lines)
    
    # Merge broken sentences (lines that don't end with punctuation to next line)
    lines = text.split('\n')
    merged_lines = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            merged_lines.append('')
            i += 1
            continue
        
        # If line doesn't end with punctuation and next line exists, merge them
        while (i < len(lines) - 1 and 
               line and 
               not re.search(r'[.!?:]\s*$', line) and
               not lines[i + 1].strip().isupper()):
            next_line = lines[i + 1].strip()
            if next_line:
                line = line + ' ' + next_line
            i += 1
        
        if line:
            merged_lines.append(line)
        i += 1
    
    text = '\n'.join(merged_lines)
    
    # Remove excessive whitespace
    text = re.sub(r'\n\n+', '\n\n', text)
    text = re.sub(r' +', ' ', text)
    
    # Limit to max 5000 chars to avoid API issues
    if len(text) > 5000:
        text = text[:5000]
    
    return text.strip()

def detect_title(text):
    """Detect the main title/topic of the document"""
    lines = text.split('\n')
    
    # Usually first meaningful line is title
    for line in lines[:10]:
        line = line.strip()
        if line and len(line) > 5 and len(line) < 100:
            if line.isupper() or (line[0].isupper() and len(line.split()) <= 8):
                return line
    
    return "Study Material"

def segment_content(text):
    """Segment content into logical topics/sections"""
    lines = text.split('\n')
    segments = []
    current_segment = {'title': 'Overview', 'content': []}
    
    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        # Detect potential section headers
        is_header = (len(line) < 80 and 
                    (line[0].isupper() or line.isupper()) and
                    len(line.split()) <= 10 and
                    not line.endswith('.') and
                    len(line) > 5)
        
        if is_header and current_segment['content']:
            segments.append(current_segment)
            current_segment = {'title': line, 'content': []}
        else:
            current_segment['content'].append(line)
    
    if current_segment['content']:
        segments.append(current_segment)
    
    return segments

def extract_key_definitions(content):
    """Extract key definitions from content"""
    definitions = []
    sentences = content.split('.')
    
    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence or len(sentence) < 15:
            continue
        
        # Look for definition patterns
        if any(word in sentence.lower() for word in ['is', 'means', 'refers to', 'defined as', 'is a']):
            # Rewrite in simple language
            simplified = sentence.replace(' is a ', ' is ').replace(' refers to ', ' is ')
            definitions.append(simplified)
    
    return definitions[:5]

def extract_key_points(content):
    """Extract key points as bullet items"""
    points = []
    sentences = content.split('.')
    seen = set()
    
    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence or len(sentence) < 10 or len(sentence) > 150:
            continue
        
        # Skip repetitive content
        key = sentence[:30].lower()
        if key in seen:
            continue
        seen.add(key)
        
        # Rewrite in concise form
        if len(sentence.split()) > 20:
            # Shorten long sentences
            words = sentence.split()[:15]
            sentence = ' '.join(words)
        
        points.append(sentence)
    
    return points[:6]

def create_exam_notes(topics, title):
    """Create exam-style notes from segmented content"""
    notes = []
    
    # Add title
    notes.append(f"═══════════════════════════════════════════════════════════")
    notes.append(f"TOPIC: {title.upper()}")
    notes.append(f"═══════════════════════════════════════════════════════════\n")
    
    topic_count = 1
    
    for segment in topics[:12]:  # Limit to 12 sections
        title_clean = segment['title']
        content = ' '.join(segment['content'])
        
        if not content or len(content) < 20:
            continue
        
        # Section heading
        notes.append(f"{topic_count}. {title_clean.upper()}")
        notes.append("-" * len(f"{topic_count}. {title_clean.upper()}"))
        
        # Definition/Explanation
        definitions = extract_key_definitions(content)
        if definitions:
            notes.append(f"\n► Definition:")
            notes.append(f"  {definitions[0]}\n")
        
        # Key Points
        key_points = extract_key_points(content)
        if key_points:
            notes.append(f"► Key Points:")
            for i, point in enumerate(key_points[:5], 1):
                notes.append(f"  {i}. {point}")
            notes.append("")
        
        # Characteristics/Features
        char_sentence = None
        for sent in content.split('.'):
            if any(word in sent.lower() for word in ['feature', 'characteristic', 'property', 'include']):
                char_sentence = sent.strip()
                break
        
        if char_sentence and len(char_sentence) > 20:
            notes.append(f"► Features:")
            # Extract items if they are listed
            items = char_sentence.split(',')
            for item in items[:5]:
                item = item.strip()
                if item and len(item) > 3:
                    notes.append(f"  • {item}")
            notes.append("")
        
        # Practical relevance
        notes.append(f"► Why Important for MCA: Fundamental concept used in programming, systems, and applications.")
        notes.append("\n")
        
        topic_count += 1
    
    return notes

def summarize_text(text):
    """Generate exam-oriented summary using Gemini AI with key rotation"""
    if not text or len(text.strip()) < 100:
        return "Unable to generate summary. Uploaded text is too short (minimum 100 characters required)."
    
    # Clean text before sending to Gemini
    cleaned_text = clean_text(text)
    if not cleaned_text or len(cleaned_text) < 50:
        return "Could not extract meaningful content from PDF. Please ensure the file contains readable text."
    
    # Try Gemini AI with key rotation
    if GEMINI_ENABLED and GEMINI_API_KEYS:
        keys_tried = 0
        max_attempts = len(GEMINI_API_KEYS)
        
        while keys_tried < max_attempts:
            try:
                # Configure with current key
                current_key = get_current_api_key()
                configure_gemini_with_key(current_key)
                model = genai.GenerativeModel('gemini-2.5-flash')
                
                # Use EXACT prompt as provided
                prompt = f"""You are a university-level AI tutor creating STUDY NOTES from academic material for MCA students.

🎯 TASK:
Convert the input document into clear, structured, exam-ready study notes that are visually clean and readable on web/mobile apps.

⚡ FORMAT RULES:
1. Use clear headings for units/topics:
   - Unit Title
   - Subtopic Title
2. Definitions: 1-2 sentences per concept, bold the term.
3. Detailed Explanation: 3-5 sentences maximum per paragraph for readability.
4. Key Characteristics: list as 3-6 concise bullet points.
5. Practical Examples: 1-2 sentences only.
6. Comparisons: only if relevant, use a small bullet or table (avoid huge tables).
7. Key Exam-Oriented Takeaways: 3-5 bullets per topic.
8. Keep paragraphs short (≤5 sentences) and visually separate sections with empty lines.
9. Avoid excessive markdown symbols; use bold or italics only for headings/terms.
10. Do NOT produce giant walls of text. Keep each section easy to scan.

📌 GOAL:
Output should look clean in a UI:
- Separate headings, bullets, and paragraphs
- Easy to read on both mobile and desktop
- Exam-ready content without clutter

INPUT ACADEMIC MATERIAL:
{cleaned_text}"""
                
                response = model.generate_content(prompt)
                summary = response.text
                
                # Validate response
                if summary and len(summary) > 200:
                    print(f"✓ Exam-oriented summary generated using Gemini AI (Key {CURRENT_KEY_INDEX + 1}/{len(GEMINI_API_KEYS)})")
                    return summary
                else:
                    print("⚠ Gemini returned insufficient response")
                    
            except Exception as e:
                error_str = str(e).lower()
                
                # Check if it's a quota exceeded error
                if '429' in str(e) or 'quota' in error_str or 'exceeded' in error_str:
                    print(f"⚠ Quota exceeded for Key {CURRENT_KEY_INDEX + 1}, switching to next key...")
                    next_key = get_next_api_key()
                    print(f"   Trying Key {CURRENT_KEY_INDEX + 1}/{len(GEMINI_API_KEYS)}")
                    keys_tried += 1
                else:
                    print(f"⚠ Gemini API error: {e}")
                    return generate_fallback_summary(cleaned_text)
        
        print("⚠ All API keys exhausted or failed")
    
    # Fallback: Basic structured summary
    print("Using fallback summarization (Gemini unavailable)")
    return generate_fallback_summary(cleaned_text)

def generate_fallback_summary(text):
    """Generate basic summary without Gemini"""
    if not text or len(text.strip()) < 50:
        return "Could not generate summary from PDF content."
    
    # Simple extraction-based summary
    sentences = text.split('.')
    meaningful_sentences = [s.strip() for s in sentences if len(s.strip()) > 20]
    
    if not meaningful_sentences:
        return "PDF content could not be summarized."
    
    summary = "**Summary of PDF Content**\n\n"
    
    # Group sentences into sections
    for i, sentence in enumerate(meaningful_sentences[:15], 1):
        summary += f"{i}. {sentence}.\n"
    
    return summary

def extract_keywords(text, num_keywords=15):
    """Extract important keywords from text"""
    if not text:
        return []
    
    # Simple keyword extraction: get common words that are meaningful
    stop_words = {
        'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
        'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
        'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
        'could', 'should', 'may', 'might', 'must', 'can', 'this', 'that',
        'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they'
    }
    
    # Convert to lowercase and split into words
    words = text.lower().split()
    
    # Filter words: remove stop words, short words, and duplicates
    keywords = []
    seen = set()
    
    for word in words:
        # Clean word of punctuation
        clean_word = ''.join(c for c in word if c.isalnum())
        
        if (clean_word not in stop_words and 
            len(clean_word) > 4 and 
            clean_word not in seen and
            clean_word.isalpha()):
            keywords.append(clean_word.capitalize())
            seen.add(clean_word)
            
            if len(keywords) >= num_keywords:
                break
    
    return keywords if keywords else ["No keywords extracted"]

def generate_mcqs(text, difficulty='medium', num_questions=18):
    """Generate high-quality exam-level MCQs using Gemini AI with key rotation"""
    import json
    
    if not text or len(text.strip()) < 100:
        return []
    
    # Clean text before sending to Gemini
    cleaned_text = clean_text(text)
    if not cleaned_text or len(cleaned_text) < 50:
        return []
    
    # Try Gemini AI with key rotation
    if GEMINI_ENABLED and GEMINI_API_KEYS:
        keys_tried = 0
        max_attempts = len(GEMINI_API_KEYS)
        
        while keys_tried < max_attempts:
            try:
                # Configure with current key
                current_key = get_current_api_key()
                configure_gemini_with_key(current_key)
                model = genai.GenerativeModel('gemini-2.5-flash')
                
                difficulty_map = {
                    'easy': 'Easy (definitions and basic concepts)',
                    'medium': 'Medium (working, applications, and comparisons)',
                    'hard': 'Hard (analytical and difference-based questions)'
                }
                
                # Use EXACT prompt as provided
                prompt = f"""You are a senior university exam paper setter with 20+ years experience.

Your task: Generate EXAM-QUALITY multiple-choice questions from the given academic content.

CRITICAL RULES (MUST FOLLOW):
- Questions MUST be based on actual content from the material
- NO hypothetical or made-up questions
- NO questions about topics not in the material
- Each question tests a distinct concept
- All 4 options must be plausible (not obviously wrong)
- Correct answer MUST be scientifically/factually correct
- Incorrect options must be realistic misconceptions

DIFFICULTY LEVELS:
Easy: Definition-based, concept recognition, single-fact recall
Medium: Application-based, cause-effect, practical scenarios, comparing 2-3 concepts
Hard: Analytical, scenario-based, comparing/contrasting multiple concepts, synthesis

QUESTION FORMAT:
- Use clear, professional language
- No ambiguous phrasing
- Each question stands alone (no dependencies)
- Include 1-2 keywords from material for context

TOTAL: {num_questions} questions
DIFFICULTY: {difficulty_map.get(difficulty, 'Medium (working, applications, and comparisons)')}

Return ONLY valid JSON array (no other text):
[
  {{
    "question": "What is/are/define/explain... specific concept from material?",
    "options": ["Correct answer with detail", "Common misconception 1", "Common misconception 2", "Related but wrong concept"],
    "correctAnswer": 0
  }},
  ...
]

INPUT MATERIAL:
{cleaned_text}"""
                
                response = model.generate_content(prompt)
                response_text = response.text.strip()
                
                # Extract JSON array
                start_idx = response_text.find('[')
                end_idx = response_text.rfind(']') + 1
                
                if start_idx != -1 and end_idx > start_idx:
                    json_str = response_text[start_idx:end_idx]
                    questions = json.loads(json_str)
                    
                    # Validate questions
                    valid_questions = []
                    for q in questions[:num_questions]:
                        if (isinstance(q, dict) and
                            'question' in q and 'options' in q and 'correctAnswer' in q and
                            isinstance(q['options'], list) and len(q['options']) == 4 and
                            isinstance(q['correctAnswer'], int) and 0 <= q['correctAnswer'] < 4):
                            valid_questions.append(q)
                    
                    if len(valid_questions) >= 5:  # At least some valid questions
                        print(f"✓ Generated {len(valid_questions)} exam-quality MCQs ({difficulty} level) (Key {CURRENT_KEY_INDEX + 1}/{len(GEMINI_API_KEYS)})")
                        return valid_questions[:num_questions]
                    else:
                        print(f"⚠ Insufficient valid questions from Gemini")
                else:
                    print("⚠ Invalid JSON response format from Gemini")
                    
            except json.JSONDecodeError as e:
                print(f"⚠ JSON parsing error: {e}")
                return generate_fallback_mcqs(cleaned_text, difficulty, num_questions)
            except Exception as e:
                error_str = str(e).lower()
                
                # Check if it's a quota exceeded error
                if '429' in str(e) or 'quota' in error_str or 'exceeded' in error_str:
                    print(f"⚠ Quota exceeded for Key {CURRENT_KEY_INDEX + 1}, switching to next key...")
                    next_key = get_next_api_key()
                    print(f"   Trying Key {CURRENT_KEY_INDEX + 1}/{len(GEMINI_API_KEYS)}")
                    keys_tried += 1
                else:
                    print(f"⚠ Gemini API error: {e}")
                    return generate_fallback_mcqs(cleaned_text, difficulty, num_questions)
        
        print("⚠ All API keys exhausted or failed")
    
    # Fallback: Generate basic MCQs
    print(f"Using fallback MCQ generation ({difficulty} level)")
    return generate_fallback_mcqs(cleaned_text, difficulty, num_questions)

def generate_fallback_mcqs(text, difficulty, num_questions):
    """Generate basic fallback MCQs without Gemini"""
    import random
    
    if not text:
        return []
    
    sentences = text.replace('\n', ' ').split('.')
    sentences = [s.strip() for s in sentences if len(s.strip()) > 20]
    
    if not sentences:
        return []
    
    questions = []
    random.shuffle(sentences)
    
    for i, sentence in enumerate(sentences[:num_questions]):
        words = sentence.split()
        if len(words) < 5:
            continue
        
        if difficulty == 'easy':
            # Simple definition question
            key_term = words[0] if words else 'concept'
            question_text = f"What is the main idea about {key_term}?"
            correct = sentence[:60]
            options = [correct, "Not relevant", "Alternative concept", "Incorrect definition"]
            
        elif difficulty == 'medium':
            # Conceptual question
            question_text = f"Based on the content, which statement best explains: {' '.join(words[:5])}...?"
            correct = sentence[:60]
            idx = i + 1 if i + 1 < len(sentences) else 0
            options = [correct, sentences[idx][:60] if idx < len(sentences) else "Option", "Wrong statement", "None"]
            
        else:  # hard
            # Analytical question
            question_text = f"How would you apply the concept of {words[0]} in a real-world scenario?"
            correct = f"Using {words[-2] if len(words) > 1 else 'this'} as described in the material"
            options = [correct, "It cannot be applied", "Only in theoretical context", "Opposite approach"]
        
        # Shuffle and find correct index
        random.shuffle(options)
        correct_index = options.index(correct) if correct in options else 0
        
        questions.append({
            'question': question_text,
            'options': options[:4],  # Ensure 4 options
            'correctAnswer': correct_index
        })
    
    return questions[:num_questions]

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        "status": "success",
        "message": "Smart Study Assistant API is running"
    }), 200

@app.route('/register', methods=['POST'])
def register():
    """Register a new user"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        data = request.get_json()

        # Validate required fields
        if not data.get('fullName') or not data.get('email') or not data.get('password'):
            return jsonify({"message": "All fields are required"}), 400

        # Validate email format
        if not is_valid_email(data.get('email')):
            return jsonify({"message": "Invalid email format"}), 400

        # Validate password length
        if len(data.get('password')) < 6:
            return jsonify({"message": "Password must be at least 6 characters"}), 400

        # Check if email already exists
        existing_user = db.users.find_one({"email": data.get('email')})
        if existing_user:
            return jsonify({"message": "Email already registered"}), 409

        # Hash password
        hashed_password = generate_password_hash(data.get('password'))

        # Create user document
        user = {
            "fullName": data.get('fullName'),
            "email": data.get('email'),
            "password": hashed_password,
            "createdAt": datetime.utcnow()
        }

        # Insert user into database
        result = db.users.insert_one(user)

        return jsonify({
            "message": "User registered successfully",
            "userId": str(result.inserted_id)
        }), 201

    except Exception as e:
        print(f"Registration error: {e}")
        return jsonify({"message": "Registration failed"}), 500

@app.route('/login', methods=['POST'])
def login():
    """Login user"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        data = request.get_json()

        # Validate required fields
        if not data.get('email') or not data.get('password'):
            return jsonify({"message": "Email and password are required"}), 400

        # Find user by email
        user = db.users.find_one({"email": data.get('email')})
        
        if not user:
            return jsonify({"message": "Invalid email or password"}), 401

        # Verify password
        if not check_password_hash(user['password'], data.get('password')):
            return jsonify({"message": "Invalid email or password"}), 401

        return jsonify({
            "message": "Login successful",
            "email": user['email'],
            "fullName": user['fullName']
        }), 200

    except Exception as e:
        print(f"Login error: {e}")
        return jsonify({"message": "Login failed"}), 500

@app.route('/admin-login', methods=['POST'])
def admin_login():
    """Admin login"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        data = request.get_json()

        # Validate required fields
        if not data.get('email') or not data.get('password'):
            return jsonify({"message": "Email and password are required"}), 400

        # Check admin credentials (you can modify this to check a separate admin collection)
        # For now, using hardcoded demo credentials - change these in production!
        ADMIN_EMAIL = os.getenv('ADMIN_EMAIL', 'admin@smartstudy.com')
        ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD', 'admin123')
        
        if data.get('email') == ADMIN_EMAIL and data.get('password') == ADMIN_PASSWORD:
            return jsonify({
                "message": "Admin login successful",
                "email": ADMIN_EMAIL,
                "role": "admin"
            }), 200
        
        return jsonify({"message": "Invalid admin credentials"}), 401

    except Exception as e:
        print(f"Admin login error: {e}")
        return jsonify({"message": "Admin login failed"}), 500

@app.route('/upload', methods=['POST'])
def upload_pdf():
    """Upload and process PDF file"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        # Check if file exists
        if 'file' not in request.files:
            return jsonify({"message": "No file provided"}), 400

        file = request.files['file']
        user_email = request.form.get('userEmail')

        # Validate file
        if file.filename == '':
            return jsonify({"message": "No file selected"}), 400

        if not file.filename.endswith('.pdf'):
            return jsonify({"message": "Only PDF files are allowed"}), 400

        # Extract text from PDF
        try:
            pdf_reader = PdfReader(file)
            text = ""
            
            for page_num in range(len(pdf_reader.pages)):
                page = pdf_reader.pages[page_num]
                text += page.extract_text()

            if not text.strip():
                return jsonify({"message": "Could not extract text from PDF"}), 400

        except Exception as e:
            print(f"PDF extraction error: {e}")
            return jsonify({"message": "Error reading PDF file"}), 400

        # Generate summary and keywords
        summary = summarize_text(text)
        keywords = extract_keywords(text)

        # Store in MongoDB
        document = {
            "userEmail": user_email,
            "filename": file.filename,
            "fileSize": len(file.read()),
            "extractedText": text,
            "summary": summary,
            "keywords": keywords,
            "uploadedAt": datetime.utcnow()
        }

        # Reset file pointer after read
        file.seek(0)

        result = db.documents.insert_one(document)

        return jsonify({
            "message": "PDF uploaded and processed successfully",
            "documentId": str(result.inserted_id),
            "filename": file.filename,
            "textLength": len(text)
        }), 201

    except Exception as e:
        print(f"Upload error: {e}")
        return jsonify({"message": "Upload failed"}), 500

@app.route('/summary', methods=['GET'])
def get_summary():
    """Get summary for user's document (latest or by ID)"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        user_email = request.args.get('email')
        doc_id = request.args.get('doc_id')
        
        if not user_email:
            return jsonify({"message": "Email parameter required"}), 400

        # Get specific document by ID or latest
        if doc_id:
            try:
                document = db.documents.find_one({
                    "_id": ObjectId(doc_id),
                    "userEmail": user_email
                })
            except:
                document = None
        else:
            # Get the latest document for user
            document = db.documents.find_one(
                {"userEmail": user_email},
                sort=[("uploadedAt", -1)]
            )

        if not document:
            return jsonify({"message": "No documents found", "summary": ""}), 404

        # Return summary
        return jsonify({
            "summary": document.get("summary", ""),
            "filename": document.get("filename", ""),
            "uploadedAt": str(document.get("uploadedAt", ""))
        }), 200

    except Exception as e:
        print(f"Summary error: {e}")
        return jsonify({"message": "Error retrieving summary"}), 500

@app.route('/keywords', methods=['GET'])
def get_keywords():
    """Get keywords for user's document (latest or by ID)"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        user_email = request.args.get('email')
        doc_id = request.args.get('doc_id')
        
        if not user_email:
            return jsonify({"message": "Email parameter required"}), 400

        # Get specific document by ID or latest
        if doc_id:
            try:
                document = db.documents.find_one({
                    "_id": ObjectId(doc_id),
                    "userEmail": user_email
                })
            except:
                document = None
        else:
            # Get the latest document for user
            document = db.documents.find_one(
                {"userEmail": user_email},
                sort=[("uploadedAt", -1)]
            )

        if not document:
            return jsonify({"message": "No documents found", "keywords": []}), 404

        # Return keywords
        return jsonify({
            "keywords": document.get("keywords", []),
            "filename": document.get("filename", "")
        }), 200

    except Exception as e:
        print(f"Keywords error: {e}")
        return jsonify({"message": "Error retrieving keywords"}), 500

@app.route('/quiz', methods=['GET'])
def get_quiz():
    """Get quiz questions based on difficulty level (latest or by ID)"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        user_email = request.args.get('email')
        difficulty = request.args.get('level', 'medium')
        doc_id = request.args.get('doc_id')

        if not user_email:
            return jsonify({"message": "Email parameter required"}), 400

        # Validate difficulty level
        if difficulty not in ['easy', 'medium', 'hard']:
            difficulty = 'medium'

        # Get specific document by ID or latest
        if doc_id:
            try:
                document = db.documents.find_one({
                    "_id": ObjectId(doc_id),
                    "userEmail": user_email
                })
            except:
                document = None
        else:
            # Get the latest document for user
            document = db.documents.find_one(
                {"userEmail": user_email},
                sort=[("uploadedAt", -1)]
            )

        if not document:
            return jsonify({
                "message": "No documents found",
                "questions": []
            }), 404

        # Generate questions if not already stored
        extracted_text = document.get("extractedText", "")
        
        if not extracted_text:
            return jsonify({
                "message": "No text extracted from document",
                "questions": []
            }), 400

        # Generate MCQs based on difficulty
        questions = generate_mcqs(extracted_text, difficulty=difficulty, num_questions=10)

        if not questions:
            return jsonify({
                "message": "Could not generate questions",
                "questions": []
            }), 400

        # Store questions in database for future reference
        db.documents.update_one(
            {"_id": document["_id"]},
            {"$set": {f"quiz_{difficulty}": questions}}
        )

        return jsonify({
            "message": "Questions generated successfully",
            "questions": questions,
            "difficulty": difficulty,
            "filename": document.get("filename", "")
        }), 200

    except Exception as e:
        print(f"Quiz error: {e}")
        return jsonify({"message": "Error generating quiz"}), 500

@app.route('/api/study/notes', methods=['GET'])
def get_notes():
    """Get all study notes"""
    if db is None:
        return jsonify({"error": "Database not connected"}), 500
    
    try:
        notes = db.notes.find({}, {'_id': 0})
        notes_list = list(notes)
        return jsonify(notes_list), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/study/notes', methods=['POST'])
def create_note():
    """Create a new study note"""
    if db is None:
        return jsonify({"error": "Database not connected"}), 500
    
    try:
        data = request.get_json()
        db.notes.insert_one(data)
        return jsonify({"message": "Note created successfully"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/pdf-history', methods=['GET'])
def get_pdf_history():
    """Get all PDF documents for a user (PDF history)"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        user_email = request.args.get('email')

        if not user_email:
            return jsonify({"message": "Email parameter required"}), 400

        # Get all documents for the user, sorted by upload date (newest first)
        documents = list(db.documents.find(
            {"userEmail": user_email},
            sort=[("uploadedAt", -1)],
            projection={
                "_id": 1,
                "filename": 1,
                "uploadedAt": 1,
                "summary": 1,
                "keywords": 1,
                "quiz_easy": 1,
                "quiz_medium": 1,
                "quiz_hard": 1
            }
        ))

        # Convert to JSON-friendly format
        pdf_history = []
        for doc in documents:
            pdf_history.append({
                "id": str(doc["_id"]),
                "filename": doc.get("filename", "Untitled PDF"),
                "uploadedAt": str(doc.get("uploadedAt", "")),
                "hasSummary": bool(doc.get("summary")),
                "hasQuiz": bool(doc.get("quiz_easy") or doc.get("quiz_medium") or doc.get("quiz_hard")),
                "keywordCount": len(doc.get("keywords", []))
            })

        return jsonify({
            "message": "PDF history retrieved successfully",
            "history": pdf_history,
            "totalPDFs": len(pdf_history)
        }), 200

    except Exception as e:
        print(f"PDF history error: {e}")
        return jsonify({"message": "Error retrieving PDF history"}), 500

@app.route('/delete-pdf', methods=['POST', 'OPTIONS'])
def delete_pdf():
    """Delete a PDF document for a user"""
    if request.method == 'OPTIONS':
        return '', 204
        
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        user_email = request.args.get('email')
        doc_id = request.args.get('doc_id')

        print(f"Delete PDF request - email: {user_email}, doc_id: {doc_id}")

        if not user_email or not doc_id:
            return jsonify({"message": "Email and doc_id parameters required"}), 400

        # Convert doc_id to ObjectId
        try:
            from bson.objectid import ObjectId
            pdf_object_id = ObjectId(doc_id)
        except Exception as e:
            print(f"Invalid ObjectId format: {doc_id} - {e}")
            return jsonify({"message": "Invalid PDF ID format"}), 400

        # Delete document (with security check to ensure user owns it)
        result = db.documents.delete_one({
            "_id": pdf_object_id,
            "userEmail": user_email
        })

        print(f"Delete result: {result.deleted_count} documents deleted")

        if result.deleted_count == 0:
            return jsonify({"message": "PDF not found or unauthorized"}), 404

        return jsonify({
            "message": "PDF deleted successfully"
        }), 200

    except Exception as e:
        print(f"Delete PDF error: {e}")
        return jsonify({"message": f"Error deleting PDF: {str(e)}"}), 500



@app.route('/admin-stats', methods=['GET'])
def admin_stats():
    """Get admin dashboard statistics"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        # Get total users (distinct emails in users collection)
        total_users = db.users.count_documents({})
        
        # Get total PDFs
        total_pdfs = db.documents.count_documents({})
        
        # Get total quiz results
        total_quiz_results = db.quiz_results.count_documents({})
        
        # Calculate average quiz score
        pipeline = [
            {"$group": {"_id": None, "avgScore": {"$avg": "$score"}}}
        ]
        avg_score_result = list(db.quiz_results.aggregate(pipeline))
        avg_score = avg_score_result[0]["avgScore"] if avg_score_result else 0
        
        return jsonify({
            "stats": {
                "totalUsers": total_users,
                "totalPDFs": total_pdfs,
                "totalQuizzes": total_quiz_results,
                "avgScore": round(avg_score, 1)
            }
        }), 200

    except Exception as e:
        print(f"Admin stats error: {e}")
        return jsonify({"message": "Error retrieving statistics"}), 500

@app.route('/admin-users', methods=['GET'])
def admin_users():
    """Get list of all users with their statistics"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        users_list = []
        
        # Get all users
        users = db.users.find({}, {"password": 0})  # Exclude password
        
        for user in users:
            # Count PDFs for this user
            pdf_count = db.documents.count_documents({"userEmail": user["email"]})
            
            # Get quiz count for this user
            quiz_count = db.quiz_results.count_documents({"userEmail": user["email"]})
            
            # Get average score for this user
            pipeline = [
                {"$match": {"userEmail": user["email"]}},
                {"$group": {"_id": None, "avgScore": {"$avg": "$score"}}}
            ]
            avg_score_result = list(db.quiz_results.aggregate(pipeline))
            avg_score = avg_score_result[0]["avgScore"] if avg_score_result else 0
            
            users_list.append({
                "id": str(user["_id"]),
                "email": user["email"],
                "fullName": user.get("fullName", ""),
                "createdAt": str(user.get("createdAt", "")),
                "pdfCount": pdf_count,
                "quizCount": quiz_count,
                "avgScore": round(avg_score, 1)
            })
        
        return jsonify({
            "users": users_list,
            "totalUsers": len(users_list)
        }), 200

    except Exception as e:
        print(f"Admin users error: {e}")
        return jsonify({"message": "Error retrieving users"}), 500

@app.route('/admin-pdfs', methods=['GET'])
def admin_pdfs():
    """Get list of all uploaded PDFs"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        pdfs_list = []
        
        # Get all documents
        documents = db.documents.find({}, sort=[("uploadedAt", -1)])
        
        for doc in documents:
            pdfs_list.append({
                "id": str(doc["_id"]),
                "filename": doc.get("filename", "Unknown"),
                "userEmail": doc.get("userEmail", ""),
                "uploadedAt": str(doc.get("uploadedAt", "")),
                "hasQuiz": bool(doc.get("quiz_easy") or doc.get("quiz_medium") or doc.get("quiz_hard")),
                "hasSummary": bool(doc.get("summary")),
                "keywordCount": len(doc.get("keywords", []))
            })
        
        return jsonify({
            "pdfs": pdfs_list,
            "totalPDFs": len(pdfs_list)
        }), 200

    except Exception as e:
        print(f"Admin PDFs error: {e}")
        return jsonify({"message": "Error retrieving PDFs"}), 500

@app.route('/delete-user', methods=['POST', 'OPTIONS'])
def delete_user():
    """Delete a user and all their associated data (admin only)"""
    if request.method == 'OPTIONS':
        return '', 204
        
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        from bson.objectid import ObjectId
        
        user_email = request.args.get('email')
        user_id = request.args.get('user_id')

        print(f"Delete user request - email: {user_email}, user_id: {user_id}")

        if not (user_email or user_id):
            return jsonify({"message": "Email or user_id parameter required"}), 400

        # Build query
        query = {}
        if user_id:
            try:
                query["_id"] = ObjectId(user_id)
            except:
                return jsonify({"message": "Invalid user ID format"}), 400
        elif user_email:
            query["email"] = user_email

        # Delete the user
        user_result = db.users.delete_one(query)
        
        if user_result.deleted_count == 0:
            return jsonify({"message": "User not found"}), 404

        # Delete all PDFs for this user
        pdf_query = {"userEmail": user_email} if user_email else {}
        if user_id:
            # If deleting by user_id, first get the user's email
            user = db.users.find_one({"_id": ObjectId(user_id)})
            if user:
                pdf_query = {"userEmail": user["email"]}
        
        db.documents.delete_many(pdf_query)
        
        # Delete all quiz results for this user
        db.quiz_results.delete_many(pdf_query)

        print(f"User deleted successfully: {user_email or user_id}")

        return jsonify({
            "message": "User and associated data deleted successfully"
        }), 200

    except Exception as e:
        print(f"Delete user error: {e}")
        return jsonify({"message": f"Error deleting user: {str(e)}"}), 500


@app.route('/delete-user-pdf', methods=['POST', 'OPTIONS'])
def delete_user_pdf():
    """Delete a specific PDF (admin only)"""
    if request.method == 'OPTIONS':
        return '', 204
        
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        from bson.objectid import ObjectId
        
        pdf_id = request.args.get('pdf_id')
        user_email = request.args.get('email')  # Optional, for verification

        print(f"Delete user PDF request - pdf_id: {pdf_id}, email: {user_email}")

        if not pdf_id:
            return jsonify({"message": "pdf_id parameter required"}), 400

        # Convert pdf_id to ObjectId
        try:
            pdf_object_id = ObjectId(pdf_id)
        except Exception as e:
            print(f"Invalid ObjectId format: {pdf_id} - {e}")
            return jsonify({"message": "Invalid PDF ID format"}), 400

        # Delete the PDF
        query = {"_id": pdf_object_id}
        if user_email:
            query["userEmail"] = user_email
            
        result = db.documents.delete_one(query)

        if result.deleted_count == 0:
            return jsonify({"message": "PDF not found"}), 404

        print(f"PDF deleted successfully: {pdf_id}")

        return jsonify({
            "message": "PDF deleted successfully"
        }), 200

    except Exception as e:
        print(f"Delete PDF error: {e}")
        return jsonify({"message": f"Error deleting PDF: {str(e)}"}), 500


@app.route('/edit-user', methods=['POST', 'OPTIONS'])
def edit_user():
    """Edit user information (full name and email by admin)"""
    if request.method == 'OPTIONS':
        return '', 204
        
    if db is None:
        return jsonify({"message": "Database connection error"}), 500
    
    try:
        from bson.objectid import ObjectId
        
        user_id = request.args.get('user_id')
        data = request.get_json()
        
        if not user_id:
            return jsonify({"message": "user_id parameter required"}), 400
        
        if not data or 'fullName' not in data or 'email' not in data:
            return jsonify({"message": "fullName and email are required"}), 400
        
        full_name = data['fullName'].strip()
        email = data['email'].strip().lower()
        
        # Validate email format
        if not is_valid_email(email):
            return jsonify({"message": "Invalid email format"}), 400
        
        if not full_name:
            return jsonify({"message": "Full name cannot be empty"}), 400
        
        # Convert user_id to ObjectId
        try:
            user_object_id = ObjectId(user_id)
        except Exception as e:
            print(f"Invalid ObjectId format: {user_id} - {e}")
            return jsonify({"message": "Invalid user ID format"}), 400
        
        # Check if the new email is already taken by another user
        existing_user = db.users.find_one({
            "_id": {"$ne": user_object_id},
            "email": email
        })
        
        if existing_user:
            return jsonify({"message": "Email already in use by another user"}), 400
        
        # Update the user
        update_result = db.users.update_one(
            {"_id": user_object_id},
            {"$set": {
                "fullName": full_name,
                "email": email,
                "updatedAt": datetime.now()
            }}
        )
        
        if update_result.matched_count == 0:
            return jsonify({"message": "User not found"}), 404
        
        # If email was changed, update all related documents
        if update_result.modified_count > 0:
            # Get old email to update documents
            old_user = db.users.find_one({"_id": user_object_id})
            old_email = old_user.get("email") if old_user else None
            
            # We don't need to update old email since we just set the new one
            # But we should update documents if email changed
            old_user_data = db.users.find_one({"_id": user_object_id})
            
            # Find documents with the user's old email references if needed
            # For now we'll just return success since we updated the user record
        
        print(f"User updated successfully: {user_id} - new email: {email}")
        
        return jsonify({
            "message": "User updated successfully",
            "id": user_id,
            "fullName": full_name,
            "email": email
        }), 200
    
    except Exception as e:
        print(f"Edit user error: {e}")
        return jsonify({"message": f"Error updating user: {str(e)}"}), 500


@app.route('/admin-quiz-results', methods=['GET'])
def admin_quiz_results():
    """Get all quiz results with user details"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        results_list = []
        
        # Get all quiz results
        results = db.quiz_results.find({}, sort=[("completedAt", -1)])
        
        for result in results:
            results_list.append({
                "id": str(result["_id"]),
                "userEmail": result.get("userEmail", ""),
                "score": result.get("score", 0),
                "totalQuestions": result.get("totalQuestions", 0),
                "difficulty": result.get("difficulty", "medium"),
                "completedAt": str(result.get("completedAt", "")),
                "percentage": round((result.get("score", 0) / result.get("totalQuestions", 1)) * 100, 1) if result.get("totalQuestions") else 0
            })
        
        return jsonify({
            "quizResults": results_list,
            "totalResults": len(results_list)
        }), 200

    except Exception as e:
        print(f"Admin quiz results error: {e}")
        return jsonify({"message": "Error retrieving quiz results"}), 500

@app.route('/save-quiz-result', methods=['POST'])
def save_quiz_result():
    """Save quiz result when user completes a quiz"""
    if db is None:
        return jsonify({"message": "Database connection error"}), 500

    try:
        data = request.get_json()
        
        # Validate required fields
        if not data.get('userEmail') or 'score' not in data:
            return jsonify({"message": "Email and score are required"}), 400
        
        # Create quiz result document
        quiz_result = {
            "userEmail": data.get('userEmail'),
            "score": data.get('score'),
            "totalQuestions": data.get('totalQuestions', 10),
            "difficulty": data.get('difficulty', 'medium'),
            "documentId": data.get('documentId'),
            "completedAt": datetime.utcnow()
        }
        
        result = db.quiz_results.insert_one(quiz_result)
        
        return jsonify({
            "message": "Quiz result saved successfully",
            "resultId": str(result.inserted_id)
        }), 201

    except Exception as e:
        print(f"Save quiz result error: {e}")
        return jsonify({"message": "Error saving quiz result"}), 500


def generate_flashcards(text, num_cards=20):
    """Generate flashcards (question-answer pairs) using Gemini AI with key rotation"""
    import json
    
    if not text or len(text.strip()) < 100:
        return []
    
    # Clean text before sending to Gemini
    cleaned_text = clean_text(text)
    if not cleaned_text or len(cleaned_text) < 50:
        return []
    
    # Try Gemini AI with key rotation
    if GEMINI_ENABLED and GEMINI_API_KEYS:
        keys_tried = 0
        max_attempts = len(GEMINI_API_KEYS)
        
        while keys_tried < max_attempts:
            try:
                # Configure with current key
                current_key = get_current_api_key()
                configure_gemini_with_key(current_key)
                model = genai.GenerativeModel('gemini-2.5-flash')
                
                # Use EXACT prompt optimized for flashcards
                prompt = f"""You are an expert educational flashcard creator for university students.

Your task: Create high-quality flashcards (question-answer pairs) from the given academic material.

CRITICAL RULES (MUST FOLLOW):
- Each flashcard must be self-contained and independent
- Questions must be clear, concise, and specific
- Answers must be 1-3 sentences, comprehensive but brief
- Use active terminology from the material
- Focus on key concepts, definitions, and important facts
- Include conceptual understanding, not just memorization
- Difficulty should be appropriate for university-level students

FLASHCARD CREATION GUIDELINES:
- Question: Start with "What", "Define", "Explain", "Describe", "Compare"
- Answer: Use 1-3 sentences max, bullet points for complex concepts
- Cover different aspects: definitions, applications, examples, differences
- Include 2-3 flashcards about each major topic
- Total cards should be well-distributed across topics

TOTAL: {num_cards} flashcards

Return ONLY valid JSON array (no other text):
[
  {{
    "question": "Clear, specific question about a concept?",
    "answer": "Concise answer with key information (1-3 sentences)"
  }},
  ...
]

INPUT ACADEMIC MATERIAL:
{cleaned_text}"""
                
                response = model.generate_content(prompt)
                response_text = response.text.strip()
                
                # Extract JSON array
                start_idx = response_text.find('[')
                end_idx = response_text.rfind(']') + 1
                
                if start_idx != -1 and end_idx > start_idx:
                    json_str = response_text[start_idx:end_idx]
                    flashcards = json.loads(json_str)
                    
                    # Validate flashcards
                    valid_cards = []
                    for card in flashcards[:num_cards]:
                        if (isinstance(card, dict) and
                            'question' in card and 'answer' in card and
                            isinstance(card['question'], str) and
                            isinstance(card['answer'], str) and
                            len(card['question']) > 10 and
                            len(card['answer']) > 10):
                            valid_cards.append(card)
                    
                    if len(valid_cards) >= 5:  # At least some valid flashcards
                        print(f"✓ Generated {len(valid_cards)} flashcards (Key {CURRENT_KEY_INDEX + 1}/{len(GEMINI_API_KEYS)})")
                        return valid_cards[:num_cards]
                    else:
                        print(f"⚠ Insufficient valid flashcards from Gemini")
                else:
                    print("⚠ Invalid JSON response format from Gemini")
                    
            except json.JSONDecodeError as e:
                print(f"⚠ JSON parsing error: {e}")
                return generate_fallback_flashcards(cleaned_text, num_cards)
            except Exception as e:
                error_str = str(e).lower()
                
                # Check if it's a quota exceeded error
                if '429' in str(e) or 'quota' in error_str or 'exceeded' in error_str:
                    print(f"⚠ Quota exceeded for Key {CURRENT_KEY_INDEX + 1}, switching to next key...")
                    next_key = get_next_api_key()
                    print(f"   Trying Key {CURRENT_KEY_INDEX + 1}/{len(GEMINI_API_KEYS)}")
                    keys_tried += 1
                else:
                    print(f"⚠ Gemini API error: {e}")
                    return generate_fallback_flashcards(cleaned_text, num_cards)
        
        print("⚠ All API keys exhausted or failed")
    
    # Fallback: Generate basic flashcards
    print(f"Using fallback flashcard generation")
    return generate_fallback_flashcards(cleaned_text, num_cards)


def generate_fallback_flashcards(text, num_cards):
    """Generate basic fallback flashcards without Gemini"""
    if not text:
        return []
    
    sentences = text.replace('\n', ' ').split('.')
    sentences = [s.strip() for s in sentences if len(s.strip()) > 20]
    
    if not sentences:
        return []
    
    flashcards = []
    
    for i, sentence in enumerate(sentences[:num_cards]):
        words = sentence.split()
        if len(words) < 5:
            continue
        
        # Create simple Q&A from sentences
        # Question: what/define + key concept
        key_term = words[0].capitalize()
        question = f"What is {key_term.lower()}?"
        answer = sentence[:100].strip()
        
        flashcards.append({
            'question': question,
            'answer': answer
        })
    
    return flashcards[:num_cards]


@app.route('/flashcards', methods=['GET', 'OPTIONS'])
def get_flashcards():
    """Get flashcards for a user's PDF"""
    if request.method == 'OPTIONS':
        return '', 204
        
    if db is None:
        return jsonify({"message": "Database connection error"}), 500
    
    try:
        user_email = request.args.get('email')
        doc_id = request.args.get('doc_id')
        
        if not user_email:
            return jsonify({"message": "Email parameter required"}), 400
        
        # Get the document
        from bson.objectid import ObjectId
        
        # If doc_id provided, get specific document
        if doc_id:
            try:
                document = db.documents.find_one({
                    "_id": ObjectId(doc_id),
                    "userEmail": user_email
                })
            except Exception as e:
                print(f"Error finding document by ID: {e}")
                document = None
        else:
            # Get the most recent document for this user
            document = db.documents.find_one(
                {"userEmail": user_email},
                sort=[("uploadedAt", -1)]
            )
        
        if not document:
            return jsonify({"message": "No documents found. Please upload a PDF first."}), 404
        
        # Check if flashcards already exist
        if document.get("flashcards") and len(document.get("flashcards", [])) > 0:
            print(f"✓ Returning cached flashcards for {user_email}")
            return jsonify({
                "flashcards": document.get("flashcards", []),
                "totalCards": len(document.get("flashcards", []))
            }), 200
        
        # Generate flashcards if not present
        print(f"Generating flashcards for {user_email}...")
        text = document.get("extractedText", "") or document.get("text", "")
        
        if not text:
            return jsonify({"message": "No text content available in document. Try uploading a PDF first."}), 400
        
        # Generate flashcards
        flashcards = generate_flashcards(text, num_cards=20)
        
        if flashcards:
            # Save flashcards to database
            db.documents.update_one(
                {"_id": document["_id"]},
                {"$set": {"flashcards": flashcards, "flashcardsGeneratedAt": datetime.utcnow()}}
            )
            
            return jsonify({
                "flashcards": flashcards,
                "totalCards": len(flashcards)
            }), 200
        else:
            return jsonify({"message": "Could not generate flashcards. Using fallback generation..."}), 500
    
    except Exception as e:
        print(f"Flashcards error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"message": f"Error generating flashcards: {str(e)}"}), 500


@app.errorhandler(404)
def not_found(error):
    return jsonify({"error": "Endpoint not found"}), 404

@app.errorhandler(500)
def server_error(error):
    return jsonify({"error": "Internal server error"}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
