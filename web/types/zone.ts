export interface ZoneType {
    id: number;
    name: string;
    category: CategoryType[]
    latest_ordered_at: string | null
    // 같이 쓰는 장소: 내가 만든 장소인지, 만든 사람 이름, 구성원 수(만든 사람 빼고)
    is_owner?: boolean
    owner?: string
    member_count?: number
}

// 장소를 같이 쓰는 사람 (만든 사람이 맨 앞)
export interface ZoneMemberType {
    id: number;
    username: string;
    name: string;
    is_owner: boolean;
    is_me: boolean;
}

export interface CategoryType {
    id: number;
    keyword: string;
}

// 카테고리 관리 화면에서만 쓰는, 음식점 개수가 붙은 형태
export interface ManagedCategoryType extends CategoryType {
    restaurant_count: number;
    // 이 카테고리만 붙은 음식점 수. 0이 아니면 지울 수 없다
    exclusive_restaurant_count: number;
    // 장소별 음식점 수 (장소 순서대로)
    zones: { id: number; name: string; count: number }[];
}
