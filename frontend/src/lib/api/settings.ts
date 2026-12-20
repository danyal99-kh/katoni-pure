import api from "../api";

export type PublicStoreSettings = {
  store_name: string;
  phone: string;
  email: string;
  address: string;
  instagram: string;
  telegram: string;
  whatsapp: string;
  shipping_cost: number;
  free_shipping_threshold: number;
  announcement: string;
  support_hours?: string;
  shipping_methods?: string;
  delivery_time?: string;
  about_content?: string;
  terms_content?: string;
  privacy_content?: string;
  shipping_policy_content?: string;
  return_policy_content?: string;
  size_guide_content?: string;
  size_chart?: Array<{ size: string; foot_length_cm: string; note?: string }>;
  faq_items?: Array<{ question: string; answer: string }>;
};

export async function fetchStoreSettings(): Promise<PublicStoreSettings> {
  const { data } = await api.get<{ success: boolean; settings: PublicStoreSettings }>(
    "/store/settings/"
  );
  return data.settings;
}

export type NewsletterSubscribeResponse = {
  success: boolean;
  already_subscribed: boolean;
  message: string;
};

export async function subscribeNewsletter(
  email: string,
  source = "homepage"
): Promise<NewsletterSubscribeResponse> {
  const { data } = await api.post<NewsletterSubscribeResponse>(
    "/store/newsletter/",
    { email, source }
  );
  return data;
}
