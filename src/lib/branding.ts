export const BRAND_NAME = "Collection One";
export const BRAND_DOMAIN = "collectionone.local";
export const BRAND_LOGO_PATH = "/brand/collection-one-logo.png";

export const EMAIL_TEMPLATES = {
  senderName: BRAND_NAME,
  footer: `${BRAND_NAME} · Automated branch notification`,
  subject: (topic: string) => `${BRAND_NAME} · ${topic}`,
};

export const NOTIFICATION_TEMPLATES = {
  sms: (message: string) => `[${BRAND_NAME}] ${message}`,
  pushTitle: BRAND_NAME,
};

export const MOBILE_APP_CONFIG = {
  displayName: BRAND_NAME,
  androidPackageSuffix: "collectionone",
  iosBundleSuffix: "collectionone",
  iconAsset: "assets/branding/collection-one-round-logo.png",
  splashBackground: "#f5f0ed",
};
