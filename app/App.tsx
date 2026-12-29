/**
 * 먹보기 앱 — 집에서 띄운 먹보기 웹을 앱으로 감싼다 (웹이 곧 화면, 앱은 겉껍질).
 *  - 주소: 빌드 때 EXPO_PUBLIC_WEB_URL, 없으면 처음 켤 때 묻는다(기기에 저장, '주소 바꾸기'로 다시).
 *  - 먹보기 웹 안에서만 다니고, 다른 사이트·지도·전화는 바깥 앱으로 (src/links.ts routeRequest).
 *    통합 로그인(API /auth/oidc/start → IdP)은 먹보기로 돌아올 때까지 앱 안에서 (로그인 쿠키가 앱에 남게).
 *  - 앱 주소 meokbogi://open(그냥 열기)·meokbogi://<경로> → 그 화면 (투게더 홈 '연결 앱'이 이것으로 연다).
 *    투게더가 연 것(open?from=together)이고 로그인 전이면 통합 로그인을 바로 시작한다(처음 한 번만 IdP 비밀번호 — 쿠키는 앱마다 따로).
 *  - 새 버전: src/updater.tsx 가 GitHub 릴리스의 version.json 을 보고 받아서 설치 화면을 띄운다.
 *    웹 내정보의 '앱 버전 · 업데이트 확인'은 웹 ↔ 앱 메시지로 (window.MeokbogiApp, 'meokbogi-app' 이벤트 — web/lib/native_app.ts).
 *  - 아래: 웹뷰를 화면 끝(시스템 바 뒤)까지 그리고, 시스템 바 높이를 CSS 변수 --app-safe-bottom 으로 넣어 준다.
 *    웹은 브라우저의 env(safe-area-inset-bottom) 와 같은 규칙으로 하단 메뉴·시트를 놓는다 (웹과 같은 간격).
 *  - 안드로이드 뒤로: 웹 안에서 뒤로 → 탭 첫 화면(홈·뽑기·음식점·내정보, 하단 메뉴가 보이는 곳)이면 '한 번 더 누르면 앱이 닫혀요' → 2초 안에 한 번 더면 닫기 (투게더와 같음).
 */
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, BackHandler, Platform, Pressable, StyleSheet, Text, TextInput, ToastAndroid, useColorScheme, View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { deepLinkPath, fromTogether, isAuthStart, isTabRoot, normalizeAddress, routeRequest, sameOrigin, START_PATH } from './src/links';
import { APP_VERSION, UpdateBanner, useAppUpdate, type AppUpdate } from './src/updater';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
const hideSplash = () => { void SplashScreen.hideAsync().catch(() => undefined); };

const STORE_KEY = 'web_url';
const BUILT_IN = normalizeAddress(process.env.EXPO_PUBLIC_WEB_URL ?? '');
const BACK_EXIT_MS = 2000;
const SPLASH_MAX_MS = 4000;

// 먹보기 웹(globals.css)과 같은 색
const LIGHT = { bg: '#F3F4F7', surface: '#FFFFFF', fill: '#EEF0F4', line: '#E6E9EE', ink: '#17191F', ink3: '#666D7A', accent: '#BBDB7A', onAccent: '#17191F', danger: '#C62D25' };
const DARK = { bg: '#0F1115', surface: '#1A1D23', fill: '#262A32', line: '#2C3038', ink: '#F2F4F7', ink3: '#969DAA', accent: '#BBDB7A', onAccent: '#17191F', danger: '#FF6B61' };
type Colors = typeof LIGHT;

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

function Root() {
  const c = useColorScheme() === 'dark' ? DARK : LIGHT;
  const inset = useSafeAreaInsets();
  const [base, setBase] = useState<string | null | undefined>(undefined); // undefined = 읽는 중, null = 주소 없음
  const [editing, setEditing] = useState(false);
  const update = useAppUpdate();

  useEffect(() => {
    SecureStore.getItemAsync(STORE_KEY)
      .then((saved) => setBase(normalizeAddress(saved ?? '') ?? BUILT_IN))
      .catch(() => setBase(BUILT_IN));
  }, []);

  const save = async (url: string) => {
    await SecureStore.setItemAsync(STORE_KEY, url).catch(() => undefined);
    setBase(url);
    setEditing(false);
  };

  useEffect(() => { if (base === null || editing) hideSplash(); }, [base, editing]);

  return (
    // 웹을 보일 때는 아래를 비우지 않는다 (웹이 --app-safe-bottom 으로 직접 피한다)
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top, paddingBottom: base && !editing ? 0 : inset.bottom }}>
      <StatusBar style="auto" />
      {base === undefined ? null
        : base === null || editing ? <AddressScreen c={c} initial={base ?? ''} onSave={save} onCancel={base ? () => setEditing(false) : undefined} />
          : <Web key={base} base={base} c={c} bottom={inset.bottom} update={update} onChangeAddress={() => setEditing(true)} />}
      <UpdateBanner c={c} top={inset.top} update={update} />
    </View>
  );
}

