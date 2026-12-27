/**
 * 앱 안에서 새 버전 받기 (안드로이드 APK — 플레이 스토어 없이).
 *  1. 켤 때와 다시 볼 때(6시간에 한 번) version.json(EXPO_PUBLIC_UPDATE_URL, android.yaml 이 'app-latest' 릴리스에 올림)을 읽는다.
 *  2. 지금보다 새 버전이면: 와이파이에서는 조용히 받아 두고, 모바일 데이터면 '받기(크기)'를 물어본다.
 *  3. 받은 파일은 sha256 으로 확인한 뒤 '설치' → 안드로이드 설치 화면.
 *     처음 한 번은 안드로이드가 '이 출처의 앱 설치 허용'을 묻는다 (설치 화면이 설정으로 데려간다).
 *     서명 키가 같아야 덮어 설치되므로, 다른 사람이 만든 APK 로 바뀌지는 않는다.
 *  - 안드로이드가 사람 확인 없이 앱을 바꾸게 두지 않아서 '설치' 한 번은 눌러야 한다.
 *  - 웹 내정보의 '업데이트 확인'(App.tsx 의 웹 ↔ 앱 메시지)은 checkNow — 바로 확인하고, 있으면 카드를 띄워 받는다.
 */
import * as Application from 'expo-application';
import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Network from 'expo-network';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { apkName, formatSize, isNewer, parseUpdateInfo, shouldCheck, type UpdateInfo } from './update';

const UPDATE_URL = (process.env.EXPO_PUBLIC_UPDATE_URL ?? '').trim();
const ENABLED = Platform.OS === 'android' && !__DEV__ && /^https:\/\//i.test(UPDATE_URL);
const FIRST_CHECK_DELAY_MS = 3000; // 첫 화면을 먼저 그리고 나서
const FLAG_GRANT_READ_URI_PERMISSION = 0x1;

/** 이 앱의 버전 (웹 내정보에 보여 준다). 개발 빌드면 versionCode 1 */
export const APP_VERSION = { version: Application.nativeApplicationVersion ?? '', code: Number(Application.nativeBuildVersion) || 0, canUpdate: ENABLED };

/** '업데이트 확인' 결과: 최신 · 새 버전 있음(카드가 뜸) · 확인 못 함 · 이 빌드는 업데이트를 안 함 */
export type CheckResult = 'latest' | 'update' | 'error' | 'off';

type Phase =
  | { kind: 'none' }
  | { kind: 'available'; info: UpdateInfo }
  | { kind: 'downloading'; info: UpdateInfo; progress: number; quiet: boolean }
  | { kind: 'ready'; info: UpdateInfo; file: File }
  | { kind: 'failed'; info: UpdateInfo; message: string };

const updatesDir = () => new Directory(Paths.cache, 'updates');

/** 지금 버전 이하·다른 버전의 받아 둔 파일 지우기 (keep 만 남긴다) */
function cleanUp(keep?: string) {
  try {
    const dir = updatesDir();
    if (!dir.exists) return;
    for (const f of dir.list()) if (f instanceof File && f.name !== keep) f.delete();
  } catch { /* 캐시라 못 지워도 그만 */ }
}

async function verified(file: File, sha256: string): Promise<boolean> {
  try {
    return file.exists && (await file.digest('SHA-256')).toLowerCase() === sha256;
  } catch {
    return false;
  }
}

async function onUnmeteredNetwork(): Promise<boolean> {
  try {
    const s = await Network.getNetworkStateAsync();
    return s.type === Network.NetworkStateType.WIFI || s.type === Network.NetworkStateType.ETHERNET;
  } catch {
    return false;
  }
}

