export const ZONE_PAGE = {
    add: "/zone/add"
}

export const STATS_PAGE = "/stats"

type ApiMethod = "get" | "post" | "put" | "patch" | "delete"

interface StaticApiEndpointConfig {
    method: ApiMethod;
    endpoint: string;
}

interface EndpointArgs {
    zone?: number;
    category?: number;
    restaurant?: number;
    review?: number;
    guide?: number;
    photo?: number;
    user?: number;
}

interface DynamicApiEndpointConfig {
    method: ApiMethod;
    endpoint: (args: EndpointArgs) => string;
}

export const ZONE_API = {
    list: {method: "get", endpoint: "/zones"},
    add: {method: "post", endpoint: "/zones"},
    dashboard: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/dashboard`
    },
    stats: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/stats`
    },
    update: {
        method: "patch",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}`
    },
    delete: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}`
    },
    // 장소를 같이 쓰는 사람: 목록, 아이디로 추가(만든 사람만), 빼기(만든 사람 또는 나 자신 = 나가기)
    members: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/members`
    },
    addMember: {
        method: "post",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/members`
    },
    removeMember: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/members/${args.user}`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

// 카테고리는 장소가 아니라 사용자에게 속한다 (어느 장소든 같은 목록)
export const CATEGORY_API = {
    list: {
        method: "get",
        endpoint: "/categories"
    },
    add: {
        method: "post",
        endpoint: "/categories"
    },
    update: {
        method: "patch",
        endpoint: (args: EndpointArgs) => `/categories/${args.category}`
    },
    delete: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/categories/${args.category}`
    },
    restaurants: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/categories/${args.category}/restaurants`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

export const RESTAURANT_PAGE = {
    add: "/restaurant/add",
    detail: (_id: number) => `/restaurant/${_id}`
}

export const RESTAURANT_API = {
    // 장소를 가리지 않는 내 음식점 전체
    listAll: {method: "get", endpoint: "/restaurants"},
    list: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/restaurants`
    },
    retrieve: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}`
    },
    pick: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/restaurants/pick`
    },
    add: {
        method: "post",
        endpoint: (args: EndpointArgs) => `/zones/${args.zone}/restaurants`
    },
    update: {
        method: "patch",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}`
    },
    delete: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

export const BRANCH_API = {
    list: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}/branches`
    },
    add: {
        method: "post",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}/branches`
    },
    update: {
        method: "patch",
        endpoint: (args: EndpointArgs & { branch?: number }) => `/restaurants/${args.restaurant}/branches/${args.branch}`
    },
    delete: {
        method: "delete",
        endpoint: (args: EndpointArgs & { branch?: number }) => `/restaurants/${args.restaurant}/branches/${args.branch}`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

export const RESTAURANT_REVIEW_API = {
    list: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}/reviews`
    },
    add: {
        method: "post",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}/reviews`
    },
    update: {
        method: "patch",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}/reviews/${args.review}`
    },
    delete: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/restaurants/${args.restaurant}/reviews/${args.review}`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

// 리뷰 사진. 고르자마자 먼저 올리고, 리뷰를 저장할 때 photo_ids로 붙인다
export const REVIEW_PHOTO_API = {
    upload: {method: "post", endpoint: "/review-photos"},
    delete: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/review-photos/${args.photo}`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

// 먹골목. 골목 = 먹어본 집을 골라 남에게 건네는 목록
export const GUIDE_PAGE = {
    list: "/guides",
    detail: (_id: number) => `/guides/${_id}`,
    // 로그인 없이 열리는 공개 화면
    public: (token: string) => `/g/${token}`,
}

export const GUIDE_API = {
    list: {method: "get", endpoint: "/guides"},
    add: {method: "post", endpoint: "/guides"},
    retrieve: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/guides/${args.guide}`
    },
    update: {
        method: "patch",
        endpoint: (args: EndpointArgs) => `/guides/${args.guide}`
    },
    delete: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/guides/${args.guide}`
    },
    // 실린 집을 순서째로 통째로 저장한다
    entries: {
        method: "put",
        endpoint: (args: EndpointArgs) => `/guides/${args.guide}/entries`
    },
    share: {
        method: "post",
        endpoint: (args: EndpointArgs) => `/guides/${args.guide}/share`
    },
    unshare: {
        method: "delete",
        endpoint: (args: EndpointArgs) => `/guides/${args.guide}/share`
    },
    // A4 가로 팜플렛 PDF
    pdf: {
        method: "get",
        endpoint: (args: EndpointArgs) => `/guides/${args.guide}/pdf`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

export const USER_API = {
    retrieve: {
        method: "get",
        endpoint: `/users/me`
    },
    update: {
        method: "patch",
        endpoint: `/users/me`
    },
    changePassword: {
        method: "patch",
        endpoint: `/users/me/password`
    },
    export: {
        method: "get",
        endpoint: `/users/me/export`
    },
    import: {
        method: "post",
        endpoint: `/users/me/import`
    },
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;

export const PUSH_API = {
    config: {method: "get", endpoint: `/push/config`},
    subscribe: {method: "post", endpoint: `/push/subscriptions`},
    unsubscribe: {method: "delete", endpoint: `/push/subscriptions`},
    test: {method: "post", endpoint: `/push/test`},
    send: {method: "post", endpoint: `/push/send`},
} satisfies Record<string, StaticApiEndpointConfig | DynamicApiEndpointConfig>;
