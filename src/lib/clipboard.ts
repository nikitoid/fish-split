import { toast } from 'sonner';

/** Copies a 6-character trip join code to the clipboard and shows feedback. */
export async function copyTripJoinCode(joinCode: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(joinCode);
    toast.success(`Код ${joinCode} скопирован`);
    return;
  }
  toast.info(`Код приглашения: ${joinCode}`);
}
