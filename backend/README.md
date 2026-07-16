# Smart Study Assistant - Backend

Python Flask backend API for Smart Study Assistant.

## Stack
- Python Flask
- MongoDB

## Installation

```bash
pip install -r requirements.txt
```

## MongoDB Setup

Make sure MongoDB is running locally on `mongodb://localhost:27017/`

## Development

```bash
python app.py
```

The API will run on `http://localhost:5000`

## API Endpoints

- `GET /api/health` - Health check
- `GET /api/study/notes` - Get all notes
- `POST /api/study/notes` - Create a new note
