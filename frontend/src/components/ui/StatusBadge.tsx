import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileEdit,
  PauseCircle,
  XCircle,
  Send,
  BadgeCheck,
} from 'lucide-react';
import { CustomerVisibleStatus } from '@/lib/types';

const STATUS_STYLE: Record<
  CustomerVisibleStatus,
  { bg: string; text: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  DRAFT: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300', icon: FileEdit },
  SUBMITTED: { bg: 'bg-blue-50', text: 'text-blue-800', border: 'border-blue-200', icon: Send },
  UNDER_REVIEW: { bg: 'bg-indigo-50', text: 'text-indigo-800', border: 'border-indigo-200', icon: Clock },
  ACTION_REQUIRED: { bg: 'bg-amber-50', text: 'text-amber-900', border: 'border-amber-300', icon: AlertTriangle },
  ON_HOLD: { bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200', icon: PauseCircle },
  APPROVED: { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', icon: CheckCircle2 },
  REJECTED: { bg: 'bg-red-50', text: 'text-red-800', border: 'border-red-200', icon: XCircle },
  COMPLETED: { bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', icon: BadgeCheck },
};

export function StatusBadge({
  status,
  label,
}: {
  status: CustomerVisibleStatus;
  label?: string;
}) {
  const style = STATUS_STYLE[status] || STATUS_STYLE.DRAFT;
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label || status.replace(/_/g, ' ')}</span>
    </span>
  );
}
