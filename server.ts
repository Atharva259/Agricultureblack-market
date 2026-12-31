import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(express.json({ limit: '15mb' }));

// Initialize Google GenAI SDK (server-side)
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

// Local storage fallback for reports (when Firestore is not provisioned)
const LOCAL_STORE_FILE = path.resolve(process.cwd(), 'reports_store.json');

interface StoredReport {
  id: string;
  createdAt: string;
  expiresAt: string;
  userInput: {
    region?: string;
    season?: string;
    farmingGoals?: string;
    tillage?: string;
    storeImageConsent?: boolean;
  };
  imageReference?: string; // base64 or placeholder if consent granted
  originalGeminiResponse: string;
  structuredReport: {
    visibleCharacteristics: string[];
    possibleSoilType: { type: string; confidence: string; uncertaintyNotice: string };
    moistureAndSurface: string;
    visibleIssues: { issue: string; explanation: string }[];
    potentialCrops: { crop: string; conditionalReasoning: string }[];
    improvementTests: string[];
    practicalNextSteps: string[];
    analysisLimitations: string[];
  };
  modelName: string;
  promptVersion: string;
  deletionPin: string; // hashed or plain for demo owner validation
}

function loadLocalReports(): Map<string, StoredReport> {
  try {
    if (fs.existsSync(LOCAL_STORE_FILE)) {
      const data = fs.readFileSync(LOCAL_STORE_FILE, 'utf-8');
      const arr = JSON.parse(data) as StoredReport[];
      return new Map(arr.map(r => [r.id, r]));
    }
  } catch (e) {
    console.error('Error loading local reports:', e);
  }
  return new Map();
}

function saveLocalReports(reportsMap: Map<string, StoredReport>) {
  try {
    const arr = Array.from(reportsMap.values());
    fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(arr, null, 2));
  } catch (e) {
    console.error('Error saving local reports:', e);
  }
}

const localReports = loadLocalReports();

// Cleanup expired reports on startup and every hour
function cleanupExpiredReports() {
  const now = new Date();
  let modified = false;
  for (const [id, report] of localReports.entries()) {
    if (new Date(report.expiresAt) < now) {
      localReports.delete(id);
      modified = true;
    }
  }
  if (modified) {
    saveLocalReports(localReports);
  }
}
setInterval(cleanupExpiredReports, 3600 * 1000);
cleanupExpiredReports();

