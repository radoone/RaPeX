import {
  decryptShopifyToken,
  encryptShopifyToken,
  ensureOfflineSession,
  hasSessionEncryptionKey,
  isShopifyOfflineReauthError,
} from "../../firebase/functions/src/shopify-offline-session";
import { Session } from "@shopify/shopify-api";
import type { SessionStorage } from "@shopify/shopify-app-session-storage";
import type { Firestore } from "firebase-admin/firestore";

const SESSION_COLLECTION = "shopify_sessions";
const ENCRYPTED_TOKEN_PREFIX = "enc:v1:";

export function encryptSessionAccessToken(token: unknown): unknown {
  if (typeof token !== "string" || !token || token.startsWith(ENCRYPTED_TOKEN_PREFIX)) {
    return token;
  }
  if (!hasSessionEncryptionKey()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Shopify session encryption key is required in production");
    }
    return token;
  }
  return encryptShopifyToken(token);
}

export function decryptSessionAccessToken(stored: unknown): string | undefined {
  if (typeof stored !== "string" || !stored) return undefined;
  if (!stored.startsWith(ENCRYPTED_TOKEN_PREFIX)) return stored;
  return decryptShopifyToken(stored);
}

function asDate(value: unknown): Date | undefined {
  if (value instanceof Date) return value;
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return value.toDate();
  }
  return undefined;
}

function toShopifySession(data: Record<string, unknown>): Session {
  const accessToken = decryptSessionAccessToken(data.accessToken);
  const refreshToken = decryptSessionAccessToken(data.refreshToken);
  return new Session({
    ...data,
    ...(accessToken !== undefined ? { accessToken } : {}),
    ...(refreshToken !== undefined ? { refreshToken } : {}),
    id: String(data.id || ""),
    shop: String(data.shop || ""),
    state: String(data.state || ""),
    isOnline: Boolean(data.isOnline),
    expires: asDate(data.expires),
    refreshTokenExpires: asDate(data.refreshTokenExpires),
  });
}

/** Durable Shopify OAuth sessions for hosted app and task-worker runtimes. */
export class FirestoreSessionStorage implements SessionStorage {
  constructor(private readonly db: Firestore, private readonly rotateOfflineTokens = false) {}

  private sessionRef(id: string) {
    return this.db.collection(SESSION_COLLECTION).doc(encodeURIComponent(id));
  }

  async storeSession(session: Session): Promise<boolean> {
    const serialized = session.toObject();
    await this.sessionRef(session.id).set({
      ...serialized,
      ...(serialized.accessToken ? { accessToken: encryptSessionAccessToken(serialized.accessToken) } : {}),
      ...(serialized.refreshToken ? { refreshToken: encryptSessionAccessToken(serialized.refreshToken) } : {}),
      updatedAt: new Date(),
    });
    return true;
  }

  async loadSession(id: string): Promise<Session | undefined> {
    if (this.rotateOfflineTokens && id.startsWith("offline_")) {
      try {
        const session = await ensureOfflineSession(this.db, id);
        return session ? toShopifySession(session) : undefined;
      } catch (error) {
        if (isShopifyOfflineReauthError(error)) {
          console.warn("Shopify offline session requires reauthorization; returning undefined for token exchange", { id });
          return undefined;
        }
        throw error;
      }
    }
    const snapshot = await this.sessionRef(id).get();
    if (!snapshot.exists) return undefined;
    return toShopifySession(snapshot.data() || {});
  }

  async deleteSession(id: string): Promise<boolean> {
    await this.sessionRef(id).delete();
    return true;
  }

  async deleteSessions(ids: string[]): Promise<boolean> {
    for (let start = 0; start < ids.length; start += 500) {
      const batch = this.db.batch();
      ids.slice(start, start + 500).forEach((id) => batch.delete(this.sessionRef(id)));
      await batch.commit();
    }
    return true;
  }

  async findSessionsByShop(shop: string): Promise<Session[]> {
    const snapshot = await this.db.collection(SESSION_COLLECTION).where("shop", "==", shop).get();
    return snapshot.docs.map((doc) => toShopifySession(doc.data()));
  }
}
