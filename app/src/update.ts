// 앱 업데이트 규칙 (화면·네이티브와 떨어진 순수 함수 — npm test 로 확인).
//
// android.yaml 이 APK 를 만들 때마다 'app-latest' 릴리스에 version.json 을 같이 올린다:
//   { "versionCode": 42, "version": "2026.12.27-42", "url": "https://…/meokbogi-app-v2026.12.27-42.apk",
//     "sha256": "…", "size": 31457280, "notes": "커밋 메시지" }
// 앱은 이것을 읽어 자기 versionCode 보다 크면 받아서 설치 화면을 띄운다.

export type UpdateInfo = {
  versionCode: number;
  version: string;
  url: string;
  sha256: string;
  size: number;
  notes: string;
};

/** version.json → UpdateInfo. 모양이 이상하거나 https 가 아닌 주소면 null (엉뚱한 파일을 받지 않게) */
export function parseUpdateInfo(raw: unknown): UpdateInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const versionCode = Number(o.versionCode);
  const url = typeof o.url === 'string' ? o.url : '';
  const sha256 = typeof o.sha256 === 'string' ? o.sha256.toLowerCase() : '';
  if (!Number.isSafeInteger(versionCode) || versionCode <= 0) return null;
  if (!/^https:\/\/[^\s]+\.apk$/i.test(url)) return null;
  if (!/^[0-9a-f]{64}$/.test(sha256)) return null;
  const size = Number(o.size);
  return {
    versionCode,
    version: typeof o.version === 'string' && o.version ? o.version : String(versionCode),
    url,
    sha256,
    size: Number.isFinite(size) && size > 0 ? size : 0,
    notes: typeof o.notes === 'string' ? o.notes.split('\n')[0].slice(0, 120) : '',
  };
}

/** 지금 앱(versionCode = 안드로이드 빌드 번호, 문자열로 온다)보다 새 버전인가. 지금 번호를 모르면 묻지 않는다 */
export function isNewer(info: UpdateInfo | null, current: string | number | null | undefined): info is UpdateInfo {
  const now = Number(current);
  return !!info && Number.isSafeInteger(now) && now > 0 && info.versionCode > now;
}

/** 다시 확인할 때가 됐나 (앱을 다시 볼 때마다 묻지 않게) */
export const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
export function shouldCheck(lastCheckedAt: number, now: number): boolean {
  return !lastCheckedAt || now - lastCheckedAt >= CHECK_EVERY_MS || now < lastCheckedAt;
}

/** 31457280 → '30MB' */
export function formatSize(bytes: number): string {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${Math.round(mb)}MB` : `${mb.toFixed(1)}MB`;
}

/** 받은 APK 파일 이름 (버전마다 따로 — 받다 만 예전 파일과 섞이지 않게) */
export const apkName = (versionCode: number) => `meokbogi-${versionCode}.apk`;