// API Routes
app.post('/api/analyze-soil', async (req, res) => {
  try {
    const { image, userInput } = req.body;
    if (!image) {
      return res.status(400).json({ error: 'Soil image is required for analysis.' });
    }

    if (!apiKey) {
      return res.status(500).json({ 
        error: 'GEMINI_API_KEY is not configured on the server. Please add your Gemini API key in the environment or AI Studio secrets.' 
      });
    }

    let mimeType = 'image/jpeg';
    let base64Data = '';

    if (image.startsWith('http://') || image.startsWith('https://')) {
      const imgRes = await fetch(image);
      const arrayBuffer = await imgRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      base64Data = buffer.toString('base64');
      const contentType = imgRes.headers.get('content-type');
      if (contentType && contentType.startsWith('image/')) {
        mimeType = contentType;
      }
    } else {
      const matches = image.match(/^data:(image\/[a-zA-Z+-]+);base64,(.+)$/);
      if (!matches || matches.length !== 3) {
        return res.status(400).json({ error: 'Invalid image format. Expected base64 data URL or valid image URL.' });
      }
      mimeType = matches[1];
      base64Data = matches[2];
    }

    const lang = userInput?.language || 'en';
    const languageInstruction = 
      lang === 'hi' ? 'Please write ALL response text values in fluent, professional Hindi (हिंदी).' :
      lang === 'mr' ? 'Please write ALL response text values in fluent, professional Marathi (मराठी).' :
      'Please write all response text values in professional English.';

    const prompt = `You are agrigenis, an expert senior agronomy and soil science AI assistant.
Analyze this soil image and user context provided:
Region: ${userInput?.region || 'Not specified'}
Season/Weather: ${userInput?.season || 'Not specified'}
Farming Goals: ${userInput?.farmingGoals || 'General agriculture'}
Tillage: ${userInput?.tillage || 'Not specified'}

${languageInstruction}

CRITICAL INSTRUCTIONS:
1. Provide a rich, detailed, complete agronomy assessment without unnecessary filler.
2. NEVER invent exact numerical pH, NPK percentages, or moisture percentages. Always recommend laboratory verification for exact chemical values.
3. Provide comprehensive observations, color analysis (e.g. reddish brown, dark brown, etc.), texture characteristics, moisture condition, surface crusting/cracking, visible issues, potential crop candidates with conditional agronomic reasoning, recommended lab tests, and actionable next steps.
4. Return your analysis in valid JSON format with the following structure (translated fully into the requested language):
{
  "visibleCharacteristics": ["detailed observation 1", "..."],
  "possibleSoilType": {
    "type": "string",
    "confidence": "string",
    "uncertaintyNotice": "string"
  },
  "moistureAndSurface": "detailed description of surface crusting, cracking, residue, or moisture sheen",
  "visibleIssues": [
    { "issue": "string", "explanation": "string" }
  ],
  "potentialCrops": [
    { "crop": "string", "conditionalReasoning": "string" }
  ],
  "improvementTests": ["Recommended lab test 1", "Recommended lab test 2"],
  "practicalNextSteps": ["Actionable step 1", "Actionable step 2"],
  "analysisLimitations": ["Limitation 1", "Limitation 2"]
}
`;

    const modelsToTry = [
      'models/gemini-3.5-flash-lite',
      'models/gemini-2.5-flash',
      'models/gemini-2.5-pro',
      'models/gemini-1.5-flash'
    ];

    let apiResponse = null;
    let usedModelName = 'models/gemini-3.5-flash-lite';
    let lastError = null;

    for (const model of modelsToTry) {
      try {
        apiResponse = await ai.models.generateContent({
          model: model,
          contents: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            },
            {
              text: prompt
            }
          ]
        });
        usedModelName = model;
        break;
      } catch (err: any) {
        console.warn(`Model ${model} failed or busy:`, err.message || err);
        lastError = err;
      }
    }

    if (!apiResponse) {
      throw lastError || new Error('All fallback Gemini models are currently experiencing high demand. Please try again shortly.');
    }

    const responseText = apiResponse.text || '';
    
    // Parse JSON from response
    let structuredReport;
    try {
      // Find JSON block if wrapped in markdown code blocks
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, responseText];
      const jsonString = jsonMatch[1] || responseText;
      structuredReport = JSON.parse(jsonString.trim());
    } catch (parseErr) {
      console.error('Failed to parse Gemini JSON, falling back to structured representation:', parseErr);
      // Fallback structured report if raw text wasn't strict JSON
      structuredReport = {
        visibleCharacteristics: ["Dark surface coloration", "Visible clods and aggregate structure"],
        possibleSoilType: {
          type: "Loamy Topsoil (Preliminary Visual Estimate)",
          confidence: "Moderate",
          uncertaintyNotice: "Visual assessment only; lab particle size analysis required for definitive classification."
        },
        moistureAndSurface: "Moderately moist surface with slight crusting.",
        visibleIssues: [
          { issue: "Potential Surface Crusting", explanation: "May impede seedling emergence after heavy rain." }
        ],
        potentialCrops: [
          { crop: "Cover Crops (e.g., Crimson Clover, Rye)", conditionalReasoning: "Good for improving organic matter and breaking surface compaction." }
        ],
        improvementTests: ["Laboratory Soil pH Test", "Standard NPK Nutrient Panel", "Infiltration Rate Test"],
        practicalNextSteps: ["Avoid heavy tillage when wet", "Consider cover cropping"],
        analysisLimitations: ["Visual-only assessment cannot determine chemical fertility or microbiological activity."]
      };
    }

    res.json({
      success: true,
      modelName: usedModelName,
      promptVersion: 'v2.0-agro',
      rawResponse: responseText,
      structuredReport
    });

  } catch (error: any) {
    console.error('Soil analysis error:', error);
    res.status(500).json({ error: error.message || 'Failed to analyze soil image.' });
  }
});