/** 웹에 넣는 것: 앱 버전(window.MeokbogiApp)과 시스템 바 높이(--app-safe-bottom). 페이지마다 처음에 */
function pageSetup(bottom: number): string {
  return `(function () {
    window.MeokbogiApp = ${JSON.stringify(APP_VERSION)};
    var set = function () {
      var d = document.documentElement;
      if (!d) return false;
      d.style.setProperty('--app-safe-bottom', '${Math.round(bottom)}px');
      return true;
    };
    if (!set()) document.addEventListener('DOMContentLoaded', set, { once: true });
  })(); true;`;
}

/** 투게더 '연결 앱'에서 열림 → 웹에 표시(5분)를 남기고, 로그인 화면이면 다시 불러 통합 로그인을 바로 시작하게 (web/lib/sso_auto.ts) */
const FROM_TOGETHER_JS = "try{sessionStorage.setItem('fromTogether',String(Date.now()))}catch(e){}"
  + "if(location.pathname==='/login'||location.pathname==='/')location.reload();true;";

/** 앱 → 웹: window 'meokbogi-app' 이벤트 */
const toWeb = (detail: object) => `window.dispatchEvent(new CustomEvent('meokbogi-app', { detail: ${JSON.stringify(detail)} })); true;`;

function Web({ base, c, bottom, update, onChangeAddress }: { base: string; c: Colors; bottom: number; update: AppUpdate; onChangeAddress: () => void }) {
  const web = useRef<WebView<object>>(null); // <object>: 라이브러리 타입이 기본값이면 props 가 never 가 된다
  const canBack = useRef(false);
  const lastBack = useRef(0);
  const loaded = useRef(false);
  const current = useRef(base);
  const signingIn = useRef(false); // 통합 로그인 중 (IdP 화면도 앱 안에서)
  const [uri, setUri] = useState(base + START_PATH);
  const pendingTogether = useRef(false); // 투게더가 열었는데 웹이 아직 안 떴으면 뜬 뒤에
  const [failed, setFailed] = useState<string | null>(null);

  // 앱 주소로 켜졌거나(처음) 켜져 있는 동안 들어온 경우 → 그 화면으로
  const openPath = useCallback((url: string | null) => {
    if (fromTogether(url)) {
      if (loaded.current) web.current?.injectJavaScript(FROM_TOGETHER_JS);
      else pendingTogether.current = true;
    }
    const path = url ? deepLinkPath(url) : null;
    if (!path) return;
    const target = base + (path === '/' ? START_PATH : path);
    if (path === '/' && loaded.current) return; // meokbogi://open = 그냥 앱 열기 (보던 화면 그대로)
    if (loaded.current) web.current?.injectJavaScript(`location.assign(${JSON.stringify(target)}); true;`);
    else setUri(target);
  }, [base]);
  useEffect(() => {
    void Linking.getInitialURL().then(openPath);
    const sub = Linking.addEventListener('url', (e) => openPath(e.url));
    return () => sub.remove();
  }, [openPath]);

  useEffect(() => {
    const t = setTimeout(hideSplash, SPLASH_MAX_MS); // 느린 연결에서도 스플래시에 갇히지 않게
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!failed && canBack.current && !isTabRoot(current.current, base)) { web.current?.goBack(); return true; }
      const now = Date.now();
      if (now - lastBack.current <= BACK_EXIT_MS) return false; // 닫기
      lastBack.current = now;
      ToastAndroid.show('한 번 더 누르면 앱이 닫혀요', ToastAndroid.SHORT);
      return true;
    });
    return () => sub.remove();
  }, [failed, base]);

  // 화면을 돌리거나 내비게이션 방식을 바꿔 시스템 바 높이가 달라지면
  useEffect(() => { if (loaded.current) web.current?.injectJavaScript(pageSetup(bottom)); }, [bottom]);

  // 웹 → 앱 (먹보기 웹 페이지가 보낸 것만)
  const { checkNow } = update;
  const onMessage = useCallback((e: { nativeEvent: { data: string; url: string } }) => {
    if (!sameOrigin(e.nativeEvent.url, base)) return;
    let msg: { type?: unknown };
    try { msg = JSON.parse(e.nativeEvent.data) as { type?: unknown }; } catch { return; }
    if (msg?.type === 'update-check') {
      void checkNow().then((result) => web.current?.injectJavaScript(toWeb({ type: 'update-check', result })));
    }
  }, [base, checkNow]);

  const retry = () => { setFailed(null); web.current?.reload(); };

  return (
    <View style={{ flex: 1 }}>
      <WebView<object>
        ref={web}
        source={{ uri }}
        style={{ flex: 1, backgroundColor: c.bg }}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={pageSetup(bottom)}
        injectedJavaScript={pageSetup(bottom)} // 다 그린 뒤에 한 번 더 (처음에 못 넣었거나 화면이 지웠을 때)
        onMessage={onMessage}
        onShouldStartLoadWithRequest={(req: WebViewNavigation & { isTopFrame?: boolean }) => {
          if (req.isTopFrame === false) return true; // 페이지 안 작은 창(iframe)은 그대로
          if (isAuthStart(req.url)) signingIn.current = true;
          else if (sameOrigin(req.url, base)) signingIn.current = false; // 먹보기로 돌아옴
          const where = routeRequest(req.url, base, signingIn.current);
          if (where === 'inside') return true;
          if (where === 'outside') void Linking.openURL(req.url).catch(() => undefined);
          return false;
        }}
        onNavigationStateChange={(s: WebViewNavigation) => { canBack.current = s.canGoBack; current.current = s.url; }}
        onLoadEnd={() => {
          loaded.current = true;
          hideSplash();
          if (pendingTogether.current) { pendingTogether.current = false; web.current?.injectJavaScript(FROM_TOGETHER_JS); }
        }}
        onError={(e) => { hideSplash(); setFailed(e.nativeEvent.description || '연결하지 못했어요'); }}
        onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500 && sameUrl(e.nativeEvent.url, uri)) setFailed(`서버 오류 (${e.nativeEvent.statusCode})`); }}
        onContentProcessDidTerminate={() => web.current?.reload()}
        onRenderProcessGone={() => { web.current?.reload(); return true; }}
        applicationNameForUserAgent="MeokbogiApp/1.0"
        setSupportMultipleWindows={false}
        allowsBackForwardNavigationGestures
        domStorageEnabled
        sharedCookiesEnabled
        allowFileAccess={false}
        textZoom={100}
        overScrollMode="never"
        bounces={false}
        webviewDebuggingEnabled={__DEV__}
        startInLoadingState
        renderLoading={() => <View style={[StyleSheet.absoluteFill, st.center, { backgroundColor: c.bg }]}><ActivityIndicator color={c.ink3} /></View>}
      />
      {failed ? (
        <View style={[StyleSheet.absoluteFill, st.center, { backgroundColor: c.bg, padding: 32, gap: 10 }]}>
          <Text style={[st.title, { color: c.ink }]}>먹보기에 연결하지 못했어요</Text>
          <Text style={[st.body, { color: c.ink3 }]}>인터넷 연결을 확인하고 다시 시도해 주세요.</Text>
          <Text style={[st.small, { color: c.ink3 }]} numberOfLines={2}>{base} · {failed}</Text>
          <Pressable onPress={retry} accessibilityRole="button" style={({ pressed }) => [st.button, { backgroundColor: c.accent, marginTop: 14 }, pressed && st.pressed]}>
            <Text style={[st.buttonText, { color: c.onAccent }]}>다시 시도</Text>
          </Pressable>
          <Pressable onPress={onChangeAddress} accessibilityRole="button" style={({ pressed }) => [st.button, { backgroundColor: c.fill }, pressed && st.pressed]}>
            <Text style={[st.buttonText, { color: c.ink }]}>주소 바꾸기</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const sameUrl = (a: string, b: string) => a.replace(/\/$/, '') === b.replace(/\/$/, '');

function AddressScreen({ c, initial, onSave, onCancel }: { c: Colors; initial: string; onSave: (url: string) => void; onCancel?: () => void }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const url = normalizeAddress(text);
    if (!url) { setError('주소를 확인해 주세요 (예: meokbogi.example.com)'); return; }
    onSave(url);
  };
  return (
    <View style={{ flex: 1, padding: 24, paddingTop: 48, gap: 10 }}>
      <Text style={[st.big, { color: c.ink }]}>먹보기 주소</Text>
      <Text style={[st.body, { color: c.ink3 }]}>집에서 띄운 먹보기 웹 주소를 넣어 주세요. 다음부터는 바로 열려요.</Text>
      <TextInput
        value={text}
        onChangeText={(t) => { setText(t); setError(null); }}
        placeholder="meokbogi.example.com"
        placeholderTextColor={c.ink3}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        inputMode="url"
        returnKeyType="go"
        onSubmitEditing={submit}
        accessibilityLabel="먹보기 웹 주소"
        style={[st.input, { color: c.ink, backgroundColor: c.surface, borderColor: error ? c.danger : c.line }]}
      />
      {error ? <Text style={[st.small, { color: c.danger }]}>{error}</Text> : null}
      <Pressable onPress={submit} accessibilityRole="button" style={({ pressed }) => [st.button, { backgroundColor: c.accent, marginTop: 8 }, pressed && st.pressed]}>
        <Text style={[st.buttonText, { color: c.onAccent }]}>열기</Text>
      </Pressable>
      {onCancel ? (
        <Pressable onPress={onCancel} accessibilityRole="button" style={({ pressed }) => [st.button, { backgroundColor: c.fill }, pressed && st.pressed]}>
          <Text style={[st.buttonText, { color: c.ink }]}>취소</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'left' },
  small: { fontSize: 13, textAlign: 'center' },
  input: { height: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, fontSize: 16, marginTop: 12 },
  button: { height: 52, alignSelf: 'stretch', borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
});
