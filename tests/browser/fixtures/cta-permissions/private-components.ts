import type { ComponentType, ReactNode } from 'react';
import type { Invoice } from '$app/common/interfaces/invoice';
import type { TaskActivity } from '$app/common/interfaces/task-activity';
import * as attention from '$app/pages/dashboard/components/NeedsAttention';
import * as tasks from '$app/pages/tasks/common/components/TaskSlider';

// The dedicated Vite test config exposes these private implementations. These
// casts describe those exports; neither this file nor the Vite transform
// replaces the implementations or changes their access checks.
export const NeedsAttentionRow = (
  attention as unknown as {
    NeedsAttentionRow: ComponentType<{
      invoice: Invoice;
      canRemind: boolean;
      showRemindSlot: boolean;
      showPaymentSlot: boolean;
    }>;
  }
).NeedsAttentionRow;
export const useTaskActivity = (
  tasks as unknown as {
    useGenerateActivityElement: () => (activity: TaskActivity) => ReactNode;
  }
).useGenerateActivityElement;
