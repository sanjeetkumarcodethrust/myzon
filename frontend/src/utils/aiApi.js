import { getBackendBaseUrl, requestApi } from './api';
import { useAuthStore, useCartStore, useWishlistStore, useUIStore } from '../store/useStore';

export const getOrCreateGuestSessionId = () => {
  try {
    let id = localStorage.getItem('myzon_ai_session');
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('myzon_ai_session', id);
    }
    return id;
  } catch {
    return `guest_${Date.now()}`;
  }
};

const getAuthHeaders = () => {
  const validUser = useAuthStore.getState().checkSessionExpiry();
  const token = validUser?.token || null;
  return {
    'Content-Type': 'application/json',
    'x-ai-session': getOrCreateGuestSessionId(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const applyAiClientAction = (action) => {
  if (!action || !action.type) return;
  const cartStore = useCartStore.getState();
  const wishlistStore = useWishlistStore.getState();
  const uiStore = useUIStore.getState();

  if (action.type === 'cart_add' && action.product) {
    const qty = Math.max(1, Number(action.quantity) || 1);
    const existing = cartStore.cartItems.find((i) => String(i.id) === String(action.product.id));
    if (existing) {
      cartStore.updateQuantity(existing.id, existing.qty + qty);
      uiStore.showToast(`Updated "${action.product.title.slice(0, 24)}..." in Bag!`, 'cart');
    } else {
      const next = [...cartStore.cartItems, { ...action.product, qty }];
      cartStore.setCartItems(next);
      uiStore.showToast(`Added "${action.product.title.slice(0, 24)}..." to Bag!`, 'cart');
    }
  } else if (action.type === 'cart_update') {
    const existing = cartStore.cartItems.find((i) => String(i.id) === String(action.productId));
    if (existing) cartStore.updateQuantity(existing.id, Number(action.quantity) || 1);
  } else if (action.type === 'cart_remove') {
    const existing = cartStore.cartItems.find((i) => String(i.id) === String(action.productId));
    if (existing) cartStore.removeFromCart(existing.id);
  } else if (action.type === 'cart_clear') {
    cartStore.clearCart();
  } else if (action.type === 'wishlist_add' && action.product) {
    const exists = wishlistStore.wishlistItems.some((i) => String(i.id) === String(action.product.id));
    if (!exists) wishlistStore.addToWishlist(action.product);
  } else if (action.type === 'wishlist_remove') {
    const existing = wishlistStore.wishlistItems.find((i) => String(i.id) === String(action.productId));
    if (existing) wishlistStore.removeFromWishlist(existing.id);
  }
};

export const streamAiChat = async ({ message, conversationId, signal, onEvent }) => {
  const base = getBackendBaseUrl();
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const candidates = [];
  if (base) candidates.push(`${base}/api/ai/chat`);
  candidates.push('/api/ai/chat');
  if (isLocalhost) candidates.push('http://localhost:5000/api/ai/chat');

  let response = null;
  let lastErr = null;

  for (let i = 0; i < candidates.length; i++) {
    const authHeaders = getAuthHeaders();
    try {
      const res = await fetch(candidates[i], {
        method: 'POST',
        headers: {
          ...authHeaders,
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          message,
          conversationId: conversationId || undefined,
          stream: true,
        }),
        signal,
      });

      if (!res.ok) {
        if (res.status === 401 && authHeaders.Authorization) {
          useAuthStore.getState().expireSession();
        }
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const errJson = await res.json();
          const err = new Error(errJson.message || `Request failed (${res.status})`);
          if (res.status >= 400 && res.status < 500 && res.status !== 404) {
            err.noRetry = true;
          }
          throw err;
        }
        if (i < candidates.length - 1) continue;
        throw new Error(`AI service error (${res.status})`);
      }

      response = res;
      break;
    } catch (err) {
      if (err?.name === 'AbortError' || err?.noRetry) throw err;
      lastErr = err;
      const msg = String(err.message || '');
      const isNetworkOrGateway =
        msg.includes('Failed to fetch') ||
        msg.includes('NetworkError') ||
        msg.includes('Load failed') ||
        msg.includes('Request failed (5');
      if (i === candidates.length - 1 || !isNetworkOrGateway) {
        throw err;
      }
    }
  }

  if (!response || !response.body) {
    throw lastErr || new Error('Unable to reach MyZon AI.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload) continue;
      try {
        const evt = JSON.parse(payload);
        if (evt.type === 'client_action' && evt.action) {
          applyAiClientAction(evt.action);
        }
        onEvent(evt);
      } catch {
        // Ignore malformed frame
      }
    }
  }
};

export const listAiConversations = () =>
  requestApi('/api/ai/conversations', {
    method: 'GET',
    headers: { 'x-ai-session': getOrCreateGuestSessionId() },
  });

export const getAiConversation = (id) =>
  requestApi(`/api/ai/conversations/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { 'x-ai-session': getOrCreateGuestSessionId() },
  });

export const deleteAiConversation = (id) =>
  requestApi(`/api/ai/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'x-ai-session': getOrCreateGuestSessionId() },
  });

export const confirmAiAction = async (actionId, decision = 'confirm') => {
  const res = await requestApi(`/api/ai/actions/${encodeURIComponent(actionId)}/confirm`, {
    method: 'POST',
    headers: { 'x-ai-session': getOrCreateGuestSessionId() },
    body: JSON.stringify({ decision }),
  });
  if (res?.data?.clientAction) {
    applyAiClientAction(res.data.clientAction);
  }
  return res;
};