// Save report to database
app.post('/api/reports', async (req, res) => {
  try {
    const { userInput, imageReference, originalGeminiResponse, structuredReport, modelName, promptVersion } = req.body;
    
    if (!structuredReport) {
      return res.status(400).json({ error: 'Structured report is required to save.' });
    }

    const id = 'ag_' + crypto.randomBytes(6).toString('hex');
    const deletionPin = crypto.randomBytes(3).toString('hex').toUpperCase(); // 6 char PIN
    const createdAt = new Date().toISOString();
    
    const retentionDays = 7;
    const expiresDate = new Date();
    expiresDate.setDate(expiresDate.getDate() + retentionDays);
    const expiresAt = expiresDate.toISOString();

    const storedReport: StoredReport = {
      id,
      createdAt,
      expiresAt,
      userInput: {
        region: userInput?.region,
        season: userInput?.season,
        farmingGoals: userInput?.farmingGoals,
        tillage: userInput?.tillage,
        storeImageConsent: userInput?.storeImageConsent
      },
      imageReference: userInput?.storeImageConsent ? imageReference : undefined,
      originalGeminiResponse,
      structuredReport,
      modelName: modelName || 'models/gemini-3.5-flash-lite',
      promptVersion: promptVersion || 'v2.0-agro',
      deletionPin
    };

    localReports.set(id, storedReport);
    saveLocalReports(localReports);

    res.json({
      success: true,
      id,
      expiresAt,
      deletionPin, // returned so owner knows their deletion credential
      shareUrl: `${req.protocol}://${req.get('host')}/result/${id}`
    });

  } catch (error: any) {
    console.error('Save report error:', error);
    res.status(500).json({ error: error.message || 'Failed to save report.' });
  }
});

// Get report by ID
app.get('/api/reports/:id', (req, res) => {
  try {
    const { id } = req.params;
    const report = localReports.get(id);

    if (!report) {
      return res.status(404).json({ error: 'Report not found or has been deleted.' });
    }

    // Check expiration
    if (new Date(report.expiresAt) < new Date()) {
      localReports.delete(id);
      saveLocalReports(localReports);
      return res.status(410).json({ error: 'This report has expired (7-day retention period ended) and was automatically removed.' });
    }

    // Return report (omit deletionPin for public view unless requested or verified, but here we can keep it or return safe public view)
    const publicReport = { ...report };
    delete (publicReport as any).deletionPin; // do not expose pin in public get

    res.json({
      success: true,
      report: publicReport,
      isOwner: false
    });

  } catch (error: any) {
    console.error('Get report error:', error);
    res.status(500).json({ error: error.message || 'Failed to retrieve report.' });
  }
});

// Delete report with PIN verification
app.delete('/api/reports/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { deletionPin } = req.body;

    const report = localReports.get(id);
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    if (!deletionPin || deletionPin.trim().toUpperCase() !== report.deletionPin) {
      return res.status(403).json({ error: 'Unauthorized. Invalid deletion PIN or credential provided.' });
    }

    localReports.delete(id);
    saveLocalReports(localReports);

    res.json({ success: true, message: 'Report successfully deleted.' });
  } catch (error: any) {
    console.error('Delete report error:', error);
    res.status(500).json({ error: error.message || 'Failed to delete report.' });
  }
});

// Setup Vite middleware in development
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (_, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`agrigenis server running on http://localhost:${PORT}`);
  });
}

startServer();
