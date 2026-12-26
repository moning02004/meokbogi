/**
 * 먹보기 앱 — 집에서 띄운 먹보기 웹을 앱으로 감싼다 (웹이 곧 화면, 앱은 겉껍질).
 *  - 주소: 빌드 때 EXPO_PUBLIC_WEB_URL, 없으면 처음 켤 때 묻는다(기기에 저장, '주소 바꾸기'로 다시).
 *  - 먹보기 웹 안에서만 다니고, 다른 사이트·지도·전화는 바깥 앱으로 (src/links.ts routeRequest).
 *    통합 로그인(API /auth/oidc/start → IdP)은 먹보기로 돌아올 때까지 앱 안에서 (로그인 쿠키가 앱에 남게).
 *  - 앱 주소 meokbogi://open(그냥 열기)·meokbogi://<경로> → 그 화면 (투게더 홈 '연결 앱'이 이것으로 연다).
 *  - 새 버전: src/updater.tsx 가 GitHub 릴리스의 version.json 을 보고 받아서 설치 화면을 띄운다.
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

import { deepLinkPath, isAuthStart, isTabRoot, normalizeAddress, routeRequest, sameOrigin, START_PATH } from './src/links';
import { UpdateBanner } from './src/updater';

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
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top, paddingBottom: inset.bottom }}>
      <StatusBar style="auto" />
      {base === undefined ? null
        : base === null || editing ? <AddressScreen c={c} initial={base ?? ''} onSave={save} onCancel={base ? () => setEditing(false) : undefined} />
          : <Web key={base} base={base} c={c} onChangeAddress={() => setEditing(true)} />}
      <UpdateBanner c={c} top={inset.top} />
    </View>
  );
}

function Web({ base, c, onChangeAddress }: { base: string; c: Colors; onChangeAddress: () => void }) {
  const web = useRef<WebView<object>>(null); // <object>: 라이브러리 타입이 기본값이면 props 가 never 가 된다
  const canBack = useRef(false);
  const lastBack = useRef(0);
  const loaded = useRef(false);
  const current = useRef(base);
  const signingIn = useRef(false); // 통합 로그인 중 (IdP 화면도 앱 안에서)
  const [uri, setUri] = useState(base + START_PATH);
  const [failed, setFailed] = useState<string | null>(null);

  // 앱 주소로 켜졌거나(처음) 켜져 있는 동안 들어온 경우 → 그 화면으로
  const openPath = useCallback((url: string | null) => {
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

  const retry = () => { setFailed(null); web.current?.reload(); };

  return (
    <View style={{ flex: 1 }}>
      <WebView<object>
        ref={web}
        source={{ uri }}
        style={{ flex: 1, backgroundColor: c.bg }}
        originWhitelist={['*']}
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
        onLoadEnd={() => { loaded.current = true; hideSplash(); }}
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
