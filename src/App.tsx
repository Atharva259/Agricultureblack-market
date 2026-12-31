import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  Share2,
  Copy,
  Check,
  Trash2,
  Download,
  Printer,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  MapPin,
  Lock,
  Globe,
  X,
  ArrowRight,
  RotateCcw
} from 'lucide-react';
import { translations, Language } from './translations';
import { sampleSoils, SampleSoil, HERO_FIELD_IMAGE } from './sampleSoils';
import { ResilientImage } from './components/ResilientImage';

interface SoilReport {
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
  originalGeminiResponse?: string;
  structuredReport: {
    visibleCharacteristics: string[];
    possibleSoilType: {
      type: string;
      confidence: string;
      uncertaintyNotice: string;
    };
    moistureAndSurface: string;
    visibleIssues: { issue: string; explanation: string }[];
    potentialCrops: { crop: string; conditionalReasoning: string }[];
    improvementTests: string[];
    practicalNextSteps: string[];
    analysisLimitations: string[];
  };
  modelName: string;
  promptVersion: string;
}

const formatDisplayDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return iso;
  }
};

const toDataUrl = async (src: string): Promise<string> => {
  if (src.startsWith('data:image/')) return src;
  const response = await fetch(src);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Could not read specimen image.'));
    reader.readAsDataURL(blob);
  });
};

