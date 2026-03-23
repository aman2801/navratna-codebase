import { useState, useEffect, useRef, useCallback } from "react";
import { ordersService, type AdminOrder as ApiOrder } from "../services/ordersService";
import { toast } from "sonner";
import { handleApiError } from "../utils/errorHandler";
import {
  Search,
  Eye,
  X,
  Package,
  CheckCircle,
  Truck,
  ArrowRight,
  MoreVertical,
  Undo2,
  XCircle,
  AlertTriangle,
  Clock,
  IndianRupee,
} from "lucide-react";

type OrderStatus = "Placed" | "Confirmed" | "Fulfilled" | "Cancelled";

interface OrderItem {
  name: string;
  qty: number;
  price: string;
}

interface Order {
  id: string;          // Full UUID — used for API calls
  displayId: string;   // Truncated "#A1B2C3D4" — display only
  salon: string;
  promoter: string;
  items: OrderItem[];
  total: string;
  status: OrderStatus;
  date: string;
  note: string;
}

function mapApiToOrder(o: ApiOrder): Order {
  const statusMap: Record<string, OrderStatus> = {
    placed: "Placed", confirmed: "Confirmed", fulfilled: "Fulfilled", cancelled: "Cancelled",
  };
  return {
    id: o.id,
    displayId: "#" + o.id.slice(0, 8).toUpperCase(),
    salon: o.salonName,
    promoter: o.promoterName,
    items: o.items.map((i) => ({ name: i.productName || i.productId, qty: i.quantity, price: `Rs. ${i.price.toLocaleString("en-IN")}` })),
    total: `Rs. ${o.total.toLocaleString("en-IN")}`,
    status: statusMap[o.status] ?? "Placed",
    date: new Date(o.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
    note: "",
  };
}

const statusConfig: Record<OrderStatus, { color: string; bg: string; dot: string; icon: React.ReactNode }> = {
  Placed: { color: "#ff9800", bg: "#fff3e0", dot: "#ff9800", icon: <Package className="size-4" /> },
  Confirmed: { color: "#4caf50", bg: "#e8f5e9", dot: "#4caf50", icon: <CheckCircle className="size-4" /> },
  Fulfilled: { color: "#2196f3", bg: "#e3f2fd", dot: "#2196f3", icon: <Truck className="size-4" /> },
  Cancelled: { color: "#9e9e9e", bg: "#f5f5f5", dot: "#9e9e9e", icon: <XCircle className="size-4" /> },
};

const statusFlow: Record<string, OrderStatus> = {
  Placed: "Confirmed",
  Confirmed: "Fulfilled",
};

const filters = ["All", "Placed", "Confirmed", "Fulfilled", "Cancelled"] as const;

/* ==================== CONFIRM STATUS CHANGE MODAL ==================== */

function StatusChangeModal({
  order,
  targetStatus,
  onConfirm,
  onCancel,
}: {
  order: Order;
  targetStatus: OrderStatus;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onCancel]);

  const fromCfg = statusConfig[order.status];
  const toCfg = statusConfig[targetStatus];

  const isCancellation = targetStatus === "Cancelled";

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[420px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] p-6">
        <div className="flex items-center gap-3 mb-5">
          <div
            className="size-10 rounded-full flex items-center justify-center"
            style={{ backgroundColor: isCancellation ? "#ffebee" : toCfg.bg }}
          >
            {isCancellation ? <AlertTriangle className="size-5 text-[#f44336]" /> : toCfg.icon}
          </div>
          <div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">
              {isCancellation ? "Cancel Order" : `${targetStatus === "Confirmed" ? "Confirm" : "Fulfill"} Order`}
            </h3>
            <p className="text-[12px] text-[#9e9e9e]">{order.displayId} · {order.salon}</p>
          </div>
        </div>

        {/* Status transition visual */}
        <div className="flex items-center justify-center gap-3 py-4 px-4 bg-[#fafafa] rounded-[10px] mb-5">
          <span
            className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-full"
            style={{ backgroundColor: fromCfg.bg, color: fromCfg.color }}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: fromCfg.dot }} />
            {order.status}
          </span>
          <ArrowRight className="size-4 text-[#bdbdbd]" />
          <span
            className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-full"
            style={{ backgroundColor: isCancellation ? "#ffebee" : toCfg.bg, color: isCancellation ? "#f44336" : toCfg.color }}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: isCancellation ? "#f44336" : toCfg.dot }} />
            {targetStatus}
          </span>
        </div>

        <p className="text-[13px] text-[#616161] mb-6">
          {isCancellation
            ? "Are you sure you want to cancel this order? This action cannot be undone."
            : `Are you sure you want to move this order to "${targetStatus}"?`}
        </p>

        <div className="flex items-center justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-5 py-2.5 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="flex items-center gap-2 px-5 py-2.5 rounded-[8px] text-[13px] text-white cursor-pointer transition-colors"
            style={{
              backgroundColor: isCancellation ? "#f44336" : toCfg.color,
              boxShadow: isCancellation ? "0 2px 8px rgba(244,67,54,0.2)" : `0 2px 8px ${toCfg.color}33`,
            }}
          >
            {isCancellation ? <><XCircle className="size-4" /> Cancel Order</> : targetStatus === "Confirmed" ? <><CheckCircle className="size-4" /> Confirm</> : <><Truck className="size-4" /> Fulfill</>}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== ORDER DETAIL MODAL ==================== */