export function useAppUpdate() {
  const [phase, setPhase] = useState<Phase>({ kind: 'none' });
  const [hiddenFor, setHiddenFor] = useState(0); // '나중에' 누른 versionCode — 앱을 다시 켤 때까지 숨김
  const busy = useRef(false);
  const lastChecked = useRef(0);
  const phaseRef = useRef(phase);
  const quiet = useRef(false); // 받는 중 카드를 숨길지 (사람이 '업데이트 확인'을 누르면 보이게 바뀐다)
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  const download = useCallback(async (info: UpdateInfo, silently: boolean) => {
    if (busy.current) return;
    busy.current = true;
    quiet.current = silently;
    setPhase({ kind: 'downloading', info, progress: 0, quiet: silently });
    try {
      const dir = updatesDir();
      dir.create({ idempotent: true, intermediates: true });
      const name = apkName(info.versionCode);
      cleanUp(name);
      const dest = new File(dir, name);
      if (await verified(dest, info.sha256)) { setPhase({ kind: 'ready', info, file: dest }); return; }
      if (dest.exists) dest.delete();
      let shown = 0;
      const task = File.createDownloadTask(info.url, dest, {
        onProgress: ({ bytesWritten, totalBytes }) => {
          const total = totalBytes > 0 ? totalBytes : info.size;
          const p = total > 0 ? Math.min(1, bytesWritten / total) : 0;
          if (p - shown >= 0.02 || p === 1) { shown = p; setPhase({ kind: 'downloading', info, progress: p, quiet: quiet.current }); }
        },
      });
      const file = await task.downloadAsync();
      if (!file || !(await verified(file, info.sha256))) {
        file?.delete();
        throw new Error('받은 파일이 올바르지 않아요');
      }
      setPhase({ kind: 'ready', info, file });
    } catch (e) {
      setPhase({ kind: 'failed', info, message: e instanceof Error && e.message ? e.message : '받지 못했어요' });
    } finally {
      busy.current = false;
    }
  }, []);

  /** manual = 사람이 '업데이트 확인'을 눌렀음 → 조용히 받지 않고 카드를 보여 준다 ('나중에'로 숨긴 것도 다시) */
  const check = useCallback(async (manual = false): Promise<CheckResult> => {
    if (!ENABLED) return 'off';
    const cur = phaseRef.current;
    if (busy.current) { // 받는 중
      if (manual && cur.kind === 'downloading') { quiet.current = false; setHiddenFor(0); setPhase({ ...cur, quiet: false }); }
      return 'update';
    }
    lastChecked.current = Date.now();
    try {
      const res = await fetch(`${UPDATE_URL}${UPDATE_URL.includes('?') ? '&' : '?'}t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return 'error';
      const info = parseUpdateInfo(await res.json());
      if (!info) return 'error';
      if (!isNewer(info, Application.nativeBuildVersion)) { cleanUp(); return 'latest'; }
      if (manual) setHiddenFor(0);
      if (cur.kind === 'ready' && cur.info.versionCode === info.versionCode) return 'update'; // 이미 받았음
      if (manual) setPhase({ kind: 'available', info });
      else if (await onUnmeteredNetwork()) void download(info, true);
      else setPhase({ kind: 'available', info });
      return 'update';
    } catch {
      return 'error'; // 오프라인 등 — 다음에 다시
    }
  }, [download]);

  useEffect(() => {
    if (!ENABLED) return;
    const t = setTimeout(() => { void check(); }, FIRST_CHECK_DELAY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && shouldCheck(lastChecked.current, Date.now())) void check();
    });
    return () => { clearTimeout(t); sub.remove(); };
  }, [check]);

  const install = useCallback(async (file: File) => {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: file.contentUri,
        type: 'application/vnd.android.package-archive',
        flags: FLAG_GRANT_READ_URI_PERMISSION,
      });
    } catch {
      // 설치 화면을 못 열면 '출처를 알 수 없는 앱' 허용 설정으로
      await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES, {
        data: `package:${Application.applicationId}`,
      }).catch(() => undefined);
    }
  }, []);

  const checkNow = useCallback(() => check(true), [check]);

  return { phase, hiddenFor, hide: setHiddenFor, download, install, checkNow };
}

export type AppUpdate = ReturnType<typeof useAppUpdate>;

type Colors = { surface: string; fill: string; line: string; ink: string; ink3: string; accent: string; onAccent: string; danger: string };

/** 위에 뜨는 작은 카드. 조용히 받는 중이거나 '나중에'를 눌렀으면 안 보인다 */
export function UpdateBanner({ c, top, update }: { c: Colors; top: number; update: AppUpdate }) {
  const { phase, hiddenFor, hide, download, install } = update;
  if (phase.kind === 'none' || phase.info.versionCode === hiddenFor) return null;
  if (phase.kind === 'downloading' && phase.quiet) return null;

  const { info } = phase;
  const size = formatSize(info.size);
  let title = '새 버전이 있어요';
  let body = info.notes || `버전 ${info.version}`;
  let action: { label: string; onPress: () => void } | null = null;
  if (phase.kind === 'available') action = { label: size ? `받기 · ${size}` : '받기', onPress: () => { void download(info, false); } };
  if (phase.kind === 'downloading') { title = '새 버전 받는 중'; body = `${Math.round(phase.progress * 100)}%${size ? ` · ${size}` : ''}`; }
  if (phase.kind === 'ready') { title = '새 버전이 준비됐어요'; action = { label: '설치', onPress: () => { void install(phase.file); } }; }
  if (phase.kind === 'failed') { title = '새 버전을 받지 못했어요'; body = phase.message; action = { label: '다시 받기', onPress: () => { void download(info, false); } }; }

  return (
    <View style={[st.card, { top: top + 8, backgroundColor: c.surface, borderColor: c.line }]} accessibilityLiveRegion="polite">
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.title, { color: phase.kind === 'failed' ? c.danger : c.ink }]} numberOfLines={1}>{title}</Text>
        <Text style={[st.body, { color: c.ink3 }]} numberOfLines={1}>{body}</Text>
        {phase.kind === 'downloading' ? (
          <View style={[st.track, { backgroundColor: c.fill }]}>
            <View style={[st.bar, { backgroundColor: c.accent, width: `${Math.max(3, phase.progress * 100)}%` }]} />
          </View>
        ) : null}
      </View>
      {action ? (
        <Pressable onPress={action.onPress} accessibilityRole="button" style={({ pressed }) => [st.button, { backgroundColor: c.accent }, pressed && st.pressed]}>
          <Text style={[st.buttonText, { color: c.onAccent }]}>{action.label}</Text>
        </Pressable>
      ) : null}
      {phase.kind !== 'downloading' ? (
        <Pressable onPress={() => hide(info.versionCode)} accessibilityRole="button" accessibilityLabel="나중에" hitSlop={8} style={({ pressed }) => [st.close, pressed && st.pressed]}>
          <Text style={[st.closeText, { color: c.ink3 }]}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    position: 'absolute', left: 12, right: 12, zIndex: 10, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingLeft: 16, paddingRight: 8, paddingVertical: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth,
    elevation: 6, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  title: { fontSize: 15, fontWeight: '700' },
  body: { fontSize: 13 },
  track: { height: 4, borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  bar: { height: 4, borderRadius: 2 },
  button: { height: 36, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 14, fontWeight: '700' },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 15 },
  pressed: { opacity: 0.7 },
});
