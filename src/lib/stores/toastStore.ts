import { toast, toastManager, type ToastType } from '$lib/toast/toast.svelte';

/** @deprecated use `toast` from '$lib/toast/toast.svelte' */
export const toastStore = {
  show: (
    message: string,
    type: Exclude<ToastType, 'loading'> = 'info',
    duration?: number
  ): string => toast[type](message, duration === undefined ? undefined : { duration }),
  hide: () => toastManager.dismissAll()
};
