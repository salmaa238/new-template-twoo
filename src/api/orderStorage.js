const PREFIX = 'order:';
const IDS_KEY = 'guest_order_ids';
export const ORDER_CREATED_EVENT = 'storefront:order-created';

export function saveGuestOrder(order) {
  const id = order?.id ?? order?.order_id;
  if (!id) return;
  const savedOrder = order.id ? order : { ...order, id };
  try {
    sessionStorage.setItem(`${PREFIX}${id}`, JSON.stringify(savedOrder));
    const ids = JSON.parse(sessionStorage.getItem(IDS_KEY) || '[]');
    const idStr = String(id);
    if (!ids.includes(idStr)) {
      ids.unshift(idStr);
      sessionStorage.setItem(IDS_KEY, JSON.stringify(ids.slice(0, 30)));
    }
    // `storage` does not fire in the tab that performed the write. Notify
    // mounted React order lists immediately instead of waiting for realtime.
    window.dispatchEvent(new CustomEvent(ORDER_CREATED_EVENT, { detail: savedOrder }));
  } catch (_) {
    // ignore storage failures
  }
}

export function getGuestOrder(id) {
  if (!id) return null;
  try {
    const raw = sessionStorage.getItem(`${PREFIX}${id}`);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function getGuestOrderIds() {
  try {
    return JSON.parse(sessionStorage.getItem(IDS_KEY) || '[]');
  } catch (_) {
    return [];
  }
}
