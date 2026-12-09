export function hasShopifyLaunchParams(url: URL): boolean {
  const shop = url.searchParams.get("shop")?.trim();
  if (!shop) {
    return false;
  }

  return Boolean(
    url.searchParams.get("host")?.trim() ||
      url.searchParams.get("hmac")?.trim() ||
      url.searchParams.get("id_token")?.trim() ||
      url.searchParams.get("session")?.trim() ||
      url.searchParams.get("embedded") === "1",
  );
}
