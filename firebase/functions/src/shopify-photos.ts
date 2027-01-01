/** Extend the embedded first page, preserving a single Shopify product version. */
export async function completeShopifyPhotos(node: Record<string, any>,
  request: (query: string, variables: Record<string, unknown>) => Promise<any>) {
  const images = node.images;
  if (!Array.isArray(images?.nodes) || !images.pageInfo) throw new Error("Missing Shopify image page");
  const nodes = [...images.nodes];
  const seen = new Set<string>();
  let page = images.pageInfo;
  while (page.hasNextPage) {
    const after = page.endCursor;
    if (!after || seen.has(after)) throw new Error("Incomplete Shopify image pagination");
    seen.add(after);
    const payload = await request(`query MoreProductImages($id: ID!, $after: String!) {
      product(id: $id) { id updatedAt images(first: 100, after: $after) {
        nodes { url } pageInfo { hasNextPage endCursor }
      } }
    }`, { id: node.id, after });
    const product = payload.data?.product;
    if (payload.errors?.length || !product || product.id !== node.id || !node.updatedAt ||
        product.updatedAt !== node.updatedAt || !product.images?.pageInfo || !Array.isArray(product.images.nodes)) {
      throw new Error("Product changed or image page unavailable");
    }
    nodes.push(...product.images.nodes);
    page = product.images.pageInfo;
  }
  return { nodes };
}
