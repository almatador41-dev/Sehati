export function formatPassQrPayload(passCode: string): string {
  return `SEHATI_PASS:${passCode.trim().toUpperCase()}`;
}

export function extractPassCode(rawInput: string): string {
  const sanitized = rawInput.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 256);
  if (!sanitized) return '';

  if (sanitized.toUpperCase().startsWith('SEHATI_PASS:')) {
    return sanitized.slice('SEHATI_PASS:'.length).trim().toUpperCase();
  }

  if (sanitized.startsWith('{') && sanitized.endsWith('}')) {
    try {
      const parsed = JSON.parse(sanitized) as Record<string, unknown>;
      const candidate = parsed.passCode ?? parsed.pass_code ?? parsed.code;
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim().toUpperCase();
      }
    } catch {
      // Fall through to pattern extraction
    }
  }

  const shMatch = sanitized.match(/\b(SH-[A-Z0-9-]{3,24})\b/i);
  if (shMatch?.[1]) {
    return shMatch[1].toUpperCase();
  }

  return sanitized.toUpperCase();
}

export interface CheckInScanResult {
  outcome: 'completed_now' | 'already_completed' | 'cancelled' | 'not_found';
  passCode: string;
  patientName?: string;
  doctorName?: string;
  clinicName?: string;
  date?: string;
  time?: string;
}
