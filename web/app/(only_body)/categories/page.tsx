"use client"

import {PageHeader} from "@/components/ui/page_header";
import {useRouter} from "next/navigation"

import {CategoryManager} from "@/components/settings/category_manager"
import {syncZones} from "@/lib/zone"

// 카테고리별로 어느 장소에 어떤 음식점이 있는지 보는 페이지 (내정보 → 카테고리별 음식점)
export default function Page() {
    const router = useRouter()

    return (
        <div className="min-h-[100%] bg-surface pb-10">
            <PageHeader title="카테고리별 음식점" onBack={() => router.back()}/>
            <div className="px-5 pt-2">
                <CategoryManager onCategoriesChange={(_, mutated) => {
                    // 상단바·음식점 필터·뽑기가 쓰는 전역 카테고리 목록도 맞춘다
                    if (mutated) syncZones().catch(() => null)
                }}/>
            </div>
        </div>
    )
}
