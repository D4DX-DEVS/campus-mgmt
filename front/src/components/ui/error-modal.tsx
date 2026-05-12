import * as React from "react";
import { AlertTriangle, XCircle, AlertCircle, ServerCrash, ShieldOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useErrorModal } from "@/hooks/use-error-modal";

type ErrorInfo = {
  label: string;
  description: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  iconClass: string;
  badgeClass: string;
};

const HTTP_ERROR_INFO: Record<number, ErrorInfo> = {
  400: {
    label: "Bad Request",
    description:
      "The request contained invalid or missing information. Please check your input and try again.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  401: {
    label: "Unauthorized",
    description:
      "Your session has expired or you are not logged in. Please log in again to continue.",
    Icon: ShieldOff,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  403: {
    label: "Forbidden",
    description:
      "You don't have permission to perform this action. Contact your administrator if you believe this is an error.",
    Icon: ShieldOff,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  404: {
    label: "Not Found",
    description:
      "The requested item could not be found. It may have been deleted or the link may be incorrect.",
    Icon: AlertTriangle,
    iconClass: "text-yellow-500",
    badgeClass: "bg-yellow-100 text-yellow-700 border-yellow-200",
  },
  409: {
    label: "Conflict",
    description:
      "This record already exists. Please use a different value to avoid duplicates.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  422: {
    label: "Validation Error",
    description:
      "The data you provided is invalid. Please review the highlighted fields and correct any errors.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  429: {
    label: "Too Many Requests",
    description:
      "You've made too many requests in a short time. Please wait a moment and try again.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  500: {
    label: "Server Error",
    description:
      "Something went wrong on our end. Our team has been notified. Please try again later or contact support.",
    Icon: ServerCrash,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  502: {
    label: "Bad Gateway",
    description:
      "The server received an invalid response from an upstream service. Please try again in a moment.",
    Icon: ServerCrash,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  503: {
    label: "Service Unavailable",
    description:
      "The service is temporarily unavailable due to maintenance or high load. Please try again later.",
    Icon: ServerCrash,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
};

export function ErrorModal() {
  const { open, title, message, statusCode, dismiss } = useErrorModal();

  const errorInfo = statusCode ? HTTP_ERROR_INFO[statusCode] : undefined;
  const Icon = errorInfo?.Icon ?? AlertTriangle;
  const iconClass = errorInfo?.iconClass ?? "text-red-500";

  const displayTitle = statusCode
    ? `${statusCode} — ${errorInfo?.label ?? "Error"}`
    : title ?? "Error";

  const displayMessage =
    typeof message === "string" ? message : message ? String(message) : undefined;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && dismiss()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Icon className={`w-5 h-5 shrink-0 ${iconClass}`} />
            <span>{displayTitle}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 pt-1">
          {errorInfo && (
            <p className="text-sm text-muted-foreground leading-relaxed">
              {errorInfo.description}
            </p>
          )}

          {displayMessage && (
            <div className="rounded-md border bg-muted/50 px-4 py-3">
              <p className="text-sm font-medium text-foreground">{displayMessage}</p>
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="outline" onClick={dismiss}>
            Dismiss
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
