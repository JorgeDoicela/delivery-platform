'use client';

import { useState, useEffect, useCallback } from 'react';
import * as signalR from '@microsoft/signalr';
import { apiClient, getApiClientAccessToken, refreshApiClientAccessToken } from '@/shared/lib/api-client';
import { isJwtExpired } from '@/shared/lib/jwt';
import { KitchenOrderTicketDto, OrderStatus } from '@/shared/types/api';
import { kitchenAlertSound } from '../lib/sound';

export function useKitchenOrders(branchId: number) {
  const [orders, setOrders] = useState<KitchenOrderTicketDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');

  const fetchOrders = useCallback(async () => {
    try {
      const data = await apiClient.getActiveKitchenOrders(branchId);
      setOrders(data);
      setError(null);
    } catch {
      setError('Error al sincronizar comandas de cocina con el servidor.');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    let isSubscribed = true;

    const loadOrders = async () => {
      try {
        const data = await apiClient.getActiveKitchenOrders(branchId);
        if (isSubscribed) {
          setOrders(data);
          setError(null);
          setLoading(false);
        }
      } catch {
        if (isSubscribed) {
          setError('Error al sincronizar comandas de cocina con el servidor.');
          setLoading(false);
        }
      }
    };

    loadOrders();

    const baseUrl =
      process.env.NEXT_PUBLIC_WS_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      (typeof window !== "undefined" ? window.location.origin : "http://localhost:5005");
    const hubUrl = baseUrl.endsWith("/hubs") ? `${baseUrl}/kitchen` : `${baseUrl}/hubs/kitchen`;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: async () => {
          const current = getApiClientAccessToken();
          if (current && isJwtExpired(current)) {
            const refreshed = await refreshApiClientAccessToken(true);
            return refreshed || "";
          }
          return current || "";
        },
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(signalR.LogLevel.None)
      .build();

    const startPromise = connection
      .start()
      .then(async () => {
        if (!isSubscribed) {
          await connection.stop().catch(() => {});
          return;
        }
        setConnectionStatus('connected');
        await connection.invoke('JoinBranchKitchen', branchId).catch(() => {});
      })
      .catch(() => {
        if (isSubscribed) setConnectionStatus('disconnected');
      });

    connection.onreconnecting(() => {
      if (isSubscribed) setConnectionStatus('connecting');
    });
    connection.onreconnected(async () => {
      if (!isSubscribed) return;
      setConnectionStatus('connected');
      await connection.invoke('JoinBranchKitchen', branchId).catch(() => {});
      fetchOrders();
    });
    connection.onclose(() => {
      if (isSubscribed) setConnectionStatus('disconnected');
    });

    connection.on('ReceiveNewOrder', (newOrder: KitchenOrderTicketDto) => {
      kitchenAlertSound.playNewOrderChime();
      setOrders((prev) => {
        const exists = prev.some((o) => o.orderId === newOrder.orderId);
        if (exists) return prev;
        return [...prev, newOrder];
      });
    });

    connection.on(
      'OrderStatusChanged',
      (orderIdOrData: string | { orderId: string; status: OrderStatus }, maybeStatus?: string | OrderStatus) => {
        let targetOrderId: string;
        let newStatus: OrderStatus;

        if (typeof orderIdOrData === 'string') {
          targetOrderId = orderIdOrData;
          if (typeof maybeStatus === 'string') {
            newStatus = OrderStatus[maybeStatus as keyof typeof OrderStatus] ?? OrderStatus.Confirmed;
          } else {
            newStatus = maybeStatus ?? OrderStatus.Confirmed;
          }
        } else {
          targetOrderId = orderIdOrData.orderId;
          newStatus = orderIdOrData.status;
        }

        setOrders((prev) => {
          const activeStatuses = [
            OrderStatus.PendingValidation,
            OrderStatus.Confirmed,
            OrderStatus.InKitchen,
            OrderStatus.ReadyForDelivery,
          ];

          if (!activeStatuses.includes(newStatus)) {
            // Si pasa a OnTheWay, Delivered o Cancelled se retira de la pantalla de cocina
            return prev.filter((o) => o.orderId !== targetOrderId);
          }

          return prev.map((o) =>
            o.orderId === targetOrderId ? { ...o, status: newStatus } : o
          );
        });
      }
    );

    connection.on('CustomerLocationUpdated', () => {
      void fetchOrders();
    });

    // Polling de respaldo cada 20s
    const pollInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void fetchOrders();
      }
    }, 20000);

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void fetchOrders();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('visibilitychange', handleVisibility);
      window.addEventListener('focus', handleVisibility);
    }

    return () => {
      isSubscribed = false;
      clearInterval(pollInterval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('focus', handleVisibility);
      }
      void startPromise.finally(async () => {
        if (connection.state === signalR.HubConnectionState.Connected) {
          await connection.invoke('LeaveBranchKitchen', branchId).catch(() => {});
        }
        if (connection.state !== signalR.HubConnectionState.Disconnected) {
          await connection.stop().catch(() => {});
        }
      });
    };
  }, [branchId, fetchOrders]);

  const advanceOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
    driverId?: string | null
  ) => {
    try {
      await apiClient.updateOrderStatus(orderId, nextStatus, undefined, driverId);
      setOrders((prev) => {
        const activeStatuses = [
          OrderStatus.PendingValidation,
          OrderStatus.Confirmed,
          OrderStatus.InKitchen,
          OrderStatus.ReadyForDelivery,
        ];
        if (!activeStatuses.includes(nextStatus)) {
          return prev.filter((o) => o.orderId !== orderId);
        }
        return prev.map((o) =>
          o.orderId === orderId ? { ...o, status: nextStatus } : o
        );
      });
    } catch {
      // Re-sincronizar ante error
      fetchOrders();
    }
  };

  const approveTransfer = async (
    orderId: string,
    isApproved: boolean,
    rejectionReason?: string
  ) => {
    try {
      await apiClient.approveTransferOrder(orderId, isApproved, rejectionReason);
      setOrders((prev) => {
        if (!isApproved) {
          return prev.filter((o) => o.orderId !== orderId);
        }
        return prev.map((o) =>
          o.orderId === orderId ? { ...o, status: OrderStatus.Confirmed } : o
        );
      });
    } catch {
      fetchOrders();
    }
  };

  return {
    orders,
    loading,
    error,
    connectionStatus,
    refresh: fetchOrders,
    advanceOrderStatus,
    approveTransfer,
  };
}
