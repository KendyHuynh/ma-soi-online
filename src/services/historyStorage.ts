import type { MatchHistoryRecord, RoomDoc } from '../game/types';

const DRIVE_FILE_NAME = 'ma-soi-history.json';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

export function isGoogleDriveConfigured(): boolean {
  const clientId = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID as string | undefined;
  return Boolean(clientId && clientId.trim().length > 0);
}

export function buildMatchHistoryRecord(room: RoomDoc): MatchHistoryRecord {
  const players = Object.values(room.players).map((p) => ({
    name: p.name,
    isBot: p.isBot,
    initialRole: p.role,
    becameWolf: p.role === 'CURSED_WOLF' && p.wasBitten,
    alive: p.alive,
    deathRound: p.deathRound,
    deathCause: p.deathCause,
  }));

  return {
    roomCode: room.roomCode,
    finishedAt: new Date().toISOString(),
    playerCount: players.length,
    preset: room.preset,
    roleCounts: room.roleCounts,
    hostSettings: room.hostSettings,
    hiddenUnusedRoles: room.hiddenUnusedRoles ?? [],
    winner: room.winner,
    winReason: room.winReason,
    rounds: room.round,
    players,
    history: room.history,
  };
}

function formatFilenameTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export function downloadMatchHistoryJson(record: MatchHistoryRecord): void {
  const json = JSON.stringify(record, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ma-soi-${record.roomCode}-${formatFilenameTimestamp()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Không tải được Google Identity Services.')));
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Không tải được Google Identity Services.'));
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function requestDriveAccessToken(clientId: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google OAuth 2.0 chưa sẵn sàng.'));
      return;
    }

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Người dùng đã hủy đăng nhập Google.'));
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function findExistingHistoryFile(accessToken: string): Promise<string | null> {
  const query = encodeURIComponent(`name='${DRIVE_FILE_NAME}' and trashed=false`);
  const resp = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=1`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!resp.ok) {
    throw new Error(`Lỗi tìm file trên Google Drive (HTTP ${resp.status}).`);
  }
  const data = (await resp.json()) as { files?: Array<{ id: string; name: string }> };
  return data.files?.[0]?.id ?? null;
}

async function readHistoryFileArray(
  fileId: string,
  accessToken: string,
): Promise<MatchHistoryRecord[]> {
  const resp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!resp.ok) return [];
  try {
    const parsed = await resp.json();
    return Array.isArray(parsed) ? (parsed as MatchHistoryRecord[]) : [parsed as MatchHistoryRecord];
  } catch {
    return [];
  }
}

export async function saveMatchHistoryToGoogleDrive(
  record: MatchHistoryRecord,
): Promise<{ fileId: string; totalRecords: number }> {
  const clientId = (import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID as string | undefined)?.trim();
  if (!clientId) {
    throw new Error(
      'Chưa cấu hình VITE_GOOGLE_DRIVE_CLIENT_ID trong .env. Hãy dùng nút "Tải lịch sử (.json)" hoặc xem hướng dẫn trong README.md.',
    );
  }

  await loadGoogleIdentityScript();
  const accessToken = await requestDriveAccessToken(clientId);

  const existingId = await findExistingHistoryFile(accessToken);
  if (existingId) {
    const existingRecords = await readHistoryFileArray(existingId, accessToken);
    const updatedRecords = [...existingRecords, record];
    const patchResp = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify(updatedRecords, null, 2),
      },
    );
    if (!patchResp.ok) {
      throw new Error(`Không thể cập nhật file Drive (HTTP ${patchResp.status}).`);
    }
    return { fileId: existingId, totalRecords: updatedRecords.length };
  }

  const metadata = {
    name: DRIVE_FILE_NAME,
    mimeType: 'application/json',
  };
  const boundary = 'masoi_drive_boundary_7f3a';
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify([record], null, 2)}\r\n` +
    `--${boundary}--`;

  const createResp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
  if (!createResp.ok) {
    throw new Error(`Không thể tạo file trên Google Drive (HTTP ${createResp.status}).`);
  }
  const created = (await createResp.json()) as { id: string };
  return { fileId: created.id, totalRecords: 1 };
}
