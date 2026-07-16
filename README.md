# Smart Study Assistant

A full-stack study assistant with a React frontend and Flask backend.

## Repository structure

- `backend/` - Python Flask API, MongoDB integration, Gemini AI support
- `frontend/` - React application

## Ready for GitHub

This repo is configured to ignore local files and secrets:
- `.gitignore` ignores `*.env`, `backend/.env`, `.venv/`, `node_modules/`, and build artifacts
- `backend/.env` should never be committed
- Use `backend/.env.example` as a template for local configuration

## Run locally

### Backend
1. Open a terminal in `backend/`
2. Install dependencies:
```bash
pip install -r requirements.txt
```
3. Copy `backend/.env.example` to `backend/.env` and add your real API key
4. Start MongoDB locally on `mongodb://localhost:27017/`
5. Run the backend:
```bash
python app.py
```

The backend will be available at `http://localhost:5000`

### Frontend
1. Open a terminal in `frontend/`
2. Install dependencies:
```bash
npm install
```
3. Start the React app:
```bash
npm start
```

The frontend will be available at `http://localhost:3000`

## Publishing to GitHub

1. Initialize git if needed:
```bash
git init
```
2. Add files:
```bash
git add .
```
3. Commit:
```bash
git commit -m "Initial commit"
```
4. Create a GitHub repo and push.

## Notes

- Do not commit `backend/.env` or any secret keys.
- If you want to include additional environment variables, add them to `backend/.env.example` and not to source control.
