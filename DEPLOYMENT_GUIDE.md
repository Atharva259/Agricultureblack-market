# agrigenis - Vercel Deployment & Firebase Integration Guide

This guide details how to deploy agrigenis to [Vercel](https://vercel.com) and configure Firebase Firestore integration.

---

## 1. Prerequisites
- A **Vercel** account (connected to GitHub).
- A **Gemini API Key** from Google AI Studio.
- A **Firebase Project** (configured with Firestore database).

---

## 2. Environment Variables on Vercel
In your Vercel Project Settings > **Environment Variables**, add the following production variables:

| Variable Name | Description | Example |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Your Google Gemini API Key | `AIzaSy...` |
| `FIREBASE_PROJECT_ID` | Your Firebase Project ID | `studio-6842302560-15f88` |
| `FIREBASE_API_KEY` | Firebase Web API Key | `AIzaSy...` |
| `FIREBASE_AUTH_DOMAIN` | Firebase Auth Domain | `your-project.firebaseapp.com` |
| `FIREBASE_STORAGE_BUCKET` | Firebase Storage Bucket | `your-project.firebasestorage.app` |

---

## 3. Deployment Steps via Vercel CLI or Git
1. Push your repository to GitHub.
2. Import the repository into Vercel.
3. Vercel will automatically detect `vercel.json` and build using `npm run build`.
4. Add the environment variables listed above in the Vercel dashboard.
5. Click **Deploy**.

---

## 4. Local Development & Fallback
If Firebase or Gemini API keys are not configured locally, agrigenis automatically falls back to a local JSON file storage store (`reports_store.json`), allowing full offline testing, report creation, sharing, expiration checks, and deletion verification without blocking on cloud setup.
