# Netflix Dual Subtitles

A Chrome extension that displays dual subtitles on Netflix - original + translated using DeepL API.

## Features

- Shows two subtitle lines simultaneously (original + translation)
- Supports multiple languages (English, Chinese, Japanese, Korean, French, German, Spanish)
- Auto-detect source language
- Language selector overlay on video

## Project Structure

```
├── backend/          # Express server for DeepL translation
└── frontend/         # Chrome extension
```

## Setup

### 1. Backend

Deploy to Render (free):

1. Create a new Web Service on [render.com](https://render.com)
2. Connect your GitHub repo, set root directory to `backend`
3. Add environment variables:
   - `DEEPL_API_KEY` - your DeepL API key
   - `EXTENSION_SECRET` - any random string
4. Deploy

### 2. Frontend (Chrome Extension)

1. Update `frontend/content.js`:

```javascript
const TRANSLATION_API_URL = "https://your-render-url.onrender.com/translate";
const EXTENSION_SECRET = "your-secret";
```

2. Go to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" → select the `frontend` folder

## Usage

1. Open Netflix and play a video
2. Turn on Netflix subtitles
3. Use the language selector (bottom-right) to choose translation languages
