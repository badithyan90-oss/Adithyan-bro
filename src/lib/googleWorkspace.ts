import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

// Keep OAuth access token strictly in memory — never in localStorage or sessionStorage.
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export class AuthExpiredError extends Error {
  constructor(message = 'Session expired. Please sign in with Google again.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Firebase Auth');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearCachedToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

export interface DriveDocItem {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleDocContent {
  documentId: string;
  title: string;
  revisionId?: string;
  text: string;
  endIndex: number;
}

async function apiFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new AuthExpiredError();
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      detail = errBody?.error?.message || detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function listGoogleDocs(token: string, searchQuery = ''): Promise<DriveDocItem[]> {
  const escapedSearch = searchQuery.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const baseQ = "mimeType='application/vnd.google-apps.document' and trashed=false";
  const q = escapedSearch ? `${baseQ} and name contains '${escapedSearch}'` : baseQ;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '30',
  });
  const data = await apiFetch<{ files?: DriveDocItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    token,
  );
  return data.files ?? [];
}

interface DocsParagraphElement {
  textRun?: { content?: string };
}

interface DocsStructuralElement {
  endIndex?: number;
  paragraph?: {
    elements?: DocsParagraphElement[];
  };
}

interface DocsApiResponse {
  documentId: string;
  title?: string;
  revisionId?: string;
  body?: {
    content?: DocsStructuralElement[];
  };
}

function parseDocResponse(doc: DocsApiResponse): GoogleDocContent {
  const content = doc.body?.content ?? [];
  let text = '';
  let endIndex = 1;
  for (const el of content) {
    if (typeof el.endIndex === 'number' && el.endIndex > endIndex) {
      endIndex = el.endIndex;
    }
    if (el.paragraph?.elements) {
      for (const pe of el.paragraph.elements) {
        if (pe.textRun?.content) {
          text += pe.textRun.content;
        }
      }
    }
  }
  // Google Docs bodies always end with a trailing newline before endIndex
  return {
    documentId: doc.documentId,
    title: doc.title || 'Untitled Document',
    revisionId: doc.revisionId,
    text: text.endsWith('\n') ? text.slice(0, -1) : text,
    endIndex,
  };
}

export async function getGoogleDoc(token: string, documentId: string): Promise<GoogleDocContent> {
  const data = await apiFetch<DocsApiResponse>(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    token,
  );
  return parseDocResponse(data);
}

export async function createGoogleDoc(
  token: string,
  title: string,
  initialText = '',
): Promise<GoogleDocContent> {
  const created = await apiFetch<DocsApiResponse>(
    'https://docs.googleapis.com/v1/documents',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ title: title.trim() || 'Untitled Document' }),
    },
  );
  if (initialText.trim()) {
    await apiFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: initialText,
              },
            },
          ],
        }),
      },
    );
    return getGoogleDoc(token, created.documentId);
  }
  return parseDocResponse(created);
}

export async function replaceGoogleDocText(
  token: string,
  documentId: string,
  newText: string,
): Promise<GoogleDocContent> {
  const current = await getGoogleDoc(token, documentId);
  const requests: Record<string, unknown>[] = [];
  if (current.endIndex > 2) {
    requests.push({
      deleteContentRange: {
        range: {
          startIndex: 1,
          endIndex: current.endIndex - 1,
        },
      },
    });
  }
  if (newText.length > 0) {
    requests.push({
      insertText: {
        location: { index: 1 },
        text: newText,
      },
    });
  }
  if (requests.length > 0) {
    await apiFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      },
    );
  }
  return getGoogleDoc(token, documentId);
}

export async function appendGoogleDocText(
  token: string,
  documentId: string,
  textToAppend: string,
): Promise<GoogleDocContent> {
  const current = await getGoogleDoc(token, documentId);
  const insertAt = Math.max(1, current.endIndex - 1);
  const prefix = current.text.length > 0 ? '\n\n' : '';
  await apiFetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: insertAt },
              text: `${prefix}${textToAppend}`,
            },
          },
        ],
      }),
    },
  );
  return getGoogleDoc(token, documentId);
}

export async function deleteGoogleDoc(token: string, documentId: string): Promise<void> {
  await apiFetch<void>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(documentId)}`,
    token,
    { method: 'DELETE' },
  );
}
