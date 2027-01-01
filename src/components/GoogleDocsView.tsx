import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  FilePlus2,
  FileText,
  Loader2,
  LogOut,
  RefreshCw,
  Save,
  ScrollText,
  Search,
  Trash2,
} from 'lucide-react';
import {
  appendGoogleDocText,
  AuthExpiredError,
  createGoogleDoc,
  deleteGoogleDoc,
  type DriveDocItem,
  getGoogleDoc,
  googleSignIn,
  initAuth,
  listGoogleDocs,
  logout,
  replaceGoogleDocText,
} from '../lib/googleWorkspace.ts';

export interface GameReportData {
  playerName: string;
  roomCode: string;
  health: number;
  foundCount: number;
  totalFriends: number;
  childrenRescued: number;
  childrenTotal: number;
  residentsRescued: number;
  residentsTotal: number;
  patientsHealed: number;
  patientsTotal: number;
  tsunamiPhase: string;
  elapsedSeconds: number;
}

interface GoogleDocsViewProps {
  onBack: () => void;
  gameReport: GameReportData;
}

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

function formatGameReportText(r: GameReportData): string {
  const mins = Math.floor(r.elapsedSeconds / 60);
  const secs = Math.floor(r.elapsedSeconds % 60);
  const timeStamp = new Date().toLocaleString('en-IN');
  return [
    `കാട്ടിലെ അതിജീവനം — ഗെയിം റിപ്പോർട്ട്`,
    `തീയതി: ${timeStamp}`,
    `കളിക്കാരൻ: ${r.playerName || 'യാത്രക്കാരൻ'}`,
    `റൂം കോഡ്: ${r.roomCode}`,
    `കളിച്ച സമയം: ${mins} മിനിറ്റ് ${secs} സെക്കൻഡ്`,
    `ആരോഗ്യം: ${Math.round(r.health)}%`,
    `കണ്ടെത്തിയ കൂട്ടുകാർ: ${r.foundCount} / ${r.totalFriends}`,
    `സുനാമി ഘട്ടം: ${r.tsunamiPhase}`,
    `രക്ഷിച്ച കുട്ടികൾ: ${r.childrenRescued} / ${r.childrenTotal}`,
    `രക്ഷിച്ച വീട്ടുകാർ: ${r.residentsRescued} / ${r.residentsTotal}`,
    `ചികിത്സിച്ച രോഗികൾ: ${r.patientsHealed} / ${r.patientsTotal}`,
  ].join('\n');
}

function formatModifiedDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function GoogleGIcon() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="w-5 h-5 block"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

