import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, FileText, ImageOff, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { downloadBlob, shareFileOrDownload } from '@/lib/fileTransfer';
import {
  buildTripImageFilename,
  renderTripSummaryImageBlob,
} from '../domain/shareImage';
import { buildTripSummaryText } from '../domain/shareText';
import type { TripBundle } from '../types';
import { BottomSheet } from './BottomSheet';

export interface ShareSummarySheetProps {
  isOpen: boolean;
  onClose: () => void;
  bundle: TripBundle;
  roundSettlements: boolean;
}

function getActiveThemeMode(): 'light' | 'dark' {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

/** Modal sheet with rendered summary card preview and image/text share actions. */
export function ShareSummarySheet({
  isOpen,
  onClose,
  bundle,
  roundSettlements,
}: ShareSummarySheetProps) {
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isSharingImage, setIsSharingImage] = useState(false);
  const [textCopied, setTextCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const filename = useMemo(() => buildTripImageFilename(bundle.trip), [bundle.trip]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== undefined) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setImageBlob(null);
      setPreviewUrl(null);
      setRenderError(null);
      setIsGenerating(false);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    let rafId: number | undefined;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    setIsGenerating(true);
    setRenderError(null);
    setImageBlob(null);
    setPreviewUrl(null);

    const theme = getActiveThemeMode();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startRender = () => {
      if (cancelled) {
        return;
      }

      void renderTripSummaryImageBlob(bundle, { roundToWhole: roundSettlements, theme })
        .then((blob) => {
          if (cancelled) {
            return;
          }
          setImageBlob(blob);
          if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            createdUrl = URL.createObjectURL(blob);
            setPreviewUrl(createdUrl);
          }
        })
        .catch((error) => {
          if (cancelled) {
            return;
          }
          setRenderError(
            error instanceof Error ? error.message : 'Не удалось сформировать картинку итогов',
          );
        })
        .finally(() => {
          if (!cancelled) {
            setIsGenerating(false);
          }
        });
    };

    const scheduleRender = () => {
      if (cancelled) {
        return;
      }
      if (prefersReducedMotion) {
        startRender();
      } else {
        timerId = setTimeout(startRender, 180);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(scheduleRender);
    } else {
      scheduleRender();
    }

    return () => {
      cancelled = true;
      if (rafId !== undefined && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      if (timerId !== undefined) {
        clearTimeout(timerId);
      }
      if (createdUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, bundle, roundSettlements]);

  const markTextCopied = () => {
    setTextCopied(true);
    if (copyTimerRef.current !== undefined) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setTextCopied(false);
    }, 2500);
    toast.success('Итоги скопированы');
  };

  const handleShareImage = async () => {
    if (!imageBlob) {
      return;
    }
    setIsSharingImage(true);
    try {
      const file = new File([imageBlob], filename, { type: 'image/png' });
      const outcome = await shareFileOrDownload(file, {
        title: `Fish&Split — ${bundle.trip.title}`,
      });
      if (outcome === 'downloaded') {
        toast.success('Картинка сохранена');
      }
    } catch {
      toast.error('Не удалось поделиться картинкой');
    } finally {
      setIsSharingImage(false);
    }
  };

  const handleDownloadImage = () => {
    if (!imageBlob) {
      return;
    }
    try {
      downloadBlob(imageBlob, filename);
      toast.success('Картинка сохранена');
    } catch {
      toast.error('Не удалось сохранить картинку');
    }
  };

  const handleShareText = async () => {
    const text = buildTripSummaryText(bundle, { roundToWhole: roundSettlements });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Fish&Split — ${bundle.trip.title}`,
          text,
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        markTextCopied();
        return;
      } catch {
        toast.error('Не удалось скопировать итоги');
        return;
      }
    }

    toast.error('Функция шаринга недоступна');
  };

  const footer = (
    <div className="flex w-full flex-col gap-2">
      <Button
        type="button"
        onClick={() => void handleShareImage()}
        disabled={!imageBlob || isGenerating || isSharingImage}
        className="w-full"
      >
        <Share2 data-icon="inline-start" aria-hidden="true" />
        <span>{isSharingImage ? 'Подготовка...' : 'Поделиться картинкой'}</span>
      </Button>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={handleDownloadImage}
          disabled={!imageBlob || isGenerating}
          className="w-full"
        >
          <Download data-icon="inline-start" aria-hidden="true" />
          <span>Скачать PNG</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => void handleShareText()}
          className="w-full"
        >
          {textCopied ? (
            <>
              <Check data-icon="inline-start" className="text-primary" aria-hidden="true" />
              <span role="status">Скопировано</span>
            </>
          ) : (
            <>
              <FileText data-icon="inline-start" aria-hidden="true" />
              <span>Поделиться текстом</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Поделиться итогами"
      description="Отправьте карточку итогов или текстовую сводку"
      footer={footer}
    >
      <div className="flex flex-col gap-3">
        {isGenerating ? (
          <div
            className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-2/60 p-4"
            aria-busy="true"
            aria-label="Генерация карточки итогов"
          >
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ) : renderError ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-surface-2/50 px-4 py-8 text-center">
            <ImageOff className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">
              Предпросмотр картинки недоступен
            </p>
            <p className="text-xs text-muted-foreground">
              {renderError}. Вы по-прежнему можете отправить итоги текстом ниже.
            </p>
          </div>
        ) : previewUrl ? (
          <div className="overflow-hidden rounded-2xl border border-border bg-surface-2/40 shadow-elevation-1">
            <img
              src={previewUrl}
              alt={`Карточка итогов вылазки ${bundle.trip.title}`}
              className="block h-auto w-full"
            />
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}