export default function App() {
  // Language State
  const [lang, setLang] = useState<Language>('en');
  const t = translations[lang];

  // Navigation & View Mode
  const [activeTab, setActiveTab] = useState<'analyze' | 'view'>('analyze');
  const [loading, setLoading] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Input State
  const [imageFile, setImageFile] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [region, setRegion] = useState('');
  const [season, setSeason] = useState('Spring / Planting Season');
  const [storeConsent, setStoreConsent] = useState(true);

  // Active Report State
  const [currentReport, setCurrentReport] = useState<SoilReport | null>(null);
  const [deletionPin, setDeletionPin] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  // Lookup / Open Existing Report State
  const [lookupId, setLookupId] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const lookupRef = useRef<HTMLInputElement>(null);

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Check URL path on load for /result/:id
  useEffect(() => {
    const pathParts = window.location.pathname.split('/');
    if (pathParts.length >= 3 && pathParts[1] === 'result') {
      const reportId = pathParts[2];
      if (reportId) {
        fetchReportById(reportId);
      }
    }
  }, []);

  // Close delete modal on Escape key
  useEffect(() => {
    if (!showDeleteModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDeleteModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDeleteModal]);

  const showNotice = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => {
      setSuccessMessage(prev => (prev === msg ? null : prev));
    }, 4000);
  };

  const loadFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, or WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setImageFile(reader.result as string);
      setImageName(file.name);
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadFile(file);
  };

  const handleSelectSample = (sample: SampleSoil) => {
    setImageFile(sample.imageUrl);
    setImageName(sample.name[lang]);
    setRegion(sample.defaultRegion);
    setSeason(sample.defaultSeason);
    setError(null);
    showNotice(`Loaded reference specimen: ${sample.name[lang]}`);
  };

  const handleDetectLocationAndSeason = () => {
    setDetecting(true);
    setError(null);

    const detectFromTimezone = () => {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        let detectedRegion = 'Global Agricultural Region';
        if (tz.includes('Kolkata') || tz.includes('Calcutta') || tz.includes('India')) {
          detectedRegion = 'India (South Asia)';
        } else if (tz.includes('America')) {
          detectedRegion = 'North America';
        } else if (tz.includes('Europe')) {
          detectedRegion = 'Europe';
        } else if (tz.includes('Asia')) {
          detectedRegion = 'Asia';
        } else if (tz.includes('Australia')) {
          detectedRegion = 'Australia';
        }

        const month = new Date().getMonth();
        let currentSeason = 'Spring / Planting Season';
        if (month >= 2 && month <= 4) currentSeason = 'Spring / Planting Season';
        else if (month >= 5 && month <= 7) currentSeason = 'Summer / Growing Season';
        else if (month >= 8 && month <= 10) currentSeason = 'Autumn / Post-Harvest Season';
        else currentSeason = 'Winter / Preparation Season';

        setRegion(detectedRegion);
        setSeason(currentSeason);
        showNotice('Detected approximate region and current season.');
      } catch {
        setError('Could not auto-detect location.');
      } finally {
        setDetecting(false);
      }
    };

    if (!navigator.geolocation) {
      detectFromTimezone();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 4000);

          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`,
            { signal: controller.signal, headers: { 'Accept-Language': 'en' } }
          );
          clearTimeout(timeoutId);

          const data = await res.json();
          const address = data.address || {};
          const locality =
            address.village ||
            address.hamlet ||
            address.suburb ||
            address.neighbourhood ||
            address.town ||
            address.city ||
            '';
          const district = address.county || address.state_district || address.city || '';
          const state = address.state || '';
          const country = address.country || '';

          const locationParts = [locality, district !== locality ? district : '', state, country].filter(Boolean);
          const preciseLocation = locationParts.length > 0 ? locationParts.join(', ') : data.display_name || '';

          if (preciseLocation) {
            setRegion(preciseLocation);
          } else {
            detectFromTimezone();
            return;
          }

          const month = new Date().getMonth();
          let currentSeason = 'Spring / Growing Season';
          if (lat >= 0) {
            if (month >= 2 && month <= 4) currentSeason = 'Spring / Planting Season';
            else if (month >= 5 && month <= 7) currentSeason = 'Summer / Growing Season';
            else if (month >= 8 && month <= 10) currentSeason = 'Autumn / Post-Harvest Season';
            else currentSeason = 'Winter / Preparation Season';
          } else {
            if (month >= 2 && month <= 4) currentSeason = 'Autumn / Post-Harvest Season';
            else if (month >= 5 && month <= 7) currentSeason = 'Winter / Preparation Season';
            else if (month >= 8 && month <= 10) currentSeason = 'Spring / Planting Season';
            else currentSeason = 'Summer / Growing Season';
          }
          setSeason(currentSeason);
          showNotice('Location and seasonal window updated.');
        } catch {
          detectFromTimezone();
        } finally {
          setDetecting(false);
        }
      },
      () => detectFromTimezone(),
      { timeout: 4000, maximumAge: 60000 }
    );
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageFile) {
      setError('Please upload or select a soil specimen image first.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const encodedImage = await toDataUrl(imageFile);

      const res = await fetch('/api/analyze-soil', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: encodedImage,
          userInput: { region, season, language: lang }
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze soil specimen.');
      }

      const tempReport: SoilReport = {
        id: '',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
        userInput: { region, season, storeImageConsent: storeConsent },
        imageReference: storeConsent ? encodedImage : undefined,
        originalGeminiResponse: data.rawResponse,
        structuredReport: data.structuredReport,
        modelName: data.modelName,
        promptVersion: data.promptVersion
      };

      setCurrentReport(tempReport);
      setDeletionPin(null);
      setShareUrl(null);
      setActiveTab('view');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err.message || 'An error occurred during soil analysis.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToCloud = async () => {
    if (!currentReport) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userInput: currentReport.userInput,
          imageReference: currentReport.imageReference,
          originalGeminiResponse: currentReport.originalGeminiResponse,
          structuredReport: currentReport.structuredReport,
          modelName: currentReport.modelName,
          promptVersion: currentReport.promptVersion
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save report.');
      }

      setCurrentReport(prev => (prev ? { ...prev, id: data.id, expiresAt: data.expiresAt } : null));
      setDeletionPin(data.deletionPin);
      setShareUrl(data.shareUrl);
      showNotice(`Report saved. Result ID: ${data.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to save report.');
    } finally {
      setSaving(false);
    }
  };

  const fetchReportById = async (id: string) => {
    setLookupLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${id}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Report not found or expired.');
      }
      setCurrentReport(data.report);
      setDeletionPin(null);
      setShareUrl(`${window.location.origin}/result/${data.report.id}`);
      setActiveTab('view');
      window.history.pushState({}, '', `/result/${data.report.id}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showNotice(`Loaded report ${data.report.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleDeleteReport = async () => {
    if (!currentReport?.id) return;
    setDeleteLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/reports/${currentReport.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deletionPin: enteredPin })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete report.');
      }

      showNotice('Report permanently deleted.');
      setCurrentReport(null);
      setShareUrl(null);
      setDeletionPin(null);
      setShowDeleteModal(false);
      setEnteredPin('');
      setActiveTab('analyze');
      window.history.pushState({}, '', '/');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  const copyToClipboard = (text: string, label: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showNotice(`${label} copied to clipboard.`);
    setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 2500);
  };

  const downloadReportJson = () => {
    if (!currentReport) return;
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(currentReport, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `agrigenis_Report_${currentReport.id || 'draft'}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleJumpToLookup = () => {
    setActiveTab('analyze');
    window.history.pushState({}, '', '/');
    setTimeout(() => {
      lookupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      lookupRef.current?.focus();
    }, 80);
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#141A16] flex flex-col font-sans selection:bg-[#1B5E3C] selection:text-white">
      {/* Top Bar Contract: 3 clean zones, single row, 64px */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#E2E4DF]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('analyze');
              window.history.pushState({}, '', '/');
            }}
            className="flex items-center gap-2.5 text-[#141A16] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B5E3C] rounded-sm"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-[#1B5E3C] shrink-0"
            >
              <rect x="2.5" y="2.5" width="19" height="19" rx="4" stroke="currentColor" strokeWidth="1.6" />
              <path
                d="M6.5 16C9.5 14.5 11.5 11.2 12 7C13.8 10.6 15.8 13.6 17.5 16"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M6.5 16H17.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <span className="font-display text-[22px] font-medium tracking-[-0.02em] leading-none">
              agrigenis
            </span>
          </button>

          {/* Zone 2: Clean single-line text navigation */}
          <nav className="flex items-center gap-6 h-full" aria-label="Primary navigation">
            <button
              type="button"
              onClick={() => setActiveTab('analyze')}
              className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'analyze'
                  ? 'border-[#1B5E3C] text-[#141A16]'
                  : 'border-transparent text-[#67706A] hover:text-[#141A16]'
              }`}
            >
              {t.newAnalysis}
            </button>
            <button
              type="button"
              onClick={handleJumpToLookup}
              className="hidden sm:inline-flex h-full items-center text-sm font-medium border-b-2 border-transparent text-[#67706A] hover:text-[#141A16] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.retrieveNav}
            </button>
            {currentReport && (
              <button
                type="button"
                onClick={() => setActiveTab('view')}
                className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'view'
                    ? 'border-[#1B5E3C] text-[#141A16]'
                    : 'border-transparent text-[#67706A] hover:text-[#141A16]'
                }`}
              >
                {t.currentReport}
              </button>
            )}
          </nav>

          {/* Zone 3: Compact language selector */}
          <div className="flex items-center shrink-0">
            <label className="sr-only" htmlFor="language-select">
              Select language
            </label>
            <div className="flex items-center gap-1.5 px-2.5 h-9 border border-[#E2E4DF] rounded-md bg-white hover:border-[#CDD1C9] transition-colors">
              <Globe className="w-3.5 h-3.5 text-[#67706A] shrink-0" aria-hidden="true" />
              <select
                id="language-select"
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
                className="bg-transparent text-xs font-medium text-[#141A16] focus:outline-none cursor-pointer pr-1"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
                <option value="mr">मराठी</option>
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Inline Status Messages */}
      {(error || successMessage) && (
        <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-5 no-print">
          {error && (
            <div
              role="alert"
              className="flex items-start justify-between gap-4 px-4 py-3 bg-[#FDF2F2] border border-[#ECCACA] rounded-lg text-[#8B2424] text-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="text-[#8B2424]/70 hover:text-[#8B2424] p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {successMessage && !error && (
            <div
              role="status"
              className="flex items-center justify-between gap-4 px-4 py-3 bg-[#EDF4F0] border border-[#C7DDD0] rounded-lg text-[#144A2F] text-sm"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{successMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessMessage(null)}
                aria-label="Dismiss notification"
                className="text-[#144A2F]/70 hover:text-[#144A2F] p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        {/* TAB 1: ANALYZE WORKSPACE */}
        {activeTab === 'analyze' && (
          <div className="space-y-10">
            {/* Editorial Introduction Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#E2E4DF] rounded-xl overflow-hidden items-stretch">
              <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <p className="text-xs font-medium text-[#1B5E3C] tracking-[0.02em]">
                    {t.tagline}
                  </p>
                  <h1 className="font-display text-[clamp(1.85rem,3vw,2.65rem)] font-medium leading-[1.12] tracking-[-0.02em] text-[#141A16]">
                    {t.heroTitle}
                  </h1>
                  <p className="text-[15px] leading-[1.6] text-[#48524B] max-w-[60ch]">
                    {t.heroSubtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-5 border-t border-[#E7E9E4] text-xs text-[#67706A]">
                  <span>{t.heroPoint1}</span>
                  <span aria-hidden="true" className="text-[#CDD1C9]">·</span>
                  <span>{t.heroPoint2}</span>
                  <span aria-hidden="true" className="text-[#CDD1C9]">·</span>
                  <span>{t.heroPoint3}</span>
                </div>
              </div>

              <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-0 bg-[#E7E9E4]">
                <ResilientImage
                  src={HERO_FIELD_IMAGE}
                  alt="Freshly tilled agricultural soil rows in early morning mist"
                  fallbackLabel="Agricultural Field Specimen"
                  className="w-full h-full object-cover"
                />
              </div>
            </section>

            {/* Primary Workspace Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left 8 Cols: Soil Analysis Submission Sheet */}
              <div className="lg:col-span-8 bg-white border border-[#E2E4DF] rounded-xl p-6 sm:p-8">
                <form onSubmit={handleAnalyze} className="space-y-8">
                  {/* Step 01: Specimen Upload & Reference Samples */}
                  <section className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b border-[#E7E9E4] pb-3.5">
                      <h2 className="font-display text-xl font-medium text-[#141A16]">
                        {t.stepSpecimen}
                      </h2>
                      <span className="text-xs text-[#67706A]">{t.uploadSubtitle}</span>
                    </div>

                    <p className="text-sm text-[#48524B] leading-relaxed">
                      {t.uploadGuide}
                    </p>

                    {/* Dropzone */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`relative rounded-lg border border-dashed transition-colors ${
                        isDragging
                          ? 'border-[#1B5E3C] bg-[#EDF4F0]'
                          : imageFile
                          ? 'border-[#CDD1C9] bg-[#FAFAF8]'
                          : 'border-[#CDD1C9] bg-[#FAFAF8] hover:border-[#1B5E3C]/60'
                      }`}
                    >
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        aria-label={t.uploadTitle}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />

                      {imageFile ? (
                        <div className="p-4 flex flex-col sm:flex-row items-center gap-5">
                          <div className="w-full sm:w-44 aspect-[4/3] rounded-md overflow-hidden bg-[#E7E9E4] shrink-0">
                            <ResilientImage
                              src={imageFile}
                              alt="Selected soil specimen preview"
                              fallbackLabel="Specimen Preview"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
                            <p className="text-sm font-semibold text-[#141A16] truncate">
                              {imageName || t.uploadTitle}
                            </p>
                            <p className="text-xs text-[#67706A] leading-relaxed">
                              {t.loadedImageNotice}
                            </p>
                            <div className="pt-1 flex items-center justify-center sm:justify-start gap-2 text-xs font-medium text-[#1B5E3C]">
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{t.replaceImage}</span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-10 px-6 text-center space-y-2.5">
                          <div className="w-10 h-10 mx-auto rounded-md bg-white border border-[#E2E4DF] flex items-center justify-center text-[#1B5E3C]">
                            <Upload className="w-5 h-5" strokeWidth={1.6} aria-hidden="true" />
                          </div>
                          <p className="text-sm font-medium text-[#141A16]">{t.uploadPrompt}</p>
                          <p className="text-xs text-[#67706A]">{t.uploadSubtitle}</p>
                        </div>
                      )}
                    </div>

                    {/* Reference Soil Samples */}
                    <div className="pt-2 space-y-3">
                      <p className="text-xs font-medium text-[#48524B]">{t.selectSample}</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {sampleSoils.map((sample) => {
                          const isSelected = imageFile === sample.imageUrl;
                          return (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleSelectSample(sample)}
                              className={`group text-left rounded-lg overflow-hidden transition-colors cursor-pointer border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B5E3C] ${
                                isSelected
                                  ? 'border-[#1B5E3C] bg-[#EDF4F0]/60'
                                  : 'border-[#E2E4DF] bg-white hover:border-[#CDD1C9]'
                              }`}
                            >
                              <div className="aspect-[4/3] w-full overflow-hidden bg-[#E7E9E4]">
                                <ResilientImage
                                  src={sample.imageUrl}
                                  alt={sample.name[lang]}
                                  fallbackLabel={sample.name[lang]}
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                              </div>
                              <div className="p-2.5 space-y-0.5">
                                <p className="text-xs font-semibold text-[#141A16] truncate">
                                  {sample.name[lang]}
                                </p>
                                <p className="text-[11px] text-[#67706A] line-clamp-1">
                                  {sample.description[lang]}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* Step 02: Field Context */}
                  <section className="space-y-5 pt-2">
                    <div className="flex items-center justify-between gap-4 border-b border-[#E7E9E4] pb-3.5">
                      <h2 className="font-display text-xl font-medium text-[#141A16]">
                        {t.stepContext}
                      </h2>
                      <button
                        type="button"
                        onClick={handleDetectLocationAndSeason}
                        disabled={detecting}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B5E3C] hover:text-[#144A2F] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {detecting ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{detecting ? t.detectingLocation : t.detectLocation}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="field-region"
                          className="block text-xs font-medium text-[#48524B]"
                        >
                          {t.regionLabel}
                        </label>
                        <input
                          id="field-region"
                          type="text"
                          value={region}
                          onChange={(e) => setRegion(e.target.value)}
                          placeholder={t.regionPlaceholder}
                          className="w-full h-11 px-3.5 text-sm bg-white border border-[#D4D7D0] rounded-md text-[#141A16] placeholder:text-[#8E9690] focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/15 transition"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="field-season"
                          className="block text-xs font-medium text-[#48524B]"
                        >
                          {t.seasonLabel}
                        </label>
                        <input
                          id="field-season"
                          type="text"
                          value={season}
                          onChange={(e) => setSeason(e.target.value)}
                          placeholder={t.seasonPlaceholder}
                          className="w-full h-11 px-3.5 text-sm bg-white border border-[#D4D7D0] rounded-md text-[#141A16] placeholder:text-[#8E9690] focus:outline-none focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/15 transition"
                        />
                      </div>
                    </div>
                  </section>

                  {/* Consent & Primary Submit */}
                  <section className="pt-5 border-t border-[#E7E9E4] space-y-5">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={storeConsent}
                        onChange={(e) => setStoreConsent(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded border-[#CDD1C9] text-[#1B5E3C] focus:ring-[#1B5E3C] accent-[#1B5E3C] shrink-0"
                      />
                      <span className="text-xs leading-relaxed text-[#48524B]">
                        {t.storageConsent}
                      </span>
                    </label>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      <button
                        type="submit"
                        disabled={loading || !imageFile}
                        className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-md bg-[#1B5E3C] hover:bg-[#144A2F] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                      >
                        {loading ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>{t.analyzingButton}</span>
                          </>
                        ) : (
                          <>
                            <span>{t.generateButton}</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </>
                        )}
                      </button>
                      {!imageFile && (
                        <span className="text-xs text-[#67706A]">
                          Select a reference specimen or upload a soil photo to begin.
                        </span>
                      )}
                    </div>
                  </section>
                </form>
              </div>

              {/* Right 4 Cols: Report Retrieval & Standards */}
              <aside className="lg:col-span-4 space-y-6">
                {/* Retrieve Existing Report */}
                <div className="bg-white border border-[#E2E4DF] rounded-xl p-6 space-y-4">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-lg font-medium text-[#141A16]">
                      {t.openReportTitle}
                    </h2>
                    <p className="text-xs leading-relaxed text-[#67706A]">
                      {t.openReportDesc}
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (lookupId.trim()) fetchReportById(lookupId.trim());
                    }}
                    className="space-y-3"
                  >
                    <input
                      ref={lookupRef}
                      type="text"
                      value={lookupId}
                      onChange={(e) => setLookupId(e.target.value)}
                      placeholder={t.openReportPlaceholder}
                      aria-label={t.openReportTitle}
                      className="w-full h-11 px-3.5 bg-[#FAFAF8] border border-[#D4D7D0] rounded-md text-sm font-mono tabular-nums text-[#141A16] placeholder:text-[#8E9690] focus:outline-none focus:bg-white focus:border-[#1B5E3C] focus:ring-2 focus:ring-[#1B5E3C]/15 transition"
                    />
                    <button
                      type="submit"
                      disabled={lookupLoading || !lookupId.trim()}
                      className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-md border border-[#141A16] bg-white hover:bg-[#141A16] text-[#141A16] hover:text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:hover:bg-white disabled:hover:text-[#141A16] disabled:cursor-not-allowed"
                    >
                      {lookupLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                      <span>{t.retrieveButton}</span>
                    </button>
                  </form>
                </div>

                {/* Reporting Standards */}
                <div className="bg-white border border-[#E2E4DF] rounded-xl p-6 space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-medium text-[#141A16]">
                      {t.agronomyStandards}
                    </h2>
                    <p className="text-xs leading-relaxed text-[#67706A]">
                      {t.standardsDesc}
                    </p>
                  </div>

                  <ol className="divide-y divide-[#E7E9E4] text-xs leading-relaxed text-[#48524B]">
                    {[t.bullet1, t.bullet2, t.bullet3, t.bullet4].map((rule, i) => (
                      <li key={i} className="py-3 first:pt-1 last:pb-0 flex items-start gap-3">
                        <span className="font-mono tabular-nums text-[11px] text-[#67706A] pt-0.5 shrink-0">
                          0{i + 1}
                        </span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* TAB 2: REPORT DOCUMENT VIEW */}
        {activeTab === 'view' && currentReport && (
          <div className="space-y-6">
            {/* Report Header / Masthead */}
            <div className="bg-white border border-[#E2E4DF] rounded-xl p-6 sm:p-8 print-flat">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#67706A]">
                    <span className={currentReport.id ? 'font-medium text-[#1B5E3C]' : 'font-medium text-[#9A6008]'}>
                      {currentReport.id ? t.cloudReportActive : t.draftReport}
                    </span>
                    <span aria-hidden="true" className="text-[#CDD1C9]">·</span>
                    <span className="font-mono tabular-nums text-[#141A16]">
                      {currentReport.id || 'UNSAVED'}
                    </span>
                    <span aria-hidden="true" className="text-[#CDD1C9]">·</span>
                    <span className="tabular-nums">
                      {t.expiresPrefix} {formatDisplayDate(currentReport.expiresAt)}
                    </span>
                    {currentReport.structuredReport.possibleSoilType?.confidence && (
                      <>
                        <span aria-hidden="true" className="text-[#CDD1C9]">·</span>
                        <span>
                          {t.confidenceLabel}: {currentReport.structuredReport.possibleSoilType.confidence}
                        </span>
                      </>
                    )}
                  </div>

                  <h1 className="font-display text-[clamp(1.65rem,2.8vw,2.35rem)] font-medium leading-[1.15] tracking-[-0.02em] text-[#141A16]">
                    {currentReport.structuredReport.possibleSoilType?.type || t.uncertainClassification}
                  </h1>

                  <p className="text-sm text-[#48524B] max-w-[68ch] leading-relaxed">
                    {currentReport.structuredReport.possibleSoilType?.uncertaintyNotice ||
                      'Visual assessment only; laboratory particle size and chemical analysis required for definitive classification.'}
                  </p>
                </div>

                {/* Action Bar */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
                  {!currentReport.id ? (
                    <button
                      type="button"
                      onClick={handleSaveToCloud}
                      disabled={saving}
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-md bg-[#1B5E3C] hover:bg-[#144A2F] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                      <span>{saving ? t.savingReport : t.saveToCloud}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(
                            shareUrl || `${window.location.origin}/result/${currentReport.id}`,
                            'Share link',
                            'link'
                          )
                        }
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-md bg-[#1B5E3C] hover:bg-[#144A2F] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedKey === 'link' ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{t.copyShareLink}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => copyToClipboard(currentReport.id, 'Result ID', 'id')}
                        className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-[#D4D7D0] bg-white hover:bg-[#F7F7F5] text-[#141A16] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedKey === 'id' ? (
                          <Check className="w-3.5 h-3.5 text-[#1B5E3C]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#67706A]" aria-hidden="true" />
                        )}
                        <span>{t.copyResultId}</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-[#D4D7D0] bg-white hover:bg-[#F7F7F5] text-[#141A16] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#67706A]" aria-hidden="true" />
                    <span>{t.printReport}</span>
                  </button>

                  <button
                    type="button"
                    onClick={downloadReportJson}
                    className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-[#D4D7D0] bg-white hover:bg-[#F7F7F5] text-[#141A16] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-[#67706A]" aria-hidden="true" />
                    <span>{t.downloadReport}</span>
                  </button>

                  {currentReport.id && (
                    <button
                      type="button"
                      onClick={() => setShowDeleteModal(true)}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-[#ECCACA] bg-white hover:bg-[#FDF2F2] text-[#8B2424] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.deleteButton}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Owner PIN Notice (shown immediately after saving) */}
            {deletionPin && (
              <div className="bg-[#FEF9EE] border border-[#E9D5AA] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
                <div className="flex items-start gap-3">
                  <Lock className="w-4 h-4 text-[#9A6008] mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-[#141A16]">
                      {t.ownerPinNotice}:{' '}
                      <span className="font-mono font-medium tracking-[0.08em] text-[#7D4D06] select-all">
                        {deletionPin}
                      </span>
                    </p>
                    <p className="text-xs text-[#6B5427] leading-relaxed">{t.ownerPinDesc}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(deletionPin, 'Deletion PIN', 'pin')}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md border border-[#D4B87A] bg-white hover:bg-[#FDF4DF] text-[#6B4308] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'pin' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{t.copyPin}</span>
                </button>
              </div>
            )}

            {/* Report Body Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Rail: Specimen & Record Metadata */}
              <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                <div className="bg-white border border-[#E2E4DF] rounded-xl overflow-hidden print-flat">
                  <div className="aspect-[4/3] w-full bg-[#E7E9E4]">
                    {currentReport.imageReference ? (
                      <ResilientImage
                        src={currentReport.imageReference}
                        alt="Analyzed soil surface specimen"
                        fallbackLabel={t.imageReference}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-6 text-center text-xs text-[#67706A]">
                        {t.imageNotStored}
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-3">
                    <h2 className="text-xs font-semibold text-[#141A16]">{t.specimenMetadata}</h2>
                    <dl className="divide-y divide-[#E7E9E4] text-xs">
                      <div className="py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-[#67706A] shrink-0">{t.regionLabel}</dt>
                        <dd className="text-[#141A16] font-medium text-right">
                          {currentReport.userInput.region || 'Not specified'}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-[#67706A] shrink-0">{t.seasonLabel}</dt>
                        <dd className="text-[#141A16] font-medium text-right">
                          {currentReport.userInput.season || 'Not specified'}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-[#67706A] shrink-0">{t.recordedLabel}</dt>
                        <dd className="text-[#141A16] font-mono tabular-nums text-right">
                          {formatDisplayDate(currentReport.createdAt)}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-[#67706A] shrink-0">{t.expiresPrefix}</dt>
                        <dd className="text-[#141A16] font-mono tabular-nums text-right">
                          {formatDisplayDate(currentReport.expiresAt)}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-[#67706A] shrink-0">{t.modelPrefix}</dt>
                        <dd className="text-[#48524B] font-mono text-[11px] text-right truncate">
                          {currentReport.modelName}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="px-1 space-y-1.5 text-xs text-[#67706A]">
                  <p className="font-semibold text-[#141A16]">{t.sharingPrivacyPolicy}</p>
                  <p className="leading-relaxed">{t.sharingPrivacyDesc}</p>
                </div>
              </aside>

              {/* Right 8 Cols: Single Flat Archival Document Sheet */}
              <article className="lg:col-span-8 bg-white border border-[#E2E4DF] rounded-xl divide-y divide-[#E7E9E4] print-flat">
                {/* Moisture & Surface Condition */}
                <section className="p-6 sm:p-8 space-y-3">
                  <h2 className="font-display text-lg font-medium text-[#141A16]">
                    {t.moistureSurface}
                  </h2>
                  <p className="text-[15px] leading-[1.65] text-[#2F3832] max-w-[68ch]">
                    {currentReport.structuredReport.moistureAndSurface || t.noDataRecorded}
                  </p>
                </section>

                {/* Visible Characteristics & Issues */}
                <section className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <h2 className="font-display text-lg font-medium text-[#141A16]">
                      01. {t.visibleCharacteristics}
                    </h2>
                    <ul className="space-y-2.5">
                      {currentReport.structuredReport.visibleCharacteristics?.length ? (
                        currentReport.structuredReport.visibleCharacteristics.map((char, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-3 text-sm leading-relaxed text-[#2F3832]"
                          >
                            <span className="font-mono tabular-nums text-[11px] text-[#67706A] pt-1 shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span>{char}</span>
                          </li>
                        ))
                      ) : (
                        <li className="text-sm text-[#67706A]">{t.noDataRecorded}</li>
                      )}
                    </ul>
                  </div>

                  <div className="space-y-4">
                    <h2 className="font-display text-lg font-medium text-[#141A16]">
                      02. {t.visibleIssues}
                    </h2>
                    <div className="divide-y divide-[#EFEFE9]">
                      {currentReport.structuredReport.visibleIssues?.length ? (
                        currentReport.structuredReport.visibleIssues.map((issueItem, idx) => (
                          <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                            <h3 className="text-sm font-semibold text-[#9A6008]">
                              {issueItem.issue}
                            </h3>
                            <p className="text-xs leading-relaxed text-[#48524B]">
                              {issueItem.explanation}
                            </p>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-[#67706A]">{t.noIssuesRecorded}</p>
                      )}
                    </div>
                  </div>
                </section>

                {/* Potential Crop Candidates */}
                <section className="p-6 sm:p-8 space-y-5">
                  <h2 className="font-display text-lg font-medium text-[#141A16]">
                    03. {t.potentialCrops}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                    {currentReport.structuredReport.potentialCrops?.length ? (
                      currentReport.structuredReport.potentialCrops.map((cropItem, idx) => (
                        <div
                          key={idx}
                          className="pt-3 border-t border-[#E7E9E4] space-y-1.5"
                        >
                          <h3 className="text-sm font-semibold text-[#1B5E3C]">{cropItem.crop}</h3>
                          <p className="text-xs leading-relaxed text-[#48524B]">
                            {cropItem.conditionalReasoning}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-[#67706A]">{t.noDataRecorded}</p>
                    )}
                  </div>
                </section>

                {/* Recommended Lab Tests & Practical Next Steps */}
                <section className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <h2 className="font-display text-lg font-medium text-[#141A16]">
                      04. {t.recommendedLabTests}
                    </h2>
                    <ul className="divide-y divide-[#EFEFE9]">
                      {currentReport.structuredReport.improvementTests?.map((test, idx) => (
                        <li
                          key={idx}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-3 text-sm text-[#2F3832]"
                        >
                          <span className="font-mono tabular-nums text-[11px] text-[#67706A] pt-1 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span>{test}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-4">
                    <h2 className="font-display text-lg font-medium text-[#141A16]">
                      05. {t.practicalNextSteps}
                    </h2>
                    <ul className="divide-y divide-[#EFEFE9]">
                      {currentReport.structuredReport.practicalNextSteps?.map((step, idx) => (
                        <li
                          key={idx}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-3 text-sm text-[#2F3832]"
                        >
                          <span className="font-mono tabular-nums text-[11px] text-[#1B5E3C] pt-1 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                {/* Analysis Limitations */}
                {currentReport.structuredReport.analysisLimitations?.length > 0 && (
                  <section className="p-6 sm:p-8 bg-[#FAFAF8] rounded-b-xl space-y-3">
                    <h2 className="text-xs font-semibold text-[#48524B]">
                      {t.analysisLimitations}
                    </h2>
                    <ul className="space-y-1.5 text-xs leading-relaxed text-[#67706A]">
                      {currentReport.structuredReport.analysisLimitations.map((limit, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span aria-hidden="true">·</span>
                          <span>{limit}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </article>
            </div>
          </div>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 bg-[#141A16]/45 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          onClick={() => setShowDeleteModal(false)}
        >
          <div
            className="bg-white border border-[#E2E4DF] rounded-xl max-w-md w-full p-6 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h2
                id="delete-modal-title"
                className="font-display text-xl font-medium text-[#141A16]"
              >
                {t.deleteModalTitle}
              </h2>
              <p className="text-xs leading-relaxed text-[#48524B]">
                {t.deleteModalDesc}{' '}
                <span className="font-mono font-medium text-[#141A16]">{currentReport?.id}</span>.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="delete-pin-input"
                className="block text-xs font-medium text-[#48524B]"
              >
                {t.ownerPinNotice}
              </label>
              <input
                id="delete-pin-input"
                type="text"
                value={enteredPin}
                onChange={(e) => setEnteredPin(e.target.value)}
                placeholder={t.pinPlaceholder}
                className="w-full h-11 px-3.5 bg-[#FAFAF8] border border-[#D4D7D0] rounded-md text-sm font-mono tracking-[0.14em] text-[#141A16] uppercase focus:outline-none focus:bg-white focus:border-[#A62B2B] focus:ring-2 focus:ring-[#A62B2B]/15"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="h-10 px-4 rounded-md border border-[#D4D7D0] bg-white hover:bg-[#F7F7F5] text-xs font-medium text-[#141A16] transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleDeleteReport}
                disabled={deleteLoading || !enteredPin.trim()}
                className="h-10 px-4 rounded-md bg-[#A62B2B] hover:bg-[#8A2222] text-white text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {deleteLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{t.confirmDeletion}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-[#E2E4DF] bg-white py-6 mt-auto">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#67706A]">
          <p>{t.footerText}</p>
          <p className="font-mono tabular-nums text-[11px] text-[#8A938D]">
            © {new Date().getFullYear()} agrigenis
          </p>
        </div>
      </footer>
    </div>
  );
}