function OrderDetailModal({ order, onClose, onChangeStatus }: { order: Order; onClose: () => void; onChangeStatus: (status: OrderStatus) => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const sc = statusConfig[order.status];
  const nextStatus = statusFlow[order.status];

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[520px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-[#f5f5f5] shrink-0">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[8px] bg-[#fce4ec] flex items-center justify-center">
              <Package className="size-[18px] text-[#e91e63]" />
            </div>
            <div>
              <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">{order.displayId}</h3>
              <p className="text-[12px] text-[#9e9e9e]">{order.date}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#bdbdbd] hover:text-[#616161] cursor-pointer">
            <X className="size-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto flex-1 space-y-5">
          {/* Status */}
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-[#9e9e9e]">Status</span>
            <span
              className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-full"
              style={{ backgroundColor: sc.bg, color: sc.color }}
            >
              {sc.icon}
              {order.status}
            </span>
          </div>

          {/* Status timeline */}
          <div className="flex items-center gap-0 py-2">
            {(["Placed", "Confirmed", "Fulfilled"] as OrderStatus[]).map((step, i) => {
              const stepIdx = ["Placed", "Confirmed", "Fulfilled"].indexOf(step);
              const currentIdx = order.status === "Cancelled" ? -1 : ["Placed", "Confirmed", "Fulfilled"].indexOf(order.status);
              const done = stepIdx <= currentIdx;
              const stepCfg = statusConfig[step];
              return (
                <div key={step} className="flex items-center flex-1">
                  <div className="flex flex-col items-center flex-1">
                    <div
                      className="size-7 rounded-full flex items-center justify-center text-white mb-1"
                      style={{ backgroundColor: done ? stepCfg.color : "#e0e0e0" }}
                    >
                      {step === "Placed" ? <Package className="size-3.5" /> : step === "Confirmed" ? <CheckCircle className="size-3.5" /> : <Truck className="size-3.5" />}
                    </div>
                    <span className="text-[10px]" style={{ color: done ? stepCfg.color : "#bdbdbd" }}>{step}</span>
                  </div>
                  {i < 2 && (
                    <div className="h-[2px] flex-1 -mx-1 mb-4" style={{ backgroundColor: stepIdx < currentIdx ? stepCfg.color : "#e0e0e0" }} />
                  )}
                </div>
              );
            })}
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] text-[#9e9e9e] mb-1">Salon</p>
              <p className="text-[13px] text-[#424242]">{order.salon}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#9e9e9e] mb-1">Promoter</p>
              <p className="text-[13px] text-[#424242]">{order.promoter}</p>
            </div>
          </div>

          {/* Items */}
          <div>
            <p className="text-[12px] text-[#9e9e9e] mb-2">Items ({order.items.length})</p>
            <div className="bg-[#fafafa] rounded-[10px] divide-y divide-[#f0f0f0]">
              {order.items.map((item, i) => (
                <div key={i} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="text-[13px] text-[#424242]">{item.name}</p>
                    <p className="text-[11px] text-[#bdbdbd]">Qty: {item.qty}</p>
                  </div>
                  <span className="text-[13px] text-[#424242]">{item.price}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Total */}
          <div className="flex items-center justify-between bg-[#fce4ec] rounded-[10px] px-4 py-3">
            <span className="text-[13px] text-[#e91e63]">Order Total</span>
            <span className="text-[16px] text-[#e91e63] tracking-[-0.3px]">{order.total}</span>
          </div>

          {/* Note */}
          {order.note && (
            <div>
              <p className="text-[11px] text-[#9e9e9e] mb-1">Note</p>
              <p className="text-[13px] text-[#616161] bg-[#fafafa] rounded-[8px] px-3 py-2">{order.note}</p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#f5f5f5] shrink-0">
          <div>
            {order.status !== "Cancelled" && order.status !== "Fulfilled" && (
              <button
                onClick={() => onChangeStatus("Cancelled")}
                className="flex items-center gap-1.5 px-3 py-2 text-[12px] text-[#f44336] border border-[#ffcdd2] rounded-[8px] hover:bg-[#ffebee] cursor-pointer transition-colors"
              >
                <XCircle className="size-3.5" /> Cancel Order
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors"
            >
              Close
            </button>
            {nextStatus && (
              <button
                onClick={() => onChangeStatus(nextStatus)}
                className="flex items-center gap-2 px-4 py-2 rounded-[8px] text-[13px] text-white cursor-pointer transition-colors"
                style={{
                  backgroundColor: statusConfig[nextStatus].color,
                  boxShadow: `0 2px 8px ${statusConfig[nextStatus].color}33`,
                }}
              >
                {nextStatus === "Confirmed" ? <><CheckCircle className="size-4" /> Confirm Order</> : <><Truck className="size-4" /> Mark Fulfilled</>}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== ROW ACTION MENU ==================== */

function RowActionMenu({
  order,
  position,
  onClose,
  onView,
  onChangeStatus,
}: {
  order: Order;
  position: { top: number; left: number };
  onClose: () => void;
  onView: () => void;
  onChangeStatus: (status: OrderStatus) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const nextStatus = statusFlow[order.status];
  const canCancel = order.status !== "Cancelled" && order.status !== "Fulfilled";
  const canRevert = order.status === "Confirmed";

  return (
    <div
      ref={ref}
      className="fixed z-[60] bg-white rounded-[10px] border border-[#f0f0f0] shadow-[0_4px_20px_rgba(0,0,0,0.1)] py-1.5 w-[200px]"
      style={{ top: position.top, left: position.left }}
    >
      <button onClick={onView} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors">
        <Eye className="size-4 text-[#757575]" /> View Details
      </button>
      {nextStatus && (
        <button
          onClick={() => onChangeStatus(nextStatus)}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] hover:bg-[#fafafa] cursor-pointer transition-colors"
          style={{ color: statusConfig[nextStatus].color }}
        >
          {nextStatus === "Confirmed" ? <CheckCircle className="size-4" /> : <Truck className="size-4" />}
          {nextStatus === "Confirmed" ? "Confirm Order" : "Mark Fulfilled"}
        </button>
      )}
      {canRevert && (
        <button
          onClick={() => onChangeStatus("Placed")}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#ff9800] hover:bg-[#fff8e1] cursor-pointer transition-colors"
        >
          <Undo2 className="size-4" /> Revert to Placed
        </button>
      )}
      {canCancel && (
        <>
          <div className="border-t border-[#f5f5f5] my-1" />
          <button
            onClick={() => onChangeStatus("Cancelled")}
            className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#f44336] hover:bg-[#fff5f5] cursor-pointer transition-colors"
          >
            <XCircle className="size-4" /> Cancel Order
          </button>
        </>
      )}
    </div>
  );
}

/* ==================== MAIN PAGE ==================== */

const ROWS_PER_PAGE = 20;

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchOrders = useCallback((currentPage: number, filter: string) => {
    setLoadError(null);
    const statusParam = filter !== "All" ? filter.toLowerCase() : undefined;
    ordersService.getAll({
      limit: ROWS_PER_PAGE,
      offset: currentPage * ROWS_PER_PAGE,
      status: statusParam,
    }).then((r) => {
      setOrders(r.data.map(mapApiToOrder));
      setHasMore(r.data.length === ROWS_PER_PAGE);
    }).catch((e) => { handleApiError(e, "Failed to load orders"); setLoadError("Failed to load orders. Click to retry."); });
  }, []);

  const [activeFilter, setActiveFilter] = useState<string>("All");

  useEffect(() => { fetchOrders(page, activeFilter); }, [fetchOrders, page, activeFilter]);
  const [search, setSearch] = useState("");
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [statusChange, setStatusChange] = useState<{ order: Order; target: OrderStatus } | null>(null);
  const [actionMenu, setActionMenu] = useState<{ order: Order; position: { top: number; left: number } } | null>(null);

  /* Dynamic counts & stats */
  const filterCounts: Record<string, number> = {
    All: orders.length,
    Placed: orders.filter((o) => o.status === "Placed").length,
    Confirmed: orders.filter((o) => o.status === "Confirmed").length,
    Fulfilled: orders.filter((o) => o.status === "Fulfilled").length,
    Cancelled: orders.filter((o) => o.status === "Cancelled").length,
  };

  const parseTotal = (t: string) => {
    const num = t.replace(/[^0-9.]/g, "").replace(",", "");
    return parseFloat(num) || 0;
  };
  const totalRevenue = orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + parseTotal(o.total), 0);
  const formatRs = (n: number) => n >= 1000 ? `Rs. ${(n / 1000).toFixed(1)}K` : `Rs. ${n}`;

  const stats = [
    { label: "Total Orders", value: String(orders.length), color: "#e91e63", icon: Package, iconBg: "#fce4ec", iconColor: "#e91e63" },
    { label: "Pending", value: String(filterCounts.Placed), color: "#ff9800", icon: Clock, iconBg: "#fff3e0", iconColor: "#ff9800" },
    { label: "Fulfilled", value: String(filterCounts.Fulfilled), color: "#4caf50", icon: CheckCircle, iconBg: "#e8f5e9", iconColor: "#4caf50" },
    { label: "Revenue", value: formatRs(totalRevenue), color: "#2196f3", icon: IndianRupee, iconBg: "#e3f2fd", iconColor: "#2196f3" },
  ];

  const filteredOrders = orders.filter((o) => {
    if (search) {
      const q = search.toLowerCase();
      return o.salon.toLowerCase().includes(q) || o.promoter.toLowerCase().includes(q) || o.displayId.toLowerCase().includes(q);
    }
    return true;
  });

  /* Handlers */
  const applyStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    // Find the previous status for rollback
    const prevOrder = orders.find((o) => o.id === orderId);
    const prevStatus = prevOrder?.status;

    // Optimistic UI update
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );
    setDetailOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: newStatus } : prev));

    try {
      await ordersService.updateStatus(orderId, newStatus.toLowerCase() as ApiOrder["status"]);
      toast.success("Order status updated");
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || "Failed to update order status";
      toast.error(message);
      // Revert optimistic update
      if (prevStatus) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: prevStatus } : o))
        );
        setDetailOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: prevStatus } : prev));
      }
    }
  };

  const handleInlineAction = (order: Order, target: OrderStatus) => {
    setStatusChange({ order, target });
  };

  const confirmStatusChange = () => {
    if (!statusChange) return;
    applyStatusChange(statusChange.order.id, statusChange.target);
    setStatusChange(null);
  };

  const handleDetailStatusChange = (status: OrderStatus) => {
    if (!detailOrder) return;
    setStatusChange({ order: detailOrder, target: status });
  };

  const handleMenuStatusChange = (status: OrderStatus) => {
    if (!actionMenu) return;
    setStatusChange({ order: actionMenu.order, target: status });
    setActionMenu(null);
  };

  const openActionMenu = (e: React.MouseEvent, order: Order) => {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setActionMenu({
      order,
      position: { top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 220) },
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {loadError && (
        <button
          onClick={() => fetchOrders(page, activeFilter)}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {loadError}
        </button>
      )}

      {/* Header */}
      <div>
        <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Order Management</h1>
        <p className="text-[13px] text-[#9e9e9e] mt-0.5">{orders.length} orders · {filterCounts.Placed} pending</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-[12px] border border-[#f0f0f0] p-4 min-w-0 overflow-hidden">
            <div className="size-8 rounded-[8px] flex items-center justify-center mb-3" style={{ backgroundColor: s.iconBg }}>
              <s.icon className="size-[16px]" style={{ color: s.iconColor }} />
            </div>
            <p className="text-[22px] sm:text-[28px] tracking-[-1px] truncate" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[12px] text-[#9e9e9e] mt-1 truncate">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-4">
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
          <input
            type="text"
            placeholder="Search by salon, promoter, or order ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-[#eee] rounded-[8px] pl-10 pr-4 py-2 text-[13px] text-[#424242] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => { setActiveFilter(f); setPage(0); }}
              className={`px-3 py-1.5 rounded-full text-[12px] cursor-pointer transition-colors ${
                activeFilter === f
                  ? "bg-[#e91e63] text-white"
                  : "bg-white border border-[#e0e0e0] text-[#616161] hover:bg-[#fafafa]"
              }`}
            >
              {f} <span className={activeFilter === f ? "text-white/80" : "text-[#9e9e9e]"}>{filterCounts[f]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-[12px] text-[#9e9e9e] border-b border-[#f5f5f5] bg-[#fafafa]">
                <th className="text-left py-3 px-4">Order ID</th>
                <th className="text-left py-3 px-4">Salon</th>
                <th className="text-left py-3 px-4">Promoter</th>
                <th className="text-left py-3 px-4">Items</th>
                <th className="text-left py-3 px-4">Total</th>
                <th className="text-left py-3 px-4">Date</th>
                <th className="text-left py-3 px-4">Status</th>
                <th className="text-left py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-[13px] text-[#bdbdbd]">No orders found</td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const sc = statusConfig[o.status];
                  const nextStatus = statusFlow[o.status];
                  return (
                    <tr key={o.id} className="border-b border-[#f8f8f8] last:border-0 hover:bg-[#fafafa] transition-colors">
                      <td className="py-3.5 px-4 text-[13px] text-[#e91e63]">{o.displayId}</td>
                      <td className="py-3.5 px-4 text-[13px] text-[#424242] whitespace-nowrap">{o.salon}</td>
                      <td className="py-3.5 px-4 text-[13px] text-[#757575] whitespace-nowrap">{o.promoter}</td>
                      <td className="py-3.5 px-4 text-[13px] text-[#757575]">{o.items.length} item{o.items.length > 1 ? "s" : ""}</td>
                      <td className="py-3.5 px-4 text-[13px] text-[#424242] whitespace-nowrap">{o.total}</td>
                      <td className="py-3.5 px-4 text-[12px] text-[#9e9e9e] whitespace-nowrap">{o.date}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full"
                          style={{ backgroundColor: sc.bg, color: sc.color }}
                        >
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: sc.dot }} />
                          {o.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          {nextStatus && (
                            <button
                              onClick={() => handleInlineAction(o, nextStatus)}
                              className="px-3 py-1 rounded-[6px] text-[11px] cursor-pointer transition-colors whitespace-nowrap"
                              style={{
                                backgroundColor: statusConfig[nextStatus].bg,
                                color: statusConfig[nextStatus].color,
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.85")}
                              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
                            >
                              {nextStatus === "Confirmed" ? "Confirm" : "Fulfill"}
                            </button>
                          )}
                          <button
                            onClick={() => setDetailOrder(o)}
                            className="text-[#bdbdbd] hover:text-[#757575] cursor-pointer p-1"
                            title="View Details"
                          >
                            <Eye className="size-4" />
                          </button>
                          <button
                            onClick={(e) => openActionMenu(e, o)}
                            className="text-[#bdbdbd] hover:text-[#757575] cursor-pointer p-1"
                            title="More actions"
                          >
                            <MoreVertical className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#f5f5f5]">
          <p className="text-[12px] text-[#9e9e9e]">
            Showing {page * ROWS_PER_PAGE + 1}–{page * ROWS_PER_PAGE + orders.length} · Page {page + 1}
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="size-7 rounded-[6px] border border-[#e0e0e0] flex items-center justify-center text-[12px] text-[#9e9e9e] hover:bg-[#fafafa] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >&lt;</button>
            <button className="size-7 rounded-[6px] bg-[#e91e63] text-white flex items-center justify-center text-[12px]">{page + 1}</button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={!hasMore}
              className="size-7 rounded-[6px] border border-[#e0e0e0] flex items-center justify-center text-[12px] text-[#9e9e9e] hover:bg-[#fafafa] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >&gt;</button>
          </div>
        </div>
      </div>

      {/* ---- Overlays ---- */}

      {/* Action Menu */}
      {actionMenu && (
        <RowActionMenu
          order={actionMenu.order}
          position={actionMenu.position}
          onClose={() => setActionMenu(null)}
          onView={() => { setDetailOrder(actionMenu.order); setActionMenu(null); }}
          onChangeStatus={handleMenuStatusChange}
        />
      )}

      {/* Order Detail Modal */}
      {detailOrder && (
        <OrderDetailModal
          order={detailOrder}
          onClose={() => setDetailOrder(null)}
          onChangeStatus={handleDetailStatusChange}
        />
      )}

      {/* Status Change Confirmation */}
      {statusChange && (
        <StatusChangeModal
          order={statusChange.order}
          targetStatus={statusChange.target}
          onConfirm={confirmStatusChange}
          onCancel={() => setStatusChange(null)}
        />
      )}
    </div>
  );
}