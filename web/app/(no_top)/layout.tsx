"use client";

import {Providers} from "@/app/(main)/providers";
import {LoadingPage} from "@/components/loading";
import {useAuthBootstrap} from "@/hooks/useAuthBootstrap";
import {useZoneBootstrap} from "@/hooks/useZoneBootstrap";
import {Topbar} from "@/components/ui/top_bar";
import {Bottombar, BOTTOMBAR_SPACE} from "@/components/ui/bottom_bar";

export default function MainLayout({children}: {
    children: React.ReactNode;
}) {
    const {isReady} = useAuthBootstrap()
    useZoneBootstrap(isReady)

    if (!isReady) return <LoadingPage/>

    return (
        <div className="relative flex flex-col h-dvh w-full max-w-[560px] mx-auto bg-bg">
            <div className={`flex-1 min-h-0 overflow-y-auto ${BOTTOMBAR_SPACE}`}>
                <Providers>
                    {children}
                </Providers>
            </div>

            <Bottombar/>
        </div>
    );
}
