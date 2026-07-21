import { useCallback, useEffect, useState } from 'react';
import { apiGet } from './client.js';
import { useT } from '../i18n/LanguageContext.jsx';
import { readRestaurantCache, writeRestaurantCache } from './restaurant-cache.js';
import { applyThemeFromRestaurant } from './theme.js';
import storefrontApi from './storefront.js';
import {
  normalizeRestaurant,
  normalizeCategory,
  normalizeMenuItem,
  normalizeOrder,
  normalizeTable,
  normalizeAddress,
  normalizeBooking,
} from './normalizers.js';
import { getGuestOrder, ORDER_CREATED_EVENT } from './orderStorage.js';

function useApiResource(path, { deps = [], enabled = true, skip = false, pollMs = 0, transform } = {}) {
  const { lang } = useT();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(!skip);
  const [error, setError] = useState(null);

  const mutate = useCallback((updater) => {
    setData((current) => (typeof updater === 'function' ? updater(current) : updater));
  }, []);

  const reload = useCallback(async () => {
    if (skip || !enabled || !path) return;
    setLoading(true);
    setError(null);
    try {
      const json = await apiGet(path, { lang });
      const raw = json?.data ?? null;
      setData(transform ? transform(raw) : raw);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [path, lang, enabled, skip, transform]);

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, lang, enabled, skip, ...deps]);

  useEffect(() => {
    if (!pollMs || skip || !enabled || !path) return;
    let cancelled = false;
    const tick = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const json = await apiGet(path, { lang });
        const raw = json?.data ?? null;
        if (!cancelled) setData(transform ? transform(raw) : raw);
      } catch (_) {
        // ignore polling errors
      }
    };
    const id = setInterval(tick, pollMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [path, lang, enabled, skip, pollMs, transform]);

  return { data, loading, error, reload, mutate };
}

export function useRestaurant() {
  const { lang } = useT();
  const [data, setData] = useState(() => {
    const cached = readRestaurantCache();
    return cached ? normalizeRestaurant(cached) : null;
  });
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setError(null);
    if (!data) setLoading(true);
    try {
      const payload = await storefrontApi.getRestaurant({ lang });
      if (payload) {
        const normalized = normalizeRestaurant(payload);
        setData(normalized);
        writeRestaurantCache(payload);
        applyThemeFromRestaurant(payload);
      }
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // Components render before the initial restaurant request settles. Returning
  // an empty model prevents a startup render error without changing the UI.
  return { data: data || {}, loading, error, reload };
}

export function useCategories() {
  return useApiResource('/categories', {
    transform: (raw) => (Array.isArray(raw) ? raw.map(normalizeCategory) : []),
  });
}

export function useMenu() {
  return useApiResource('/menu', {
    transform: (raw) => (Array.isArray(raw) ? raw.map(normalizeMenuItem).filter(Boolean) : []),
  });
}

export function useOffers() {
  return useApiResource('/offers');
}

export function useTables() {
  return useApiResource('/tables', {
    transform: (raw) => (Array.isArray(raw) ? raw.map(normalizeTable) : []),
  });
}

export function usePaymentMethods(orderType, { skip } = {}) {
  const { lang } = useT();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(!skip);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    if (skip || !orderType) return;
    setLoading(true);
    setError(null);
    try {
      const methods = await storefrontApi.getPaymentMethods(orderType, { lang });
      setData(Array.isArray(methods) ? methods : []);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [orderType, lang, skip]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}

export function useBookings({ skip } = {}) {
  const { t } = useT();
  return useApiResource('/bookings', {
    skip,
    transform: (raw) => (Array.isArray(raw) ? raw.map((b) => normalizeBooking(b, t)) : []),
  });
}

export function useAddresses({ skip } = {}) {
  return useApiResource('/addresses', {
    skip,
    transform: (raw) => (Array.isArray(raw) ? raw.map(normalizeAddress) : []),
  });
}

export function useOrders({ skip, pollMs = 0 } = {}) {
  const { t } = useT();
  const result = useApiResource('/orders', {
    skip,
    pollMs,
    transform: (raw) => (Array.isArray(raw) ? raw.map((o) => normalizeOrder(o, t)) : []),
  });

  useEffect(() => {
    const addCreatedOrder = (event) => {
      const order = normalizeOrder(event.detail, t);
      if (!order) return;
      result.mutate((current) => {
        const orders = Array.isArray(current) ? current : [];
        return orders.some((item) => String(item.rawId) === String(order.rawId))
          ? orders
          : [order, ...orders];
      });
      // Reconcile in the background. A failed realtime/WebSocket connection
      // cannot prevent the successful REST response from appearing locally.
      result.reload();
    };
    window.addEventListener(ORDER_CREATED_EVENT, addCreatedOrder);
    return () => window.removeEventListener(ORDER_CREATED_EVENT, addCreatedOrder);
  }, [result.mutate, result.reload, t]);

  return result;
}

export function useOrder(orderId, { skip, pollMs = 0, guestFallback = true } = {}) {
  const { t, lang } = useT();
  const path = orderId ? `/orders/${orderId}` : null;
  const apiResult = useApiResource(path, {
    skip: skip || !orderId,
    pollMs,
    transform: (raw) => normalizeOrder(raw, t),
  });

  const guestOrder = guestFallback && orderId ? getGuestOrder(orderId) : null;
  const guestNormalized = guestOrder ? normalizeOrder(guestOrder, t) : null;

  return {
    ...apiResult,
    data: apiResult.data || guestNormalized,
    isGuest: !apiResult.data && !!guestNormalized,
  };
}

export const useMe = ({ skip } = {}) => useApiResource('/me', { skip });

export const api = storefrontApi;
