// Owner test billing bypass is disabled for Shopify App Store and clean pricing verification.
export async function hasOwnerTestAccess(_shop: string): Promise<boolean> {
  return false;
}
