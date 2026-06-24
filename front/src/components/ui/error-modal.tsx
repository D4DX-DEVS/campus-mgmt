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
    label: "Something's Not Right",
    description:
      "The information you entered doesn't look right. Please check your input and try again.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  401: {
    label: "Please Log In Again",
    description:
      "Your session has expired or you are not logged in. Please sign in again to continue.",
    Icon: ShieldOff,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  403: {
    label: "Access Denied",
    description:
      "You don't have permission to do this. Contact your administrator if you think this is a mistake.",
    Icon: ShieldOff,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  404: {
    label: "Item Not Found",
    description:
      "We couldn't find what you're looking for. It may have been deleted or moved.",
    Icon: AlertTriangle,
    iconClass: "text-yellow-500",
    badgeClass: "bg-yellow-100 text-yellow-700 border-yellow-200",
  },
  409: {
    label: "Already Exists",
    description:
      "This record already exists. Please use a different value to avoid duplicates.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  422: {
    label: "Check Your Details",
    description:
      "Some information you entered is incorrect. Please review and fix the highlighted fields.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  429: {
    label: "Too Many Attempts",
    description:
      "You've tried too many times too quickly. Please wait a moment and try again.",
    Icon: AlertCircle,
    iconClass: "text-orange-500",
    badgeClass: "bg-orange-100 text-orange-700 border-orange-200",
  },
  500: {
    label: "Something Went Wrong",
    description:
      "There was a problem on our end. Please try again, or contact support if this keeps happening.",
    Icon: ServerCrash,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  502: {
    label: "Connection Problem",
    description:
      "We're having trouble connecting to our servers. Please try again in a moment.",
    Icon: ServerCrash,
    iconClass: "text-red-500",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  503: {
    label: "Service Down",
    description:
      "This service is temporarily down for maintenance or high traffic. Please try again later.",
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
    ? (errorInfo?.label ?? "Something Went Wrong")
    : title ?? "Something Went Wrong";

  const displayMessage =
    typeof message === "string" ? message : message ? String(message) : undefined;

  // Always show at least one friendly line, even for unmapped status codes.
  const fallbackMessage =
    !errorInfo && !displayMessage
      ? "Something didn't work. Please try again."
      : undefined;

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

          {fallbackMessage && (
            <p className="text-sm text-muted-foreground leading-relaxed">
              {fallbackMessage}
            </p>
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
