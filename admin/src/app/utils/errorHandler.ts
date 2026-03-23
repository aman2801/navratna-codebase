import { toast } from "sonner";

export function handleApiError(err: any, fallbackMessage = "Something went wrong") {
  const message =
    err?.response?.data?.message ||
    err?.response?.data?.error ||
    err?.message ||
    fallbackMessage;

  // Auth errors handled by axios interceptor — don't double-toast
  if (err?.response?.status === 401) return;

  toast.error(message);
  console.error("[API Error]", err);
}
