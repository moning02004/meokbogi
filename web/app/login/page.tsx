"use client"

import {useRouter} from "next/navigation";
import {Suspense, useEffect, useState} from "react";
import {LoadingPage} from "@/components/loading";
import {LoginForm} from "@/components/auth/login_form";
import {AppDownloadButton} from "@/components/app_download_link";
import {attemptAutoLogin} from "@/lib/auth";
import {startSsoAutomatically} from "@/lib/sso_auto";

export default function Page() {
    const router = useRouter()
    const [isCheckingAutoLogin, setIsCheckingAutoLogin] = useState(true)

    // refresh 쿠키가 아직 살아있으면 로그인 폼을 보여주지 않고 바로 들여보낸다.
    useEffect(() => {
        attemptAutoLogin().then((success) => {
            if (success) {
                router.replace("/home")
                return
            }
            // 투게더 연결 앱이면 통합 로그인을 바로 (실패해 돌아왔거나 직접 로그아웃했으면 폼을 보인다)
            startSsoAutomatically().then((started) => { if (!started) setIsCheckingAutoLogin(false) })
        })
    }, [])

    if (isCheckingAutoLogin) return <LoadingPage/>

    return (
        <Suspense fallback={<LoadingPage/>}>
            <div className="min-h-dvh bg-surface pt-6">
                <LoginForm/>
                <AppDownloadButton/>
            </div>
        </Suspense>
    )
}