import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { Trip } from '../types';

export interface DeleteTripDialogProps {
  trip: Trip | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (trip: Trip) => Promise<void>;
}

/** Confirmation dialog before permanently deleting a trip locally and from Firebase. */
export function DeleteTripDialog({ trip, onOpenChange, onConfirm }: DeleteTripDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setIsDeleting(false);
  }, [trip]);

  const handleConfirm = async () => {
    if (!trip || isDeleting) {
      return;
    }

    setIsDeleting(true);
    try {
      await onConfirm(trip);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось удалить вылазку');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AlertDialog
      open={Boolean(trip)}
      onOpenChange={(open) => {
        if (!isDeleting) {
          onOpenChange(open);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Удалить вылазку?</AlertDialogTitle>
          <AlertDialogDescription>
            {trip
              ? `Вылазка «${trip.title}» и все её траты, участники и расчёты будут удалены с этого устройства и из облака. Это действие нельзя отменить.`
              : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Отмена</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isDeleting}
            onClick={(event) => {
              event.preventDefault();
              void handleConfirm();
            }}
          >
            {isDeleting ? 'Удаляем...' : 'Удалить вылазку'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
