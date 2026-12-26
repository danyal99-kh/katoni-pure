import type {
  Banner,
  BasketballBanner,
  Brand,
  Category,
  HomeSection,
  ProductDetail,
  ProductListItem,
} from "@/lib/api/catalog";
import type { PublicStoreSettings } from "@/lib/api/settings";

export type HomeInitialData = {
  banners: Banner[];
  sections: HomeSection[];
  categories: Category[];
  brands: Brand[];
  basketballProducts: ProductListItem[];
  discountedProducts: ProductListItem[];
  basketballBanner?: BasketballBanner;
};

export type ShopInitialData = {
  products: ProductListItem[];
  total: number;
  categories: Category[];
  brands: Brand[];
  queryKey: string;
};

export type StorefrontProps = {
  initialSettings?: PublicStoreSettings | null;
  initialCategories?: Category[] | null;
  initialHome?: HomeInitialData | null;
  initialShop?: ShopInitialData | null;
  initialProduct?: ProductDetail | null;
  initialCategoriesData?: Category[] | null;
  guideSlug?: string;
};