export function GoogleDocsView({ onBack, gameReport }: GoogleDocsViewProps) {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [docs, setDocs] = useState<DriveDocItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDocTitle, setSelectedDocTitle] = useState('');
  const [selectedDocLink, setSelectedDocLink] = useState<string | undefined>(undefined);
  const [editorText, setEditorText] = useState('');
  const [originalText, setOriginalText] = useState('');
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [docActionBusy, setDocActionBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocBody, setNewDocBody] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const handleAuthExpired = useCallback(() => {
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setAuthNotice('നിങ്ങളുടെ സെഷൻ കാലഹരണപ്പെട്ടു. ദയവായി വീണ്ടും Google ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യുക.');
  }, []);

  const fetchDocsList = useCallback(
    async (accessToken: string, query = '') => {
      setLoadingDocs(true);
      setDocsError(null);
      try {
        const files = await listGoogleDocs(accessToken, query);
        setDocs(files);
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          handleAuthExpired();
          return;
        }
        setDocsError(err instanceof Error ? err.message : 'Google Docs ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല.');
      } finally {
        setLoadingDocs(false);
      }
    },
    [handleAuthExpired],
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        void fetchDocsList(accessToken, '');
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, [fetchDocsList]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
      await fetchDocsList(result.accessToken, searchQuery);
    } catch (err) {
      console.error('Login failed:', err);
      setAuthNotice('സൈൻ ഇൻ റദ്ദാക്കി അല്ലെങ്കിൽ പോപ്പ്-അപ്പ് തടഞ്ഞു. പോപ്പ്-അപ്പുകൾ അനുവദിച്ച ശേഷം വീണ്ടും ശ്രമിക്കുക.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setDocs([]);
    setSelectedDocId(null);
    setSelectedDocTitle('');
    setEditorText('');
    setOriginalText('');
    setNeedsAuth(true);
  };

  const openDocument = async (item: DriveDocItem) => {
    if (!token) return;
    setSelectedDocId(item.id);
    setSelectedDocTitle(item.name);
    setSelectedDocLink(item.webViewLink);
    setLoadingDoc(true);
    setStatusMessage(null);
    try {
      const doc = await getGoogleDoc(token, item.id);
      setSelectedDocTitle(doc.title);
      setEditorText(doc.text);
      setOriginalText(doc.text);
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        handleAuthExpired();
        return;
      }
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'ഡോക്യുമെന്റ് തുറക്കാൻ കഴിഞ്ഞില്ല.',
      });
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleCreateDoc = async () => {
    if (!token) return;
    setDocActionBusy(true);
    setStatusMessage(null);
    try {
      const created = await createGoogleDoc(token, newDocTitle.trim() || 'പുതിയ കുറിപ്പ്', newDocBody);
      setShowNewModal(false);
      setNewDocTitle('');
      setNewDocBody('');
      await fetchDocsList(token, searchQuery);
      setSelectedDocId(created.documentId);
      setSelectedDocTitle(created.title);
      setSelectedDocLink(`https://docs.google.com/document/d/${created.documentId}/edit`);
      setEditorText(created.text);
      setOriginalText(created.text);
      setStatusMessage({ kind: 'ok', text: `"${created.title}" Google Docs-ൽ നിർമ്മിച്ചു.` });
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        handleAuthExpired();
        return;
      }
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'ഡോക്യുമെന്റ് നിർമ്മിക്കാൻ കഴിഞ്ഞില്ല.',
      });
    } finally {
      setDocActionBusy(false);
    }
  };

  const handleCreateGameReportDoc = async () => {
    if (!token) return;
    setDocActionBusy(true);
    setStatusMessage(null);
    try {
      const title = `Rescue Report — ${gameReport.playerName || 'Player'} (${gameReport.roomCode})`;
      const body = formatGameReportText(gameReport);
      const created = await createGoogleDoc(token, title, body);
      await fetchDocsList(token, searchQuery);
      setSelectedDocId(created.documentId);
      setSelectedDocTitle(created.title);
      setSelectedDocLink(`https://docs.google.com/document/d/${created.documentId}/edit`);
      setEditorText(created.text);
      setOriginalText(created.text);
      setStatusMessage({ kind: 'ok', text: 'കളിയുടെ റിപ്പോർട്ട് Google Docs-ലേക്ക് സേവ് ചെയ്തു!' });
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        handleAuthExpired();
        return;
      }
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'റിപ്പോർട്ട് സേവ് ചെയ്യാൻ കഴിഞ്ഞില്ല.',
      });
    } finally {
      setDocActionBusy(false);
    }
  };

  const requestSaveChanges = () => {
    if (!token || !selectedDocId) return;
    const targetId = selectedDocId;
    const targetTitle = selectedDocTitle;
    const textToSave = editorText;
    setPendingConfirm({
      title: 'ഡോക്യുമെന്റ് അപ്ഡേറ്റ് ചെയ്യണോ?',
      message: `"${targetTitle}" എന്ന Google Doc-ലെ ഉള്ളടക്കം മാറ്റി പുതിയ എഴുത്ത് സേവ് ചെയ്യാൻ ഉറപ്പാണോ?`,
      confirmLabel: 'അതെ, സേവ് ചെയ്യുക',
      onConfirm: async () => {
        setDocActionBusy(true);
        setStatusMessage(null);
        try {
          const updated = await replaceGoogleDocText(token, targetId, textToSave);
          setEditorText(updated.text);
          setOriginalText(updated.text);
          setStatusMessage({ kind: 'ok', text: `"${updated.title}" വിജയകരമായി സേവ് ചെയ്തു.` });
          await fetchDocsList(token, searchQuery);
        } catch (err) {
          if (err instanceof AuthExpiredError) {
            handleAuthExpired();
            return;
          }
          setStatusMessage({
            kind: 'err',
            text: err instanceof Error ? err.message : 'സേവ് ചെയ്യാൻ കഴിഞ്ഞില്ല.',
          });
        } finally {
          setDocActionBusy(false);
        }
      },
    });
  };

  const requestAppendGameReport = () => {
    if (!token || !selectedDocId) return;
    const targetId = selectedDocId;
    const targetTitle = selectedDocTitle;
    const snippet = formatGameReportText(gameReport);
    setPendingConfirm({
      title: 'കളിയുടെ വിവരങ്ങൾ ചേർക്കണോ?',
      message: `"${targetTitle}" എന്ന ഡോക്യുമെന്റിന്റെ അവസാനത്തിൽ ഇപ്പോഴത്തെ ഗെയിം റിപ്പോർട്ട് ചേർക്കാൻ ഉറപ്പാണോ?`,
      confirmLabel: 'അതെ, ചേർക്കുക',
      onConfirm: async () => {
        setDocActionBusy(true);
        setStatusMessage(null);
        try {
          const updated = await appendGoogleDocText(token, targetId, snippet);
          setEditorText(updated.text);
          setOriginalText(updated.text);
          setStatusMessage({ kind: 'ok', text: 'കളിയുടെ വിവരങ്ങൾ ഡോക്യുമെന്റിൽ ചേർത്തു.' });
          await fetchDocsList(token, searchQuery);
        } catch (err) {
          if (err instanceof AuthExpiredError) {
            handleAuthExpired();
            return;
          }
          setStatusMessage({
            kind: 'err',
            text: err instanceof Error ? err.message : 'വിവരങ്ങൾ ചേർക്കാൻ കഴിഞ്ഞില്ല.',
          });
        } finally {
          setDocActionBusy(false);
        }
      },
    });
  };

  const requestDeleteDoc = () => {
    if (!token || !selectedDocId) return;
    const targetId = selectedDocId;
    const targetTitle = selectedDocTitle;
    setPendingConfirm({
      title: 'ഡോക്യുമെന്റ് ഡിലീറ്റ് ചെയ്യണോ?',
      message: `"${targetTitle}" എന്ന Google Doc എന്നെന്നേക്കുമായി Google Drive-ൽ നിന്ന് നീക്കം ചെയ്യാൻ ഉറപ്പാണോ? ഇത് തിരികെ എടുക്കാൻ കഴിയില്ല.`,
      confirmLabel: 'അതെ, ഡിലീറ്റ് ചെയ്യുക',
      destructive: true,
      onConfirm: async () => {
        setDocActionBusy(true);
        setStatusMessage(null);
        try {
          await deleteGoogleDoc(token, targetId);
          setSelectedDocId(null);
          setSelectedDocTitle('');
          setSelectedDocLink(undefined);
          setEditorText('');
          setOriginalText('');
          setStatusMessage({ kind: 'ok', text: `"${targetTitle}" ഡിലീറ്റ് ചെയ്തു.` });
          await fetchDocsList(token, searchQuery);
        } catch (err) {
          if (err instanceof AuthExpiredError) {
            handleAuthExpired();
            return;
          }
          setStatusMessage({
            kind: 'err',
            text: err instanceof Error ? err.message : 'ഡിലീറ്റ് ചെയ്യാൻ കഴിഞ്ഞില്ല.',
          });
        } finally {
          setDocActionBusy(false);
        }
      },
    });
  };

  const handleConfirmExecute = async () => {
    if (!pendingConfirm) return;
    const fn = pendingConfirm.onConfirm;
    setPendingConfirm(null);
    await fn();
  };

  if (isCheckingAuth) {
    return (
      <div className="w-screen h-screen bg-[#0c1a14] text-emerald-50 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
        <p className="text-sm text-emerald-200/80">Google Docs പരിശോധിക്കുന്നു...</p>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <div className="w-screen h-screen bg-[#0c1a14] text-slate-100 flex flex-col overflow-y-auto touch-auto select-text">
        <header className="px-4 py-3 border-b border-emerald-400/20 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="hud-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-100 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>ഗെയിമിലേക്ക്</span>
          </button>
          <div className="flex items-center gap-2 text-emerald-100 font-bold text-sm">
            <FileText className="w-4 h-4 text-sky-400" />
            <span>Google Docs</span>
          </div>
          <div className="w-16" />
        </header>

        <main className="flex-1 flex items-center justify-center p-5">
          <div className="max-w-md w-full rounded-2xl bg-[#11241c] border border-emerald-400/25 p-7 shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center mb-4">
              <FileText className="w-6 h-6 text-sky-300" />
            </div>
            <h1 className="text-xl font-bold text-white mb-2">Google Docs കണക്റ്റ് ചെയ്യുക</h1>
            <p className="text-sm text-emerald-100/80 leading-relaxed mb-5">
              നിങ്ങളുടെ അനുമതിയോടെ Google Docs-ലെയും Google Drive-ലെയും ഡോക്യുമെന്റുകൾ കാണാനും, പുതിയ കുറിപ്പുകൾ എഴുതാനും,
              ഗെയിം റെസ്ക്യൂ റിപ്പോർട്ടുകൾ സേവ് ചെയ്യാനും, ഡോക്യുമെന്റുകൾ എഡിറ്റ് ചെയ്യാനും ഡിലീറ്റ് ചെയ്യാനും Google അക്കൗണ്ട് വഴി സൈൻ ഇൻ ചെയ്യുക.
            </p>

            {authNotice && (
              <div className="mb-4 p-3 rounded-xl bg-amber-950/70 border border-amber-400/40 text-amber-200 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authNotice}</span>
              </div>
            )}

            <button
              type="button"
              className="gsi-material-button w-full"
              onClick={handleLogin}
              disabled={isLoggingIn}
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <GoogleGIcon />
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? 'സൈൻ ഇൻ ചെയ്യുന്നു...' : 'Sign in with Google'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onBack}
              className="mt-3 w-full py-2 text-xs text-emerald-200/75 hover:text-emerald-100 cursor-pointer"
            >
              തിരികെ ഗെയിമിലേക്ക് പോകുക
            </button>
          </div>
        </main>
      </div>
    );
  }

  const isDirty = selectedDocId !== null && editorText !== originalText;

  return (
    <div className="w-screen h-screen bg-[#0c1a14] text-slate-100 flex flex-col overflow-hidden select-text touch-auto">
      {/* Header */}
      <header className="px-4 py-2.5 border-b border-emerald-400/20 bg-[#0f221a] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="hud-btn px-2.5 py-1.5 rounded-xl text-xs font-semibold text-emerald-100 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">ഗെയിമിലേക്ക്</span>
          </button>
          <div className="flex items-center gap-1.5 font-bold text-sm text-white truncate">
            <FileText className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="truncate">Google Docs Studio</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-black/25 border border-emerald-400/15">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User'}
                className="w-5 h-5 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-5 h-5 rounded-full bg-emerald-700 text-[10px] font-bold flex items-center justify-center">
                {(user?.displayName || user?.email || 'G').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="text-xs text-emerald-100/90 max-w-[140px] truncate">
              {user?.displayName || user?.email}
            </span>
          </div>
          <button
            type="button"
            onClick={() => token && void fetchDocsList(token, searchQuery)}
            className="hud-btn p-1.5 rounded-xl text-emerald-100 cursor-pointer"
            title="പുതുക്കുക"
            aria-label="പുതുക്കുക"
          >
            <RefreshCw className={`w-4 h-4 ${loadingDocs ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="hud-btn px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-200 flex items-center gap-1 cursor-pointer"
            title="സൈൻ ഔട്ട്"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">സൈൻ ഔട്ട്</span>
          </button>
        </div>
      </header>

      {/* Body Layout */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* Left Sidebar: Search, Actions & Live Drive Doc List */}
        <aside className="w-full md:w-80 border-b md:border-b-0 md:border-r border-emerald-400/20 bg-[#0e1e17] flex flex-col max-h-[42vh] md:max-h-none shrink-0">
          <div className="p-3 space-y-2 border-b border-emerald-400/15">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (token) void fetchDocsList(token, searchQuery);
              }}
              className="flex gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-emerald-300/60 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ഡോക്യുമെന്റ് തിരയുക..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-black/30 border border-emerald-400/25 text-xs text-white placeholder:text-emerald-200/40 focus:outline-none focus:border-emerald-300/60"
                />
              </div>
              <button
                type="submit"
                className="hud-btn px-2.5 py-1.5 rounded-lg text-xs text-emerald-100 cursor-pointer"
              >
                തിരയുക
              </button>
            </form>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setNewDocTitle('');
                  setNewDocBody('');
                  setShowNewModal(true);
                }}
                disabled={docActionBusy}
                className="flex-1 primary-cta py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>പുതിയ ഡോക്</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCreateGameReportDoc()}
                disabled={docActionBusy}
                className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold bg-sky-800/90 hover:bg-sky-700 border border-sky-300/50 text-white flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span>ഗെയിം റിപ്പോർട്ട്</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 touch-auto">
            {loadingDocs ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-white/5 animate-pulse space-y-1.5"
                >
                  <div className="h-3 w-3/4 bg-emerald-200/15 rounded" />
                  <div className="h-2.5 w-1/3 bg-emerald-200/10 rounded" />
                </div>
              ))
            ) : docsError ? (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-400/35 text-xs text-rose-100 space-y-2">
                <p>{docsError}</p>
                <button
                  type="button"
                  onClick={() => token && void fetchDocsList(token, searchQuery)}
                  className="px-2.5 py-1 rounded-lg bg-rose-800 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                >
                  വീണ്ടും ശ്രമിക്കുക
                </button>
              </div>
            ) : docs.length === 0 ? (
              <div className="p-6 text-center text-xs text-emerald-200/65 space-y-2">
                <FileText className="w-7 h-7 mx-auto opacity-45" />
                <p>
                  {searchQuery.trim()
                    ? `"${searchQuery.trim()}" എന്ന പേരിൽ ഡോക്യുമെന്റുകൾ ഒന്നും കണ്ടില്ല.`
                    : 'നിങ്ങളുടെ Google Drive-ൽ ഡോക്യുമെന്റുകൾ ഒന്നുമില്ല. മുകളിലെ ബട്ടൺ ഉപയോഗിച്ച് പുതിയൊരെണ്ണം നിർമ്മിക്കുക.'}
                </p>
              </div>
            ) : (
              docs.map((item) => {
                const active = item.id === selectedDocId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void openDocument(item)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-800/50 border-emerald-300/60 text-white'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] border-transparent text-emerald-50'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{item.name}</div>
                    {item.modifiedTime && (
                      <div className="text-[10px] text-emerald-200/60 mt-0.5">
                        {formatModifiedDate(item.modifiedTime)}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Document Editor */}
        <main className="flex-1 flex flex-col min-w-0 bg-[#0b1712]">
          {statusMessage && (
            <div
              className={`mx-4 mt-3 px-3 py-2 rounded-xl text-xs border flex items-center justify-between ${
                statusMessage.kind === 'ok'
                  ? 'bg-emerald-950/80 border-emerald-400/40 text-emerald-100'
                  : 'bg-rose-950/80 border-rose-400/40 text-rose-100'
              }`}
            >
              <span>{statusMessage.text}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer ml-3"
              >
                അടയ്ക്കുക
              </button>
            </div>
          )}

          {!selectedDocId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-emerald-200/65 gap-2">
              <FileText className="w-10 h-10 opacity-40" />
              <p className="text-sm font-semibold text-emerald-100/85">
                ഇടതുവശത്തു നിന്ന് ഒരു Google Doc തിരഞ്ഞെടുക്കുക
              </p>
              <p className="text-xs max-w-sm">
                അല്ലെങ്കിൽ &quot;പുതിയ ഡോക്&quot; അല്ലെങ്കിൽ &quot;ഗെയിം റിപ്പോർട്ട്&quot; ക്ലിക്ക് ചെയ്ത് പുതിയ ഡോക്യുമെന്റ് നിർമ്മിക്കുക.
              </p>
            </div>
          ) : loadingDoc ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-emerald-200/80">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <span className="text-xs">ഡോക്യുമെന്റ് ലോഡ് ചെയ്യുന്നു...</span>
            </div>
          ) : (
            <>
              <div className="px-4 py-2.5 border-b border-emerald-400/15 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white truncate">{selectedDocTitle}</h2>
                  <p className="text-[10px] text-emerald-200/60">
                    {isDirty ? 'സേവ് ചെയ്യാത്ത മാറ്റങ്ങൾ ഉണ്ട്' : 'Google Docs-മായി സിങ്ക് ചെയ്തു'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedDocLink && (
                    <a
                      href={selectedDocLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hud-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-sky-200 flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Docs-ൽ തുറക്കുക</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={requestAppendGameReport}
                    disabled={docActionBusy}
                    className="hud-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-emerald-100 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <ScrollText className="w-3.5 h-3.5 text-sky-300" />
                    <span>റിപ്പോർട്ട് ചേർക്കുക</span>
                  </button>
                  <button
                    type="button"
                    onClick={requestSaveChanges}
                    disabled={docActionBusy || !isDirty}
                    className="primary-cta px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>സേവ് ചെയ്യുക</span>
                  </button>
                  <button
                    type="button"
                    onClick={requestDeleteDoc}
                    disabled={docActionBusy}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-900/75 hover:bg-rose-800 border border-rose-400/40 text-rose-100 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ഡിലീറ്റ്</span>
                  </button>
                </div>
              </div>

              <textarea
                value={editorText}
                onChange={(e) => setEditorText(e.target.value)}
                placeholder="ഇവിടെ എഴുതുക..."
                className="flex-1 w-full p-5 bg-[#09130f] text-slate-100 text-sm leading-relaxed resize-none focus:outline-none select-text touch-auto"
              />
            </>
          )}
        </main>
      </div>

      {/* New Document Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#11241c] border border-emerald-400/30 p-5 space-y-3 shadow-2xl">
            <h3 className="text-base font-bold text-white">പുതിയ Google Doc നിർമ്മിക്കുക</h3>
            <input
              type="text"
              value={newDocTitle}
              onChange={(e) => setNewDocTitle(e.target.value)}
              placeholder="ഡോക്യുമെന്റിന്റെ പേര്"
              className="w-full px-3 py-2 rounded-xl bg-black/35 border border-emerald-400/25 text-sm text-white focus:outline-none focus:border-emerald-300"
            />
            <textarea
              value={newDocBody}
              onChange={(e) => setNewDocBody(e.target.value)}
              placeholder="ആദ്യത്തെ കുറിപ്പ് (ഐച്ഛികം)..."
              rows={5}
              className="w-full px-3 py-2 rounded-xl bg-black/35 border border-emerald-400/25 text-sm text-white focus:outline-none focus:border-emerald-300 resize-none"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="hud-btn px-4 py-1.5 rounded-xl text-xs font-semibold text-emerald-100 cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="button"
                onClick={() => void handleCreateDoc()}
                disabled={docActionBusy}
                className="primary-cta px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {docActionBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>നിർമ്മിക്കുക</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Dialog for Mutating / Deleting Google Docs */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#11241c] border border-amber-300/40 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  pendingConfirm.destructive ? 'text-rose-400' : 'text-amber-300'
                }`}
              />
              <div>
                <h3 className="text-base font-bold text-white">{pendingConfirm.title}</h3>
                <p className="text-xs text-emerald-100/85 mt-1 leading-relaxed">
                  {pendingConfirm.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="hud-btn px-4 py-1.5 rounded-xl text-xs font-semibold text-emerald-100 cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmExecute()}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  pendingConfirm.destructive
                    ? 'bg-rose-700 hover:bg-rose-600 border border-rose-300/50 text-white'
                    : 'primary-cta'
                }`}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
