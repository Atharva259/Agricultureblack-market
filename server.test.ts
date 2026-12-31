import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

// Test implementation of the agrigenis storage and fallback mechanism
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
  imageReference?: string;
  originalGeminiResponse: string;
  structuredReport: any;
  modelName: string;
  promptVersion: string;
  deletionPin: string;
}

class AgroStorageManager {
  private store: Map<string, StoredReport> = new Map();
  private isFirebaseConnected: boolean = false;

  constructor() {
    // Check if Firebase config env vars exist
    if (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID) {
      this.isFirebaseConnected = true;
    } else {
      this.isFirebaseConnected = false;
    }
  }

  public getDatabaseMode(): 'firebase' | 'local_fallback' {
    return this.isFirebaseConnected ? 'firebase' : 'local_fallback';
  }

  public saveReport(reportData: {
    userInput: any;
    imageReference?: string;
    originalGeminiResponse: string;
    structuredReport: any;
    modelName: string;
    promptVersion: string;
  }): { id: string; expiresAt: string; deletionPin: string; shareUrl: string } {
    const id = 'ag_' + crypto.randomBytes(6).toString('hex');
    const deletionPin = crypto.randomBytes(3).toString('hex').toUpperCase();
    const createdAt = new Date().toISOString();
    
    const expiresDate = new Date();
    expiresDate.setDate(expiresDate.getDate() + 7); // 7-day retention
    const expiresAt = expiresDate.toISOString();

    const report: StoredReport = {
      id,
      createdAt,
      expiresAt,
      userInput: reportData.userInput,
      imageReference: reportData.userInput?.storeImageConsent ? reportData.imageReference : undefined,
      originalGeminiResponse: reportData.originalGeminiResponse,
      structuredReport: reportData.structuredReport,
      modelName: reportData.modelName,
      promptVersion: reportData.promptVersion,
      deletionPin
    };

    this.store.set(id, report);
    return {
      id,
      expiresAt,
      deletionPin,
      shareUrl: `https://agrigenis.example/result/${id}`
    };
  }

  public getReport(id: string): { status: number; report?: any; error?: string } {
    const report = this.store.get(id);
    if (!report) {
      return { status: 404, error: 'Report not found or has been deleted.' };
    }

    // Check expiration
    if (new Date(report.expiresAt) < new Date()) {
      this.store.delete(id);
      return { status: 410, error: 'This report has expired (7-day retention period ended).' };
    }

    const publicReport = { ...report };
    delete (publicReport as any).deletionPin;

    return { status: 200, report: publicReport };
  }

  public deleteReport(id: string, pin: string): { status: number; message?: string; error?: string } {
    const report = this.store.get(id);
    if (!report) {
      return { status: 404, error: 'Report not found.' };
    }

    if (!pin || pin.trim().toUpperCase() !== report.deletionPin) {
      return { status: 403, error: 'Unauthorized. Invalid deletion PIN or credential provided.' };
    }

    this.store.delete(id);
    return { status: 200, message: 'Report successfully deleted.' };
  }

  // Helper to artificially set expired date for testing
  public expireReport(id: string) {
    const report = this.store.get(id);
    if (report) {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 10);
      report.expiresAt = pastDate.toISOString();
      this.store.set(id, report);
    }
  }
}

describe('agrigenis Storage, Sharing & Expiration Testing Suite', () => {
  let db: AgroStorageManager;

  beforeEach(() => {
    db = new AgroStorageManager();
  });

  it('verifies fallback database mode when Firebase is not configured', () => {
    expect(db.getDatabaseMode()).toBe('local_fallback');
  });

  it('creates a report successfully and generates unguessable Result ID and PIN', () => {
    const res = db.saveReport({
      userInput: { region: 'Midwest', storeImageConsent: true },
      imageReference: 'data:image/png;base64,mock',
      originalGeminiResponse: 'Mock Gemini analysis',
      structuredReport: { possibleSoilType: { type: 'Loam' } },
      modelName: 'models/gemini-3.5-flash-lite',
      promptVersion: 'v2.0-agro'
    });

    expect(res.id).toMatch(/^ag_[a-f0-9]{12}$/);
    expect(res.deletionPin).toHaveLength(6);
    expect(res.shareUrl).toContain(res.id);
  });

  it('retrieves saved report via unique share link ID', () => {
    const saved = db.saveReport({
      userInput: { region: 'California' },
      originalGeminiResponse: 'Test',
      structuredReport: { possibleSoilType: { type: 'Clay' } },
      modelName: 'models/gemini-3.5-flash-lite',
      promptVersion: 'v2.0-agro'
    });

    const result = db.getReport(saved.id);
    expect(result.status).toBe(200);
    expect(result.report).toBeDefined();
    expect(result.report.id).toBe(saved.id);
    expect(result.report.deletionPin).toBeUndefined(); // PIN not exposed publicly
  });

  it('handles missing IDs with 404 Not Found', () => {
    const result = db.getReport('ag_nonexistent123');
    expect(result.status).toBe(404);
    expect(result.error).toContain('Report not found');
  });

  it('enforces 7-day expiration logic (410 Gone)', () => {
    const saved = db.saveReport({
      userInput: { region: 'Texas' },
      originalGeminiResponse: 'Test',
      structuredReport: { possibleSoilType: { type: 'Sandy' } },
      modelName: 'models/gemini-3.5-flash-lite',
      promptVersion: 'v2.0-agro'
    });

    // Artificially expire the report
    db.expireReport(saved.id);

    const result = db.getReport(saved.id);
    expect(result.status).toBe(410);
    expect(result.error).toContain('expired');
  });

  it('prevents unauthorized deletion attempts with invalid PIN', () => {
    const saved = db.saveReport({
      userInput: { region: 'Oregon' },
      originalGeminiResponse: 'Test',
      structuredReport: { possibleSoilType: { type: 'Silt' } },
      modelName: 'models/gemini-3.5-flash-lite',
      promptVersion: 'v2.0-agro'
    });

    const badDelete = db.deleteReport(saved.id, 'WRONGPIN');
    expect(badDelete.status).toBe(403);
    expect(badDelete.error).toContain('Unauthorized');

    // Verify report still exists
    const check = db.getReport(saved.id);
    expect(check.status).toBe(200);

    // Delete with correct PIN
    const goodDelete = db.deleteReport(saved.id, saved.deletionPin);
    expect(goodDelete.status).toBe(200);

    // Verify report is now gone
    const checkGone = db.getReport(saved.id);
    expect(checkGone.status).toBe(404);
  });
});
